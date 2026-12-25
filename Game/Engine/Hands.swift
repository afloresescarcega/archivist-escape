import Foundation
import simd

// The rules behind the machines you work by hand: a valve you crack like a safe, a glass
// you turn over, things you haul toward you, and a hand cupped to your ear.

func wrap(_ angle: Float) -> Float { angle - tau * (angle / tau).rounded() }

enum ValveEvent { case tick, skip, engage, slip, open }

// The intake wheel skips a tooth. Feel for the skip, then turn back the other way to
// catch it. Each catch moves the bad tooth. Three in a row open the intake.
struct Valve {
    static let need = 3
    static let tooth = tau / 12
    static let window: Float = 1.1  // How far past the skip you can still turn back, in radians.
    private static let gaps: [Float] = [5.2, 3.4, 7.1]
    private(set) var angle: Float = 0
    private(set) var pins = 0
    private var direction: Float = 0
    private var peak: Float = 0
    private var notch: Float = 0
    private var skipped = false
    private var loosened: Float = 0

    mutating func turn(_ delta: Float) -> [ValveEvent] {
        var events = advance(delta)
        if direction == 0 {
            guard abs(angle - peak) >= 0.15 else { return events }
            direction = angle > peak ? 1 : -1
            aim()
        }
        let d = direction
        if (angle - peak) * d > 0 { peak = angle }
        let past = (peak - notch) * d
        if !skipped && past >= 0 {
            skipped = true
            events.append(.skip)
        }
        if past > Self.window {
            // Missed it. The same tooth comes round again.
            notch = peak + d * tau * 0.7
            skipped = false
        }
        // Small tremors aren't a change of direction.
        guard (peak - angle) * d > 0.35 else { return events }
        if skipped {
            pins += 1
            events.append(.engage)
        } else if pins > 0 {
            pins -= 1
            events.append(.slip)
        }
        if pins == Self.need {
            reset()
            return events + [.open]
        }
        direction = -d
        peak = angle
        aim()
        return events
    }

    // With the intake open, one full turn either way lets the water go.
    mutating func release(_ delta: Float) -> [ValveEvent] {
        let events = advance(delta)
        loosened += delta
        guard abs(loosened) >= tau else { return events }
        reset()
        return events + [.open]
    }

    // Nothing to bite on: the wheel spins but the pins never set.
    mutating func spin(_ delta: Float) -> [ValveEvent] {
        let events = advance(delta)
        reset()
        return events
    }

    private mutating func advance(_ delta: Float) -> [ValveEvent] {
        let from = floor(angle / Self.tooth)
        angle += delta
        return floor(angle / Self.tooth) == from ? [] : [.tick]
    }

    private mutating func aim() {
        notch = peak + direction * Self.gaps[pins]
        skipped = false
    }

    private mutating func reset() {
        pins = 0
        direction = 0
        peak = angle
        skipped = false
        loosened = 0
    }
}

// A hand can turn something by circling it or by rolling the wrist. Doing both at once
// is one turn, so the larger motion counts.
struct Twist {
    private var bearing: Float?
    private var roll: Float?

    // `offset` is the hand's position on the wheel's face. `roll` is the wrist's angle.
    mutating func move(_ offset: SIMD2<Float>?, roll next: Float?) -> Float {
        // Too close to the hub, a bearing is mostly noise.
        let angle = offset.flatMap { simd_length($0) > 0.03 ? atan2($0.y, $0.x) : nil }
        let circled = angle.flatMap { a in bearing.map { wrap(a - $0) } } ?? 0
        let rolled = next.flatMap { a in roll.map { wrap(a - $0) } } ?? 0
        bearing = angle
        roll = next
        return abs(circled) > abs(rolled) ? circled : rolled
    }
}

// The glass goes over once it's well past level. Short of that it falls back.
let overturned: Float = 1.9

// 0 to 1. Draw a hand toward yourself or down, or tip it down from the wrist.
func haul(from: V, to: V, tipped: Float = 0) -> Float {
    let moved = to - from
    let toward = simd_length(from) > 0.01 ? simd_dot(moved, simd_normalize(-from)) : 0
    return simd_clamp(max(max(toward, -moved.y) / 0.2, tipped / 0.4), 0, 1)
}

// `hand` is in the head's own space: x to the right, y up, z behind.
func cupped(_ hand: V) -> Bool {
    simd_length(V(abs(hand.x) - 0.11, hand.y + 0.03, hand.z - 0.01)) < 0.12
}

// A pinch from across the room holds a wheel by the rim. It turns as the hand circles, and a
// hand that wanders is reined in, so circles needn't be centered on the hub.
struct Rim {
    static let grasp: Float = 0.09
    static let leash: Float = 0.14
    private(set) var offset: SIMD2<Float>

    // `at` is the spot on the wheel's face the player looked at.
    init(grabbing at: SIMD2<Float>) {
        let r = simd_length(at)
        offset = r > 0.02 ? at * (Self.grasp / r) : SIMD2(0, Self.grasp)
    }

    mutating func move(_ by: SIMD2<Float>) -> SIMD2<Float> {
        offset += by
        let r = simd_length(offset)
        if r > Self.leash { offset *= Self.leash / r }
        return offset
    }
}

// How far a hand rolled between two poses, about `axis`.
func rolled(from: simd_quatf, to: simd_quatf, about axis: V) -> Float {
    let turn = to * from.inverse
    return wrap(2 * atan2(simd_dot(turn.imag, axis), turn.real))
}

// Listens for a hand cupped to an ear. Headset cameras often lose a hand that close to the
// head, so one that vanished on its way there still counts for a while.
struct Ear {
    static let pause: Float = 0.6
    private static let patience: Float = 5
    private var held: Float = 0
    private var heard = false
    private var hands: [(last: V?, lost: Float)] = [(nil, 0), (nil, 0)]

    // Hands are in the head's own space, or nil when out of sight. Returns true once per listen.
    mutating func listen(left: V?, right: V?, dt: Float) -> Bool {
        var cupping = false
        for (i, hand) in [left, right].enumerated() {
            if let hand {
                hands[i] = (hand, 0)
                if cupped(hand) { cupping = true }
            } else if let last = hands[i].last {
                hands[i].lost += dt
                let near = simd_length(V(abs(last.x) - 0.11, last.y + 0.03, last.z - 0.01)) < 0.2
                if near && hands[i].lost < Self.patience { cupping = true }
            }
        }
        guard cupping else {
            held = 0
            heard = false
            return false
        }
        held += dt
        guard !heard, held >= Self.pause else { return false }
        heard = true
        return true
    }
}

// Whether an index finger is out on its own, the way people point.
struct Pointing {
    var wrist: V
    var knuckle: V
    var middle: V  // The index finger's middle joint.
    var tip: V
    var thumb: V
    var others: [(knuckle: V, tip: V)]

    var holds: Bool {
        let reach = simd_distance(knuckle, middle) + simd_distance(middle, tip)
        let straight = simd_distance(knuckle, tip) > 0.93 * reach
        // Curled fingers end nearer the wrist than an open hand's would.
        let curled = others.allSatisfy { simd_distance($0.tip, wrist) < 1.25 * simd_distance($0.knuckle, wrist) }
        return straight && curled && simd_distance(thumb, tip) > 0.04
    }
}
