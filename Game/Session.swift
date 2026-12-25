import Foundation
import Observation
import RealityKit
import simd

enum Sheet: Equatable {
    case record(Int)
    case manifest, settings, reset, farewell
}

@MainActor @Observable
final class Session {
    nonisolated static let notes = [587.33, 293.66, 146.83]  // Small, true and large.

    private(set) var game = Archive()
    private(set) var choir = Choir()
    private(set) var started = false
    private(set) var transferring = false
    private(set) var crossing = false
    var busy: Bool { transferring || crossing }
    private(set) var notice = ""
    var sheet: Sheet? { didSet { score() } }
    var immersed = false
    var recenter = 0
    var sound: Bool {
        didSet {
            defaults.set(sound, forKey: "audio")
            soundscape.setPlaying(sound)
        }
    }
    var still: Bool { didSet { defaults.set(still, forKey: "still") } }
    // These two change on every frame that a hand is busy, and no page shows them move.
    @ObservationIgnored private(set) var vigil = Vigil()
    @ObservationIgnored var valve = Valve()
    @ObservationIgnored let soundscape = Soundscape()
    @ObservationIgnored private let defaults: UserDefaults
    @ObservationIgnored private var noticeTask: Task<Void, Never>?
    @ObservationIgnored private var transferTask: Task<Void, Never>?
    @ObservationIgnored private var seated = false  // In a room, rather than on the title page.
    @ObservationIgnored private var page = 0
    @ObservationIgnored private var lastRing = -Double.infinity
    @ObservationIgnored private(set) var charge = Archive.charge
    @ObservationIgnored private var nextTick: Float = 0
    @ObservationIgnored private var asked: (about: Archive, depth: Int)?

    convenience init() {
        #if DEBUG
            let arguments = ProcessInfo.processInfo.arguments
            let testing = arguments.contains("-passage-test")
            let store = testing ? UserDefaults(suiteName: "LastIndexUITests")! : UserDefaults.standard
            if testing && !arguments.contains("-restore") {
                store.removePersistentDomain(forName: "LastIndexUITests")
            }
            // Starts in a given room: -room 2
            if testing, let i = arguments.firstIndex(of: "-room"), let n = arguments.dropFirst(i + 1).first,
                let chapter = Int(n).flatMap(Chapter.init),
                let data = try? JSONEncoder().encode(Archive(chapter: chapter))
            {
                store.set(data, forKey: "passage.v1")
            }
            self.init(store: store)
        #else
            self.init(store: .standard)
        #endif
    }

    init(store: UserDefaults) {
        defaults = store
        sound = store.object(forKey: "audio") as? Bool ?? true
        still = store.bool(forKey: "still")
        func restore<T: Decodable>(_ key: String) -> T? {
            store.data(forKey: key).flatMap { try? JSONDecoder().decode(T.self, from: $0) }
        }
        if let restored: Archive = restore("passage.v1") {
            game = restored
            started = true
        }
        // Without these two, the residents can be met again and the windows are still there.
        choir = Choir(met: restore("choir.v1") ?? [])
        choir.notice(game)
        vigil = Vigil(seen: restore("vigil.v1") ?? [])
    }

    var latest: Int { game.availableFragments - 1 }
    var unread: Bool { game.readFragments.count < game.availableFragments }

    private func score() {
        let reading = sheet != nil && sheet != .farewell
        soundscape.music.follow(Arrangement(game, playing: seated, reading: reading))
    }

    func music(_ active: Bool) {
        score()
        soundscape.setPlaying(active && sound)
    }

    // MARK: Pages

    func openJournal() {
        guard !busy else { return }
        // Once they're all read, the book turns its own pages.
        let unread = (0...latest).first { !game.readFragments.contains($0) }
        showLog(unread ?? (page < latest ? page + 1 : 0))
    }

    func inspectCrystal() {
        guard !busy else { return }
        sheet = .manifest
        if sound { soundscape.play(.tick, at: Layout.carrier) }
    }

    func showLog(_ index: Int) {
        guard (0...latest).contains(index) else { return }
        game.read(index)
        page = index
        sheet = .record(index)
        save()
        if sound { soundscape.play(.tick) }
    }

    // Puts away the open page. After the last room, the farewell waits underneath.
    func dismiss() {
        guard sheet != .farewell else { return }
        sheet = game.chapter == .escaped ? .farewell : nil
        if sound { soundscape.play(.tick) }
    }

    func pause() { sheet = game.chapter == .escaped ? .farewell : .settings }

    // Closes the story once the player has had time to look around.
    func farewell() {
        if game.chapter == .escaped, !busy { sheet = .farewell }
    }

    // MARK: Coming and going

    func begin(newGame: Bool) {
        if newGame {
            // Whoever came all the way round with you is still here when you start again.
            if game.chapter != .escaped {
                choir = Choir()
                vigil = Vigil()
            }
            game = Archive()
        }
        choir.enter()
        choir.notice(game)
        soundscape.water.sync(game)
        started = true
        seated = true
        notice = ""
        valve = Valve()
        charge = Archive.charge
        sheet = nil
        save()
        if sound { soundscape.play(.passage) }
    }

    func leave() {
        soundscape.detach()
        transferTask?.cancel()
        noticeTask?.cancel()
        transferring = false
        crossing = false
        notice = ""
        immersed = false
        seated = false
        sheet = nil
    }

    func travel(from before: PassageClock, to now: PassageClock) {
        if sound, now.seconds > before.seconds { soundscape.travel(from: before, to: now) }
    }

    func arrive() { crossing = false }

    // MARK: Acting

    func act(_ command: Command) {
        guard !busy, sheet == nil else { return }
        let response = game.play(command)
        let crossed = command == .cross && response.cue == .passage
        soundscape.water.sync(game)
        if crossed { choir.enter() }
        choir.notice(game)
        if crossed {
            crossing = true
        } else if response.cue == .water {
            splash(Impact(point: Layout.socket(.middle), voice: game.flooded ? .sluice : .ebb, energy: 1))
        } else if sound {
            soundscape.play(response.cue, at: source(of: response.cue))
        }
        if response.cue != .blocked { save() }
        if response.cue == .passage { valve = Valve() }
        say(response.text)
        score()
        guard response.cue == .transfer else { return }
        transferring = true
        transferTask = Task {
            try? await Task.sleep(for: .seconds(still ? 0.5 : 2.3))
            guard !Task.isCancelled else { return }
            transferring = false
            showLog(latest)
        }
    }

    // Shows a line on the plaque for a few seconds.
    func say(_ text: String) {
        noticeTask?.cancel()
        notice = text
        guard !text.isEmpty else { return }
        noticeTask = Task {
            try? await Task.sleep(for: .seconds(3.4))
            if !Task.isCancelled { notice = "" }
        }
    }

    func scale(_ delta: Int) {
        if game.chapter == .table {
            act(delta < 0 ? .shrink : .grow)
        } else if let size = Measure(rawValue: game.measure.rawValue + delta) {
            act(.resize(size))
        }
    }

    // Runs the spring or the roof lock down. The ticking hurries as time gets short.
    func unwind(_ dt: Float) {
        guard !busy, sheet == nil else { return }
        guard game.draining else {
            charge = Archive.charge
            nextTick = 0
            return
        }
        charge -= dt
        nextTick -= dt
        let left = max(0, charge / Archive.charge)
        if nextTick <= 0 {
            nextTick = 0.2 + 0.8 * left
            click(at: V(0, -0.25, -1.9), strain: 1 - left)
        }
        guard charge <= 0 else { return }
        charge = Archive.charge
        act(.lapse)
    }

    // MARK: Listening and looking

    // What a voice at the player's ear says. Asking again in the same spot says more.
    func overhear() -> String {
        let depth = asked?.about == game ? asked!.depth + 1 : 0
        asked = (game, depth)
        let turn = depth % 4
        let aside = turn == 2 ? choir.whisper(game) : turn == 3 ? vigil.whisper(game.chapter) : ""
        return aside.isEmpty ? game.murmur(turn) : aside
    }

    // Studies whatever the reading glass is centered on. Returns it when it goes in the log.
    func study(eye: V, direction: V, _ dt: Float) -> Sighting? {
        let known = vigil.seen.count
        guard let sight = vigil.study(game.chapter, eye: eye, direction: direction, dt: dt) else { return nil }
        if vigil.seen.count > known {
            save()
            if sound { soundscape.strike(880, at: direction * 1.2, level: 0.22) }
        }
        return sight
    }

    func lowerGlass() { vigil.lower() }

    // Greets a light. Returns true the first time, when the resident introduces themselves.
    func greet(_ id: Int, at p: V) -> Bool {
        let first = choir.meet(id, in: game.chapter)
        if sound { soundscape.hum(Resident.pitch(id), at: p, level: first ? 1.3 : 1) }
        if first { save() }
        return first
    }

    // Rings the held object. Returns the song the room answers with, or nil if it's still ringing.
    func ring(at p: V, now: Double, place: (Int) -> V?) -> [Beat]? {
        guard !busy, sheet == nil, now - lastRing >= 0.32 else { return nil }
        lastRing = now
        choir.notice(game, rung: true)
        let heard = game.rung.count
        let heldOut = !game.tuned
        let response = game.play(.ring)
        if !response.text.isEmpty { say(response.text) }
        if heldOut && game.tuned && sound { soundscape.play(.socket, at: Layout.socket(.receiver)) }
        if heldOut && (game.tuned || game.rung.count != heard) { save() }
        let size = game.measure.rawValue
        let note = Self.notes[size]
        if sound {
            soundscape.strike(note, at: p, level: [0.45, 0.6, 0.85][size], reversed: game.inverted)
            answer(note)
        }
        return sing(choir.song(game), place)
    }

    // The other archive rings back, an octave down, from across the water.
    private func answer(_ note: Double) {
        guard let twin = Twin.of(game.chapter), twin.lit else { return }
        soundscape.strike(
            note / 2, at: simd_normalize(twin.at) * 5, level: 0.3, reversed: game.inverted, delay: twin.delay + 0.35
        )
    }

    // Past the last room there's nothing to ring. The voices answer the roll call.
    func rollCall(place: (Int) -> V?) -> [Beat] { sing(choir.song(game), place) }

    private func sing(_ beats: [Beat], _ place: (Int) -> V?) -> [Beat] {
        let notes = beats.compactMap { beat in
            place(beat.id).map {
                Soundscape.Note(frequency: Resident.pitch(beat.id) * beat.octave, at: $0, delay: beat.delay)
            }
        }
        if sound { soundscape.chorus(notes) }
        return beats
    }

    // MARK: Sounds

    func connectSound(to room: Entity) async {
        await soundscape.water.prepare(in: room)
        guard !Task.isCancelled else { return }
        soundscape.water.sync(game)
        await soundscape.prepare(in: room)
    }

    func splash(_ event: Impact) {
        if sound { soundscape.water.play(event) }
    }

    func gull(at p: V, level: Double) {
        if sound { soundscape.gull(at: p, level: level) }
    }

    // One tooth of a wheel or one tick of a spring.
    func click(at p: V, strain: Float = 0) {
        if sound { soundscape.click(at: p, strain: strain) }
    }

    func thunk(at p: V, _ frequency: Double) {
        if sound { soundscape.strike(frequency, at: p, level: 0.35) }
    }

    // A thrown object striking the edge of the fold.
    func rebound(at p: V, speed: Float) {
        let note = [880.0, 440, 220][game.measure.rawValue]
        if sound { soundscape.strike(note, at: p, level: min(0.4, 0.13 * Double(speed)), reversed: game.inverted) }
    }

    // A resident nobody has met yet, humming so the player can find them by ear.
    func beacon(_ id: Int, at p: V) {
        if sound { soundscape.hum(Resident.pitch(id), at: p, level: 0.38) }
    }

    private func source(of cue: Cue) -> V {
        switch cue {
        case .lift, .socket, .tick: return Layout.position(game)
        case .water: return Layout.socket(.middle)
        case .gravity: return V(0.58, game.inverted ? 0.98 : -0.66, -1.21)
        case .passage, .transfer, .unfold, .slipstream, .arrival: return Layout.arch * 0.5
        case .blocked: return V(0, -0.39, -1.02)
        }
    }

    private func save() {
        func store(_ value: some Encodable, _ key: String) {
            if let data = try? JSONEncoder().encode(value) { defaults.set(data, forKey: key) }
        }
        store(game, "passage.v1")
        store(choir.met, "choir.v1")
        store(vigil.seen, "vigil.v1")
    }
}
