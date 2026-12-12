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

// A pinch owns the object's pose. The archive only changes at pickup, scale steps and release.
struct Grip {
    let origin: V
    let source: Site
    private(set) var moved = false

    mutating func position(translation: V) -> V {
        if simd_length_squared(translation) > 0.035 * 0.035 { moved = true }
        let p = origin + translation
        return simd_clamp(p, V(-1.65, -0.94, -2.55), V(1.65, 1.08, -0.39))
    }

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
            let dx = (projected.x - base.x) / 0.30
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
