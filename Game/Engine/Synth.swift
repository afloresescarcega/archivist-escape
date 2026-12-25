import Foundation

// Bells, voices and clicks as raw samples, so they can take any pitch. Nothing here plays
// them. The levels match the Quest version's oscillators.
enum Synth: Hashable {
    case bell(Double, reversed: Bool = false)
    case hum(Double)
    case click(Int)  // Strain from 0 to 8.
    case gull(calls: Int)

    static let rate = 48000.0

    var samples: [Float] {
        switch self {
        case .bell(let frequency, let reversed): Self.bell(frequency, reversed)
        case .hum(let frequency): Self.hum(frequency)
        case .click(let strain): Self.click(Double(strain) / 8)
        case .gull(let calls): Self.gull(calls)
        }
    }

    private static func render(_ seconds: Double, _ sample: (Double) -> Double) -> [Float] {
        (0..<Int(seconds * rate)).map { Float(sample(Double($0) / rate)) }
    }

    // Falls from 1 at `start` to nothing at `end`, evenly to the ear.
    private static func fall(_ t: Double, _ start: Double, _ end: Double) -> Double {
        t >= end ? 0 : pow(0.0001, max(0, t - start) / (end - start))
    }

    // Upside down, the sound arrives before the strike.
    private static func bell(_ frequency: Double, _ reversed: Bool) -> [Float] {
        let partials = [(1, 0.5, 2.6), (2.008, 0.2, 1.7), (3.24, 0.11, 0.9), (5.41, 0.05, 0.4)]
        return render(reversed ? 0.8 : 2.6) { t in
            partials.reduce(0) { sum, partial in
                let (ratio, gain, decay) = partial
                let envelope: Double
                if reversed {
                    envelope = t < 0.7 ? pow(0.0001, 1 - t / 0.7) : max(0, 1 - (t - 0.7) / 0.08)
                } else {
                    envelope = t < 0.006 ? t / 0.006 : fall(t, 0.006, decay)
                }
                return sum + gain * envelope * sin(2 * .pi * frequency * ratio * t)
            }
        }
    }

    // One resident humming: two reeds a hair apart, softened, with a slow vibrato.
    private static func hum(_ frequency: Double) -> [Float] {
        var throat = Filter(lowpass: min(2400, frequency * 2.6), q: pow(10, 1.4 / 20))
        var phases = [0.0, 0.0]
        return render(1.75) { t in
            let vibrato = 7 * sin(2 * .pi * 5.2 * t)
            for (i, detune) in [-5.0, 6].enumerated() {
                phases[i] += frequency * pow(2, (detune + vibrato) / 1200) / rate
                phases[i] -= phases[i].rounded(.down)
            }
            let triangle = 1 - 4 * abs(phases[0] - 0.5)
            let reeds = triangle + saw(phases[1], step: frequency / rate)
            let rise = min(1, t / 0.09)
            let decay = t < 0.45 ? 1 : exp(-(t - 0.45) / 0.28)
            return 0.17 * rise * decay * min(1, (1.75 - t) / 0.05) * throat.next(reeds)
        }
    }

    // A dry mechanical click. Higher and sharper as the strain grows.
    private static func click(_ strain: Double) -> [Float] {
        let frequency = 900 + 900 * strain
        return render(0.06) { t in
            let square: Double = (t * frequency).truncatingRemainder(dividingBy: 1) < 0.5 ? 1 : -1
            return (0.3 + 0.2 * strain) * fall(t, 0, 0.05) * square
        }
    }

    // A gull, a long way off.
    private static func gull(_ calls: Int) -> [Float] {
        var beak = Filter(bandpass: 1900, q: 2.2)
        var phase = 0.0
        return render(Double(calls) * 0.46 + 0.1) { t in
            let call = min(calls - 1, Int(t / 0.46))
            let u = t - Double(call) * 0.46
            let top = 1240 - 60 * Double(call)
            let frequency =
                u < 0.09 ? 780 + (top - 780) * u / 0.09 : top * pow(690 / top, min(1, (u - 0.09) / 0.31))
            phase += frequency / rate
            phase -= phase.rounded(.down)
            let envelope = u < 0.05 ? u / 0.05 : fall(u, 0.05, 0.4)
            return envelope * beak.next(saw(phase, step: frequency / rate))
        }
    }

    // A sawtooth with its corner rounded off, so high notes don't ring falsely.
    private static func saw(_ phase: Double, step: Double) -> Double {
        var value = 2 * phase - 1
        if phase < step {
            let x = phase / step
            value -= x + x - x * x - 1
        } else if phase > 1 - step {
            let x = (phase - 1) / step
            value -= x * x + x + x + 1
        }
        return value
    }
}

private struct Filter {
    private let b: (Double, Double, Double)
    private let a: (Double, Double)
    private var x = (0.0, 0.0)
    private var y = (0.0, 0.0)

    init(lowpass frequency: Double, q: Double) {
        let w = 2 * Double.pi * frequency / Synth.rate
        let alpha = sin(w) / (2 * q)
        let a0 = 1 + alpha
        b = ((1 - cos(w)) / 2 / a0, (1 - cos(w)) / a0, (1 - cos(w)) / 2 / a0)
        a = (-2 * cos(w) / a0, (1 - alpha) / a0)
    }

    init(bandpass frequency: Double, q: Double) {
        let w = 2 * Double.pi * frequency / Synth.rate
        let alpha = sin(w) / (2 * q)
        let a0 = 1 + alpha
        b = (alpha / a0, 0, -alpha / a0)
        a = (-2 * cos(w) / a0, (1 - alpha) / a0)
    }

    mutating func next(_ value: Double) -> Double {
        let out = b.0 * value + b.1 * x.0 + b.2 * x.1 - a.0 * y.0 - a.1 * y.1
        x = (value, x.0)
        y = (out, y.0)
        return out
    }
}
