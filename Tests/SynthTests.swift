import Foundation
import Testing

@testable import ArchiveCore

// How strongly a sound rings at a pitch.
private func energy(_ samples: [Float], at frequency: Double) -> Double {
    var re = 0.0
    var im = 0.0
    for (i, s) in samples.enumerated() {
        let angle = 2 * Double.pi * frequency * Double(i) / Synth.rate
        re += Double(s) * cos(angle)
        im += Double(s) * sin(angle)
    }
    return hypot(re, im) / Double(samples.count)
}

@Test func voicesStayInRangeAndEndInSilence() {
    let pitches = Set(Resident.all.map { Resident.pitch($0.id) })
    let humming = pitches.flatMap { p in [0.5, 1, 2].map { Synth.hum(p * $0) } }
    let bells = [73.4, 98, 146.83, 587.33, 880].flatMap { [Synth.bell($0), .bell($0, reversed: true)] }
    for sound in humming + bells + [.click(0), .click(8), .gull(calls: 2), .gull(calls: 3)] {
        let samples = sound.samples
        let peak = samples.map(abs).max() ?? 0
        let broken = samples.contains { !$0.isFinite }
        #expect(!broken && peak > 0.05 && peak < 1, "\(sound) peaks at \(peak)")
        #expect(abs(samples.last!) < 0.01, "\(sound) would click at the end")
    }
}

@Test func voicesSoundAtTheirPitch() {
    for frequency in [293.66, 440, 587.33] {
        for sound in [Synth.bell(frequency), .hum(frequency)] {
            let samples = sound.samples
            let right = energy(samples, at: frequency)
            #expect(right > 4 * energy(samples, at: frequency * 1.5), "\(sound)")
        }
    }
}

@Test func reversedBellsSwellIntoTheStrike() {
    func loudness(_ s: ArraySlice<Float>) -> Float { s.reduce(0) { $0 + abs($1) } / Float(s.count) }
    let bell = Synth.bell(293.66).samples
    let mirrored = Synth.bell(293.66, reversed: true).samples
    #expect(loudness(bell.prefix(4800)) > 4 * loudness(bell.suffix(4800)))
    #expect(loudness(mirrored.suffix(9600)) > 4 * loudness(mirrored.prefix(9600)))
}
