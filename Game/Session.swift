import AVFoundation
import RealityKit
import SwiftUI

@MainActor
final class Soundscape {
    let water = WaterAudio()
    private var music: AVAudioPlayer?
    private var cues: [Cue: AudioFileResource] = [:]
    private var emitters: [Cue: Entity] = [:]

    func prepare(in scene: Entity) async {
        for cue in Cue.allCases {
            guard !Task.isCancelled else { return }
            let emitter = Entity()
            emitter.spatialAudio = SpatialAudioComponent(reverbLevel: -12)
            scene.addChild(emitter)
            emitters[cue] = emitter
            guard cues[cue] == nil, let url = Bundle.main.url(forResource: cue.rawValue, withExtension: "m4a")
            else { continue }
            do {
                cues[cue] = try await AudioFileResource(contentsOf: url)
            } catch {
                print("Could not load \(cue.rawValue) sound: \(error)")
            }
        }
    }

    func detach() {
        water.detach()
        for emitter in emitters.values { emitter.removeFromParent() }
        emitters.removeAll()
    }

    func setPlaying(_ enabled: Bool) {
        water.setPlaying(enabled)
        if enabled {
            if music == nil, let url = Bundle.main.url(forResource: "Drift", withExtension: "m4a") {
                music = try? AVAudioPlayer(contentsOf: url)
                music?.numberOfLoops = -1
                music?.volume = 0.65
            }
            music?.play()
        } else {
            music?.pause()
            for emitter in emitters.values { emitter.stopAllAudio() }
        }
    }

    func travel(from before: PassageClock, to now: PassageClock) {
        if before.seconds == 0 {
            play(now.reduced ? .passage : .unfold, at: Layout.arch * 0.59)
        }
        guard !now.reduced else { return }
        if before.seconds < 0.61 && now.seconds >= 0.61 { play(.slipstream) }
        if before.seconds < 3.37 && now.seconds >= 3.37 { play(.arrival, at: V(0, 0.21, -1.69)) }
        let angle = now.rise(0.62, 3.98) * tau * 1.25
        emitters[.slipstream]?.position = V(-1.42 * sin(angle), 0.33 * cos(angle * 2), -1.51 * cos(angle))
        let gate = now.rise(0.63, 1.84)
        emitters[.unfold]?.position = Layout.arch * (0.61 - gate) + up * (1.18 * sin(gate * .pi))
    }

    func play(_ cue: Cue, at source: V = V(0, 0, -1)) {
        guard let emitter = emitters[cue], let resource = cues[cue] else { return }
        emitter.stopAllAudio()
        emitter.position = source
        emitter.playAudio(resource)
    }
}

enum Sheet: Equatable {
    case record(Int)
    case manifest, hint, settings, reset, farewell
}

@MainActor @Observable
final class Session {
    private(set) var game = Archive()
    private(set) var started = false
    private(set) var transferring = false
    private(set) var crossing = false
    var busy: Bool { transferring || crossing }
    private(set) var notice = ""
    var sheet: Sheet?
    var immersed = false
    var recenter = 0
    var sound: Bool {
        didSet {
            defaults.set(sound, forKey: "audio")
            soundscape.setPlaying(sound)
        }
    }
    var still: Bool { didSet { defaults.set(still, forKey: "still") } }
    @ObservationIgnored private let defaults: UserDefaults
    @ObservationIgnored private let soundscape = Soundscape()
    @ObservationIgnored private var noticeTask: Task<Void, Never>?
    @ObservationIgnored private var transferTask: Task<Void, Never>?

    init() {
        #if DEBUG
            let testing = ProcessInfo.processInfo.arguments.contains("-passage-test")
            let store = testing ? UserDefaults(suiteName: "LastIndexUITests")! : UserDefaults.standard
            if testing && !ProcessInfo.processInfo.arguments.contains("-restore") {
                store.removePersistentDomain(forName: "LastIndexUITests")
            }
        #else
            let store = UserDefaults.standard
        #endif
        defaults = store
        sound = store.object(forKey: "audio") as? Bool ?? true
        still = store.bool(forKey: "still")
        if let data = store.data(forKey: "passage.v1"),
            let restored = try? JSONDecoder().decode(Archive.self, from: data),
            (0...2).contains(restored.bodyStep)
        {
            game = restored
            started = true
        }
    }

    var latest: Int { game.availableFragments - 1 }
    var unread: Bool { game.readFragments.count < game.availableFragments }

    func connectSound(to room: Entity) async {
        await soundscape.prepare(in: room)
        guard !Task.isCancelled else { return }
        await soundscape.water.prepare(in: room)
        soundscape.water.sync(game)
    }

    func splash(_ event: Impact) {
        if sound { soundscape.water.play(event) }
    }

    func openJournal() {
        guard !busy else { return }
        let next = (0...latest).first { !game.readFragments.contains($0) }
        showLog(next ?? latest)
    }

    func inspectCrystal() {
        guard !busy else { return }
        sheet = .manifest
        if sound { soundscape.play(.tick, at: Layout.carrier) }
    }

    func music(_ active: Bool) { soundscape.setPlaying(active && sound) }

    func begin(newGame: Bool) {
        if newGame { game = Archive() }
        soundscape.water.sync(game)
        started = true
        sheet = nil
        notice = ""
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
        sheet = nil
        immersed = false
    }

    func showLog(_ index: Int) {
        guard (0...latest).contains(index) else { return }
        game.read(index)
        sheet = .record(index)
        save()
        if sound { soundscape.play(.tick) }
    }

    func act(_ command: Command) {
        guard !busy, sheet == nil else { return }
        let response = game.play(command)
        soundscape.water.sync(game)
        if command == .cross && response.cue == .passage {
            crossing = true
        } else if response.cue == .water {
            splash(Impact(point: Layout.socket(.middle), voice: game.flooded ? .sluice : .ebb, energy: 1))
        } else if sound {
            soundscape.play(response.cue, at: source(of: response.cue))
        }
        if response.cue != .blocked { save() }
        noticeTask?.cancel()
        notice = response.text
        if !notice.isEmpty {
            noticeTask = Task {
                try? await Task.sleep(for: .seconds(3.4))
                if !Task.isCancelled { notice = "" }
            }
        }
        if response.cue == .transfer {
            transferring = true
            transferTask = Task {
                try? await Task.sleep(for: .seconds(still ? 0.5 : 2.3))
                guard !Task.isCancelled else { return }
                transferring = false
                showLog(latest)
            }
        }
    }

    func travel(from before: PassageClock, to now: PassageClock) {
        if sound, now.seconds > before.seconds { soundscape.travel(from: before, to: now) }
    }

    func arrive() {
        crossing = false
        if game.chapter == .escaped { sheet = .farewell }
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

    func scale(_ delta: Int) {
        if game.chapter == .table {
            act(delta < 0 ? .shrink : .grow)
        } else if let size = Measure(rawValue: game.measure.rawValue + delta) {
            act(.resize(size))
        }
    }

    private func save() {
        if let data = try? JSONEncoder().encode(game) { defaults.set(data, forKey: "passage.v1") }
    }
}
