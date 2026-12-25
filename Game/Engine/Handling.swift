import Foundation
import simd

typealias V = SIMD3<Float>

enum Layout {
    static func socket(_ site: Site) -> V {
        switch site {
        case .cradle: V(-0.635, -0.33, -1.58)
        case .hand: V(-0.326, 0.018, -1.19)
        case .middle: V(0, -0.33, -1.97)
        case .receiver: V(0.635, -0.33, -1.58)
        }
    }

    static func position(_ game: Archive) -> V {
        let p = socket(game.site)
        if game.site == .hand { return p }
        if game.inverted && game.site != .middle { return p + V(0, 1, 0) * 0.68 }
        if game.flooded && game.site == .receiver && game.chapter == .cistern {
            return p + V(0, 1, 0) * (game.measure == .large ? 0.61 : 0.39)
        }
        return p + V(0, 1, 0) * (0.1 + 0.118 * game.apparent.factor)
    }
}

// How far the chamber lets an object travel, held or thrown.
enum Reach {
    static let low = V(-1.65, -0.94, -2.55)
    static let high = V(1.65, 1.08, -0.39)
}

// A thrown object coasts on the archive's thin gravity and rebounds where the fold begins.
struct Toss {
    static let threshold: Float = 0.85
    static let limit: Float = 3.4
    private(set) var position: V
    private(set) var velocity: V
    private(set) var age: Float = 0

    init?(from position: V, velocity: V) {
        let speed = simd_length(velocity)
        guard speed > Self.threshold else { return nil }
        self.position = position
        self.velocity = velocity * min(1, Self.limit / speed)
    }

    var speed: Float { simd_length(velocity) }
    var settling: Bool { speed < 0.4 }  // Slow enough to be caught by a mount.
    var done: Bool { speed < 0.1 }

    // Returns the rebound speed when the object meets the fold, or 0.
    mutating func step(_ dt: Float) -> Float {
        age += dt
        velocity *= exp(-1.9 * dt)
        let next = position + velocity * dt
        position = simd_clamp(next, Reach.low, Reach.high)
        var struck: Float = 0
        for i in 0..<3 where position[i] != next[i] {
            struck = max(struck, abs(velocity[i]))
            velocity[i] *= -0.78
        }
        return struck
    }
}

// A pinch owns the object's pose. The archive only changes at pickup, scale steps and release.
struct Grip {
    let origin: V
    let source: Site
    private(set) var moved = false
    private var trail = [(p: V, t: Double)]()
    private var turns = [Double]()
    private var stroke: V?

    init(origin: V, source: Site) {
        self.origin = origin
        self.source = source
    }

    // Follows the hand. Returns true when quick back-and-forth strokes add up to a shake.
    mutating func track(_ p: V, at t: Double) -> Bool {
        if let last = trail.last, t - last.t < 0.004 { return false }
        trail.append((p, t))
        while trail.count > 2 && t - trail[0].t > 0.11 { trail.removeFirst() }
        let v = velocity(at: t)
        guard simd_length(v) > 0.65 else { return false }
        let turned = stroke.map { simd_dot($0, v) < 0 } ?? false
        stroke = v
        guard turned else { return false }
        turns.removeAll { t - $0 >= 0.9 }
        turns.append(t)
        guard turns.count >= 3 else { return false }
        turns = []
        return true
    }

    // Meters per second over the last tenth of a second. A hand that has stopped reads as still.
    func velocity(at t: Double) -> V {
        guard let first = trail.first, let last = trail.last,
            last.t - first.t > 0.012, t - last.t < 0.08
        else { return .zero }
        return (last.p - first.p) / Float(last.t - first.t)
    }

    mutating func position(translation: V) -> V {
        if simd_length_squared(translation) > 0.035 * 0.035 { moved = true }
        return simd_clamp(origin + translation, Reach.low, Reach.high)
    }

    // A thrown object has already left where it was picked up.
    mutating func drift() { moved = true }

    // A remote pinch traces a viewing ray. Allow depth error so a seated player
    // can dock without physically reaching through the table.
    func target(at position: V, in game: Archive) -> Site? {
        guard moved, game.site == .hand, game.chapter.isRoom, !game.sealed else { return nil }
        // The inspection position sits in front of the cradle from the viewer's perspective.
        guard simd_distance_squared(position, Layout.socket(.hand)) > 0.14 * 0.14 else { return nil }
        let depth = -position.z
        guard depth > 0.87, position.y > -0.38 else { return nil }
        var nearest: Site?
        var best: Float = 1
        for site in [Site.cradle, .middle, .receiver] {
            if site == .middle && game.chapter == .scriptorium { continue }
            let base = Layout.socket(site)
            let d = -base.z
            let projected = position * (d / depth)
            // Letting go near the starting mount should leave the object in the air. Only a
            // release right over it puts the object back.
            let dx = (projected.x - base.x) / (site == .cradle ? 0.15 : 0.30)
            let bottom = base.y - 0.03
            let top: Float = site == .receiver && game.chapter != .scriptorium ? 0.51 : 0.055
            let dy = max(0, bottom - projected.y, projected.y - top) / 0.14
            let distance = dx * dx + dy * dy
            if distance < best {
                nearest = site
                best = distance
            }
        }
        return nearest
    }

    static func restingPoint(_ p: V, size: Measure) -> V {
        // Keep the entire console usable even when a large object is released over it.
        let radius = size.factor * 0.18
        let overConsole = abs(p.x) < 0.49 + radius && p.y < -0.20 * abs(p.z) + radius
        if overConsole || p.z > -0.72 || p.y < -0.48 || abs(p.x) > 1.25 || p.y > 0.75 {
            return Layout.socket(.hand)
        }
        return p
    }
}
