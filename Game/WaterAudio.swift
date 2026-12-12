import Foundation
import RealityKit

@MainActor
final class WaterAudio {
    private var files: [WaterVoice: AudioFileResource] = [:]
    private var voices = [Entity]()
    private var cursor = 0
    private var enabled = false
    private var pools = [Entity]()
    private var bed: [AudioPlaybackController] = []
    private var flooded = false
    private var inverted = false

    func prepare(in root: Entity) async {
        func source() -> Entity {
            let entity = Entity()
            entity.spatialAudio = SpatialAudioComponent(gain: -3, reverbLevel: -10)
            root.addChild(entity)
            return entity
        }
        voices = (0..<6).map { _ in source() }
        pools = [source(), source()]
        for cue in WaterVoice.allCases {
            guard !Task.isCancelled else { return }
            guard files[cue] == nil, let url = Bundle.main.url(forResource: cue.rawValue, withExtension: "m4a")
            else { continue }
            do {
                files[cue] = try await AudioFileResource(
                    contentsOf: url, configuration: .init(shouldLoop: cue == .swell))
            } catch {
                print("Unable to load \(cue.rawValue): \(error)")
            }
        }
        updateBed()
    }

    func detach() {
        for entity in voices + pools {
            entity.stopAllAudio()
            entity.removeFromParent()
        }
        voices.removeAll()
        pools.removeAll()
        bed.removeAll()
    }

    func setPlaying(_ active: Bool) {
        enabled = active
        if !enabled {
            for entity in voices { entity.stopAllAudio() }
        }
        updateBed()
    }

    func sync(_ state: Archive) {
        flooded = state.flooded
        inverted = state.inverted
        updateBed()
    }

    private func updateBed() {
        guard flooded, enabled, let swell = files[.swell] else {
            for sound in bed { sound.stop() }
            bed.removeAll()
            return
        }
        for (i, source) in pools.enumerated() {
            source.position = V(i == 0 ? -1.54 : 1.54, inverted ? 1.23 : -0.48, i == 0 ? -0.46 : 0.56)
            if bed.count <= i {
                let playback = source.prepareAudio(swell)
                playback.gain = -8
                playback.speed = i == 0 ? 0.96 : 1.08
                playback.play()
                bed.append(playback)
            }
        }
    }

    func play(_ impact: Impact) {
        guard enabled, !voices.isEmpty, let sample = files[impact.voice] else { return }
        let source = voices[cursor % voices.count]
        cursor += 1
        source.stopAllAudio()
        source.position = impact.point
        let playback = source.prepareAudio(sample)
        playback.gain = -11 + 11 * Double(impact.energy)
        playback.speed = impact.rate * (0.976 + 0.012 * Double(cursor % 5))
        playback.play()
    }
}
