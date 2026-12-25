import AVFoundation

// Plays the score. Everything runs against one clock, so a piece that fades in joins at the
// same bar and chord as the one fading out. Files stream from disk, a loop or two ahead.
@MainActor
final class Orchestra {
    private static let pad = 0.25  // Seconds of extra loop on each end of a file. Matches score.py.
    private static let level: Float = 0.8
    private static let hush: Float = 0.5

    private struct Voice {
        let player: AVAudioPlayerNode
        var volume: Float = 0
        var target: Float = 1
        var ease: Float  // Seconds to close most of the distance to the target.
    }

    private let engine = AVAudioEngine()
    private let find: (Piece) -> URL?
    private var voices = [Piece: Voice]()
    private var leaving = [Voice]()
    private var wanted: Arrangement?
    private var enabled = false
    private var epoch: UInt64 = 0
    private var volume = Orchestra.level
    private var fading: Task<Void, Never>?
    private var watchers = [Task<Void, Never>]()

    init(find: @escaping (Piece) -> URL?) {
        self.find = find
        // Headphones and spatial audio settings can change the hardware's format under the engine.
        watch(.AVAudioEngineConfigurationChange, from: engine)
        #if !os(macOS)
            watch(AVAudioSession.interruptionNotification)
            watch(AVAudioSession.mediaServicesWereResetNotification)
        #endif
    }

    private func watch(_ name: Notification.Name, from source: AVAudioEngine? = nil) {
        let signals = NotificationCenter.default.notifications(named: name, object: source).map { _ in () }
        watchers.append(Task { [weak self] in for await _ in signals { self?.restart() } })
    }

    // What's playing now, for the debugger and the tests.
    var playing: Set<Piece> { Set(voices.keys) }

    func setPlaying(_ on: Bool) {
        guard enabled != on else { return }
        enabled = on
        if on { epoch = mach_absolute_time() }
        update()
    }

    func follow(_ arrangement: Arrangement) {
        guard wanted != arrangement else { return }
        wanted = arrangement
        update()
    }

    private func restart() {
        guard enabled else { return }
        for voice in Array(voices.values) + leaving { retire(voice) }
        voices = [:]
        leaving = []
        update()
    }

    private func update() {
        defer { fade() }
        guard let wanted, enabled else {
            for piece in voices.keys { release(piece, over: 0.05) }
            for i in leaving.indices { leaving[i].ease = 0.05 }
            return
        }
        let cast = [wanted.room] + wanted.layers
        for piece in cast where voices[piece] == nil { enter(piece) }
        for piece in voices.keys where !cast.contains(piece) { release(piece, over: piece.isLayer ? 1.4 : 1.8) }
    }

    private func enter(_ piece: Piece) {
        guard let url = find(piece), let file = try? AVAudioFile(forReading: url) else { return }
        let player = AVAudioPlayerNode()
        engine.attach(player)
        engine.connect(player, to: engine.mainMixerNode, format: file.processingFormat)
        player.volume = 0
        if !engine.isRunning {
            engine.mainMixerNode.outputVolume = volume
            engine.prepare()
            guard (try? engine.start()) != nil else {
                engine.detach(player)
                return
            }
        }
        let rate = file.processingFormat.sampleRate
        let first = AVAudioFramePosition(Self.pad * rate)
        let length = AVAudioFramePosition(piece.duration * rate)
        let start = mach_absolute_time() + AVAudioTime.hostTime(forSeconds: 0.08)
        let elapsed = AVAudioTime.seconds(forHostTime: start - epoch)
        let into = AVAudioFramePosition(elapsed.truncatingRemainder(dividingBy: piece.duration) * rate)
        let score = Score(player: player, file: file, first: first, length: length)
        score.queue(from: into)
        score.queue()
        player.play(at: AVAudioTime(hostTime: start))
        voices[piece] = Voice(player: player, ease: piece.isLayer ? 0.9 : 1.2)
    }

    private func release(_ piece: Piece, over seconds: Float) {
        guard var voice = voices.removeValue(forKey: piece) else { return }
        voice.target = 0
        voice.ease = seconds
        leaving.append(voice)
    }

    private func retire(_ voice: Voice) {
        voice.player.stop()
        engine.detach(voice.player)
    }

    private func fade() {
        guard fading == nil else { return }
        fading = Task { [weak self] in
            var last = ContinuousClock.now
            while !Task.isCancelled {
                try? await Task.sleep(for: .milliseconds(16))
                let now = ContinuousClock.now
                guard let self, self.ease(Float((now - last) / .seconds(1))) else { break }
                last = now
            }
            self?.fading = nil
        }
    }

    // Moves every volume along. Returns whether anything still has a way to go.
    private func ease(_ dt: Float) -> Bool {
        var busy = false
        func step(_ value: inout Float, _ target: Float, _ seconds: Float) {
            value = abs(value - target) < 0.002 ? target : approach(value, target, 1 / seconds, dt)
            if value != target { busy = true }
        }
        step(&volume, Self.level * (wanted?.hushed == true ? Self.hush : 1), 0.6)
        engine.mainMixerNode.outputVolume = volume
        for piece in voices.keys {
            step(&voices[piece]!.volume, voices[piece]!.target, voices[piece]!.ease)
            voices[piece]!.player.volume = voices[piece]!.volume
        }
        for i in leaving.indices {
            step(&leaving[i].volume, 0, leaving[i].ease)
            leaving[i].player.volume = leaving[i].volume
        }
        for voice in leaving where voice.volume == 0 { retire(voice) }
        leaving.removeAll { $0.volume == 0 }
        if !enabled && leaving.isEmpty { engine.pause() }
        return busy
    }
}

// Keeps a looping file queued on its player. The callbacks arrive on the player's own thread.
private final class Score: @unchecked Sendable {
    private weak var player: AVAudioPlayerNode?
    private let file: AVAudioFile
    private let first: AVAudioFramePosition
    private let length: AVAudioFramePosition

    init(player: AVAudioPlayerNode, file: AVAudioFile, first: AVAudioFramePosition, length: AVAudioFramePosition) {
        self.player = player
        self.file = file
        self.first = first
        self.length = length
    }

    func queue(from offset: AVAudioFramePosition = 0) {
        player?.scheduleSegment(
            file, startingFrame: first + offset, frameCount: AVAudioFrameCount(length - offset), at: nil,
            completionCallbackType: .dataConsumed
        ) { _ in
            // Stopping a player also lands here, so check that it's still going.
            DispatchQueue.main.async {
                if self.player?.isPlaying == true { self.queue() }
            }
        }
    }
}
