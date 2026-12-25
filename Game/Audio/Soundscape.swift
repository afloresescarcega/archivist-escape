import AVFoundation
import RealityKit
import simd

// Every sound with a place in the room. Positions are in the player's space.
@MainActor
final class Soundscape {
    struct Note {
        let frequency: Double
        let at: V
        let delay: Double
    }

    private static let headroom = 1.3  // A first greeting hums louder than nominal.

    let water = WaterAudio()
    let music = Orchestra { Bundle.main.url(forResource: $0.rawValue, withExtension: "m4a") }
    private var cues: [Cue: AudioFileResource] = [:]
    private var emitters: [Cue: Entity] = [:]
    private var voices = [Entity]()
    private var cursor = 0
    private var bank: [Synth: AudioBufferResource] = [:]
    private var pending = [Task<Void, Never>]()
    private var chorister = [AudioPlaybackController]()
    private var singers = [Task<Void, Never>]()
    private var enabled = false

    func prepare(in scene: Entity) async {
        func emitter() -> Entity {
            let entity = Entity()
            entity.spatialAudio = SpatialAudioComponent(
                reverbLevel: -12, distanceAttenuation: .rolloff(factor: 0.6))
            scene.addChild(entity)
            return entity
        }
        voices = (0..<18).map { _ in emitter() }
        for cue in Cue.allCases {
            guard !Task.isCancelled else { return }
            emitters[cue] = emitter()
            guard cues[cue] == nil, let url = Bundle.main.url(forResource: cue.rawValue, withExtension: "m4a")
            else { continue }
            do {
                cues[cue] = try await AudioFileResource(contentsOf: url)
            } catch {
                print("Could not load \(cue.rawValue) sound: \(error)")
            }
        }
        await rehearse()
    }

    // Renders the common voices ahead of time, off the main thread.
    private func rehearse() async {
        guard bank.isEmpty else { return }
        let pitches = (0..<6).map(Resident.pitch)
        let notes = Session.notes
        var parts = pitches.flatMap { p in [1, 0.5, 2].map { Synth.hum(p * $0) } }
        parts += notes.flatMap {
            [Synth.bell($0), .bell($0, reversed: true), .bell($0 / 2), .bell($0 / 2, reversed: true)]
        }
        parts +=
            (0...8).map { Synth.click($0) } + [.gull(calls: 2), .gull(calls: 3), .bell(98), .bell(880), .bell(440)]
        parts += (1..<Valve.need).map { .bell(440 + 110 * Double($0)) }
        for part in parts where bank[part] == nil {
            let samples = await Task.detached(priority: .utility) { part.samples }.value
            guard !Task.isCancelled else { return }
            bank[part] = Self.resource(samples)
        }
    }

    private static func resource(_ samples: [Float]) -> AudioBufferResource? {
        guard let format = AVAudioFormat(standardFormatWithSampleRate: Synth.rate, channels: 1),
            let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(samples.count)),
            let channel = buffer.floatChannelData?[0]
        else { return nil }
        buffer.frameLength = buffer.frameCapacity
        for (i, sample) in samples.enumerated() { channel[i] = sample * Float(headroom) }
        return try? AudioBufferResource(buffer: buffer)
    }

    func detach() {
        water.detach()
        hush()
        for task in pending { task.cancel() }
        pending = []
        for emitter in Array(emitters.values) + voices {
            emitter.stopAllAudio()
            emitter.removeFromParent()
        }
        emitters.removeAll()
        voices.removeAll()
    }

    func setPlaying(_ on: Bool) {
        enabled = on
        water.setPlaying(on)
        music.setPlaying(on)
        guard !on else { return }
        hush()
        for emitter in Array(emitters.values) + voices { emitter.stopAllAudio() }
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
        guard enabled, let emitter = emitters[cue], let resource = cues[cue] else { return }
        emitter.stopAllAudio()
        emitter.position = source
        emitter.playAudio(resource)
    }

    // MARK: Bells and voices

    func strike(_ frequency: Double, at p: V, level: Double, reversed: Bool = false, delay: Double = 0) {
        sound(.bell(frequency, reversed: reversed), at: p, level: level, after: delay)
    }

    func gull(at p: V, level: Double) { sound(.gull(calls: .random(in: 2...3)), at: p, level: level) }

    // Higher and sharper as `strain` nears 1.
    func click(at p: V, strain: Float) {
        sound(.click(Int((simd_clamp(strain, 0, 1) * 8).rounded())), at: p, level: 1)
    }

    func hum(_ frequency: Double, at p: V, level: Double) { sound(.hum(frequency), at: p, level: level) }

    // Starts a new song, letting any earlier one fall away.
    func chorus(_ notes: [Note]) {
        hush()
        guard enabled else { return }
        singers = notes.map { note in
            Task { [weak self] in
                try? await Task.sleep(for: .seconds(note.delay), tolerance: .zero)
                guard !Task.isCancelled, let self else { return }
                if let voice = self.voice(.hum(note.frequency), at: note.at, level: 0.85) {
                    self.chorister.append(voice)
                }
            }
        }
    }

    private func hush() {
        for singer in singers { singer.cancel() }
        singers = []
        for voice in chorister { voice.fade(to: -60, duration: 0.25) }
        chorister = []
    }

    private func sound(_ synth: Synth, at p: V, level: Double, after delay: Double = 0) {
        guard enabled, level > 0 else { return }
        guard delay > 0 else {
            voice(synth, at: p, level: level)
            return
        }
        pending.removeAll(where: \.isCancelled)
        pending.append(
            Task { [weak self] in
                try? await Task.sleep(for: .seconds(delay), tolerance: .zero)
                if !Task.isCancelled { self?.voice(synth, at: p, level: level) }
            })
        if pending.count > 8 { pending.removeFirst() }
    }

    @discardableResult
    private func voice(_ synth: Synth, at p: V, level: Double) -> AudioPlaybackController? {
        guard enabled, !voices.isEmpty else { return nil }
        if bank[synth] == nil { bank[synth] = Self.resource(synth.samples) }
        guard let resource = bank[synth] else { return nil }
        let source = voices[cursor % voices.count]
        cursor += 1
        source.stopAllAudio()
        source.position = p
        let playback = source.prepareAudio(resource)
        playback.gain = min(0, 20 * log10(level / Self.headroom))
        playback.play()
        return playback
    }
}
