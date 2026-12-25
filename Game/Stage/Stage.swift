import Foundation
import Observation
import RealityKit
import simd

enum Caption: Equatable {
    case resident(Int)
    case whisper(String)
    case sight(Sighting)

    static func == (a: Self, b: Self) -> Bool {
        switch (a, b) {
        case (.resident(let x), .resident(let y)): x == y
        case (.whisper(let x), .whisper(let y)): x == y
        case (.sight(let x), .sight(let y)): x.id == y.id
        default: false
        }
    }
}

// Where the player's head and hands are, in their own space. Hands are nil when out of sight.
struct Senses {
    struct Hand {
        var palm: V
        var fingertip: V?
        var pointing: Ray?
    }

    var head = V.zero
    var gaze = turn(0)
    var left: Hand?
    var right: Hand?

    var hands: [Hand] { [left, right].compactMap { $0 } }

    // As the head itself sees it: x to the right, y up, z behind.
    func inHead(_ p: V) -> V { gaze.inverse.act(p - head) }
}

// Everything around the player: the rooms, the machines, the residents and the hands at work.
// It knows nothing about SwiftUI or ARKit, so a test can play the whole game with it.
@MainActor @Observable
final class Stage {
    enum Panel: String, CaseIterable {
        case plaque, folio, status, caption, cradle, middle, receiver
    }

    // A flat view hung in the room.
    @MainActor
    final class Face {
        let entity: Entity
        private let size: () -> V  // Before scaling, in meters.
        private let corner: Float?
        private let backing = ModelEntity()
        private var backed = V.zero

        // Mist and lamplight are drawn after a view, so without something solid behind it they show
        // right through. `corner` is the radius of a solid view's corners. Leave it out for the rest.
        init(entity: Entity, corner: Float? = nil, size: @escaping () -> V) {
            self.entity = entity
            self.corner = corner
            self.size = size
            backing.name = "backing"
            backing.position.z = -0.002
            entity.addChild(backing)
        }

        func hang(at point: V, width: Float) {
            let size = size()
            entity.scale = V(repeating: size.x > 0 ? width / size.x : 1)
            entity.position = point
            entity.orientation = facing(from: point, to: .zero)
            guard let corner, size.x > 0, size.y > 0, simd_distance(size, backed) > 0.0005 else { return }
            backed = size
            let edge: Float = 0.0015
            var dark = UnlitMaterial(applyPostProcessToneMap: false)
            dark.color.tint = pigment(V(0.023, 0.082, 0.096))
            backing.model = .init(
                mesh: .generatePlane(width: size.x - edge, height: size.y - edge, cornerRadius: corner),
                materials: [dark])
        }
    }

    let session: Session
    private(set) var current: Gallery?
    private(set) var failed = false
    private(set) var caption: Caption?

    @ObservationIgnored let anchor: Entity = {
        let origin = Entity()
        origin.position = V(0, 1.62, 0)
        return origin
    }()
    @ObservationIgnored var senses = Senses()
    @ObservationIgnored var faces = [Panel: Face]()
    @ObservationIgnored var reduced = false
    @ObservationIgnored private var stationary = false
    @ObservationIgnored private var palette: Palette?
    @ObservationIgnored private var corridor: PassageScene?
    @ObservationIgnored private var crossing: Crossing?
    @ObservationIgnored private(set) var machines: Machines?
    @ObservationIgnored private(set) var lens: Lens?
    @ObservationIgnored private(set) var lanterns: Lanterns?
    @ObservationIgnored private(set) var elapsed: Double = 0
    @ObservationIgnored private weak var peopled: Gallery?  // The room the residents have settled in.
    @ObservationIgnored private var speech: (until: Double, about: Archive?, at: V?) = (0, nil, nil)
    @ObservationIgnored private var nextBeacon = 0.0
    @ObservationIgnored private var nextGull = 0.0
    @ObservationIgnored private var answerAt: Double?
    @ObservationIgnored private var farewellAt: Double?
    @ObservationIgnored var hands = Handwork()

    init(session: Session) {
        self.session = session
    }

    var settled: Bool { current?.game.chapter == session.game.chapter && !session.crossing }
    var playing: Bool { settled && session.sheet == nil && !failed }
    var animated: Bool { !reduced }

    // MARK: Rooms

    func prepare(in directory: URL?) async {
        let game = session.game
        do {
            if palette == nil, let directory { palette = try await Palette(in: directory) }
            guard let palette else {
                failed = true
                return
            }
            if machines == nil {
                let made = (
                    try Machines(palette), try await Lanterns(palette), try await Lens(palette)
                )
                try Task.checkCancellation()
                (machines, lanterns, lens) = made
                for root in [made.0.root, made.1.root, made.2.root] { anchor.addChild(root) }
                #if os(visionOS)
                    equip()
                #endif
            }
            try Task.checkCancellation()
            if session.crossing, let current {
                if !reduced && corridor == nil {
                    corridor = try? PassageScene(palette: palette)
                    if let corridor { anchor.addChild(corridor.root) }
                }
                crossing = Crossing(from: current, to: game.chapter, using: reduced ? nil : corridor)
            }
            let room = try await Gallery(game, palette: palette)
            try Task.checkCancellation()
            install(room)
        } catch is CancellationError {
            return
        } catch {
            crossing = nil
            corridor?.root.isEnabled = false
            current?.root.reveal(1)
            failed = true
            print("Unable to assemble chamber: \(error)")
        }
    }

    private func install(_ room: Gallery) {
        room.tide?.onImpact = { [weak session] event in session?.splash(event) }
        room.onRing = { [weak self] at in self?.ring(at) }
        room.onRebound = { [weak self] at, speed in
            self?.session.rebound(at: at, speed: speed)
            self?.lanterns?.ripple(at: at, reach: 0.55)
        }
        anchor.addChild(room.root)
        if let crossing {
            crossing.prepare(room)
        } else {
            current?.root.removeFromParent()
            current = room
            if session.crossing { session.arrive() }
        }
    }

    func close() {
        cancelHands()
        hands = Handwork()
        lens?.forget()
        lanterns?.clear()
        caption = nil
    }

    // MARK: Frame

    func frame(_ delta: TimeInterval) {
        let dt = Float(min(0.1, max(0, delta)))
        elapsed += Double(dt)
        present()
        if session.sheet == nil { move(dt) }
        work(dt)
        if current != nil && !session.crossing { session.unwind(dt) }
        machines?.update(
            dt, game: session.game, valve: session.valve, held: hands.tool.map { [$0] } ?? [], still: reduced)
        people(dt)
        lookOut(dt)
        passTime()
        layout()
    }

    private func move(_ dt: Float) {
        if let crossing {
            let before = crossing.time
            crossing.update(TimeInterval(dt))
            session.travel(from: before, to: crossing.time)
            if crossing.time.done, let room = crossing.destination {
                self.crossing = nil
                current = room
                session.arrive()
            }
            return
        }
        guard let room = current else { return }
        if !stationary { room.animate(TimeInterval(dt)) }
        guard let tide = room.tide, tide.active else { return }
        tide.tick(
            min(dt, 0.05), game: room.game, head: senses.head, left: senses.left?.fingertip,
            right: senses.right?.fingertip, object: room.heldObjectBottom)
    }

    // Brings the room in line with the game.
    func present() {
        let game = session.game
        current?.tide?.atRest = reduced
        if let current, settled, current.game != game || reduced != stationary {
            current.sync(game, animated: !reduced)
        }
        stationary = reduced
        machines?.borrowed = hands.lens != nil
        machines?.present(game, playing: playing)
        current?.parts[.artifact]?.isEnabled = playing && !game.sealed
    }

    // MARK: Panels

    private func layout() {
        let game = session.game
        func attach(_ panel: Panel, _ point: V, _ width: Float, _ enabled: Bool) {
            guard let face = faces[panel] else { return }
            if face.entity.parent !== anchor { anchor.addChild(face.entity) }
            if face.entity.isEnabled != enabled { face.entity.isEnabled = enabled }
            if enabled { face.hang(at: point, width: width) }
        }
        attach(.plaque, V(0, -0.4, -1.035), 0.5, playing)
        attach(.folio, V(0, 0, -0.955) + hands.page, 0.73, session.sheet != nil && !failed)
        attach(.status, V(0, 0, -1.18), 0.58, (!settled && !session.crossing) || failed)
        let choosing = playing && game.chapter.isRoom && !game.sealed
        for (panel, site) in [(Panel.cradle, Site.cradle), (.middle, .middle), (.receiver, .receiver)] {
            let p = Layout.socket(site)
            let available = site != .middle || game.chapter != .scriptorium
            attach(
                panel, V(p.x, -0.367, p.z + 0.267), site == .middle ? 0.33 : 0.272, choosing && available)
        }
        if let place = captionPlace {
            attach(.caption, place, 0.46, true)
        } else {
            attach(.caption, .zero, 0.46, false)
        }
    }

    // Where the caption hangs now, or nil when nobody is speaking.
    private var captionPlace: V? {
        guard let caption, !session.crossing else { return nil }
        // A whisper about something already done would only confuse.
        guard speech.until > elapsed, speech.about == nil || speech.about == session.game else {
            self.caption = nil
            return nil
        }
        guard case .resident(let id) = caption else {
            return playing ? speech.at ?? V(0, 0.36, -1.1) : nil
        }
        // Beside the light, but always at a comfortable reading distance.
        guard let at = lanterns?.position(id) else { return nil }
        var beside = simd_normalize(at) * 1.2 - up * 0.21
        // Keep clear of the farewell.
        if session.game.chapter == .escaped { beside.x = (beside.x < 0 ? -1 : 1) * max(0.74, abs(beside.x)) }
        return beside
    }

    private func show(_ caption: Caption, for seconds: Double, about: Archive? = nil, at: V? = nil) {
        self.caption = caption
        speech = (elapsed + seconds, about, at)
    }

    // MARK: Residents

    private func people(_ dt: Float) {
        guard let lanterns else { return }
        let chapter = session.game.chapter
        // Residents talk while the farewell is open, but wait behind any other page.
        lanterns.root.isEnabled = settled && (session.sheet == nil || chapter == .escaped)
        guard lanterns.root.isEnabled else { return }
        let arrived = peopled !== current
        if arrived {
            lanterns.clear()
            peopled = current
            caption = nil
            nextBeacon = elapsed + 5
            answerAt = chapter.isRoom ? nil : elapsed + 1.6
            farewellAt = chapter == .escaped ? elapsed + 24 : nil
        }
        let fresh = lanterns.show(session.choir.present(in: chapter), in: chapter)
        #if os(visionOS)
            for id in fresh { describe(resident: id) }
        #endif
        let touched = lanterns.update(
            dt, still: reduced, eye: senses.head, met: session.choir.knows, beckons: beckons(lanterns),
            hands: senses.hands.compactMap(\.fingertip))
        for id in touched { greet(id) }
        if !arrived { for id in fresh { callOut(id) } }
        if let time = answerAt, elapsed >= time {
            answerAt = nil
            lanterns.sing(session.rollCall(place: lanterns.position))
        }
        guard elapsed >= nextBeacon else { return }
        nextBeacon = elapsed + 6
        let waiting = session.choir.present(in: chapter).filter { !session.choir.knows($0) }
        if !waiting.isEmpty { callOut(waiting[Int(elapsed / 6) % waiting.count]) }
    }

    // A pointing finger, or a pinch held on a light, calls it over.
    private func beckons(_ lanterns: Lanterns) -> [Int: Ray] {
        var calls = [Int: Ray]()
        for ray in senses.hands.compactMap(\.pointing) {
            if let id = lanterns.pick(ray) { calls[id] = ray }
        }
        if let id = hands.beckoned, let at = lanterns.position(id) {
            calls[id] = Ray(origin: senses.head, direction: simd_normalize(at - senses.head))
        }
        return calls
    }

    private func callOut(_ id: Int) {
        guard let at = lanterns?.position(id) else { return }
        lanterns?.flare(id)
        session.beacon(id, at: at)
    }

    func greet(_ id: Int) {
        guard let lanterns, let at = lanterns.position(id) else { return }
        let first = session.greet(id, at: at)
        lanterns.flare(id)
        show(.resident(id), for: 3 + Double(Resident.all[id].line.count) * 0.05)
        nextBeacon = elapsed + 6
        if first && !reduced { lanterns.ripple(at: at, reach: 0.45) }
    }

    func ring(_ at: V) {
        guard let lanterns, let beats = session.ring(at: at, now: elapsed, place: lanterns.position) else { return }
        lanterns.sing(beats)
        guard !reduced else { return }
        lanterns.ripple(at: at, reach: 3.4, clearing: senses.head)
        current?.stir()
        current?.tide?.ripple(at: at, 1)
    }

    func whisper() {
        guard session.sheet == nil, !session.busy else { return }
        let text = session.overhear()
        show(.whisper(text), for: 4 + Double(text.count) * 0.05, about: session.game)
        session.beacon(4, at: senses.head + senses.gaze.act(V(0.15, 0, 0)))
    }

    // MARK: Outside

    private func lookOut(_ dt: Float) {
        let raised = hands.lens
        current?.outside.glass = raised != nil
        guard let lens else { return }
        guard let raised, let current, playing else {
            if lens.raised { lens.lower() }
            session.lowerGlass()
            return
        }
        lens.study(current)
        lens.raise(to: raised, eye: senses.head, dt)
        guard let sight = session.study(eye: senses.head, direction: lens.direction, dt) else { return }
        show(
            .sight(sight), for: 4 + Double(sight.line.count) * 0.06,
            at: senses.head + lens.direction * 1.1 - up * 0.33)
    }

    // Looks at whatever the log is still missing here, for a player who can't aim the glass.
    func studyNext() {
        let sights = Sighting.in(session.game.chapter)
        guard let next = sights.first(where: { !session.vigil.knows($0.id) }) ?? sights.first else { return }
        session.lowerGlass()
        let aim = next.at - senses.head
        if let sight = session.study(eye: senses.head, direction: aim, Vigil.dwell) {
            show(.sight(sight), for: 4 + Double(sight.line.count) * 0.06)
        }
        session.lowerGlass()
    }

    // Gulls carry through the gap in the night. Past the last door, the farewell waits its turn.
    private func passTime() {
        guard settled else { return }
        let chapter = session.game.chapter
        let outdoors = chapter == .escaped
        if chapter.rawValue >= Chapter.meridian.rawValue && elapsed >= nextGull {
            let level = [0, 0, 0.04, 0.08, 0.12, 0.2][chapter.rawValue]
            if nextGull > 0 { session.gull(at: outdoors ? V(1, 1, -4) : V(0.4, 1, 4), level: level) }
            nextGull = elapsed + 8 + .random(in: 0...9)
        }
        guard let time = farewellAt, session.sheet == nil, hands.lens == nil, elapsed >= time else { return }
        farewellAt = nil
        session.farewell()
    }

    func pause() {
        farewellAt = nil
        session.pause()
    }
}
