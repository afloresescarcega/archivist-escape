import Foundation

// One clock drives the geometry, room handoff and audio cues. It advances only
// while the immersive space is actually drawing frames.
struct PassageClock {
    static let length: Float = 4.8
    let reduced: Bool
    private(set) var seconds: Float = 0

    init(reduced: Bool) { self.reduced = reduced }

    mutating func advance(_ delta: TimeInterval, ready: Bool) {
        let end = reduced ? Float(0.62) : Self.length
        let limit = ready ? end : end * 0.5
        seconds = min(limit, seconds + max(0, min(0.1, Float(delta))))
    }

    func rise(_ start: Float, _ end: Float) -> Float {
        let f = min(1, max(0, (seconds - start) / (end - start)))
        return f * f * (3 - 2 * f)
    }

    var outgoing: Float { 1 - (reduced ? rise(0, 0.28) : rise(0.65, 1.34)) }
    var incoming: Float { reduced ? rise(0.33, 0.62) : rise(3.4, 4.41) }
    var done: Bool { seconds >= (reduced ? 0.62 : Self.length) }
    var inFlight: Float { rise(0.59, 1.55) - rise(3.52, 4.68) }
    var carried: Float { rise(0, 0.98) - rise(3.53, 4.66) }
    var distance: Float { rise(1.08, 4.51) * 43.2 + rise(3.98, 4.75) * 6.2 }
}
