import simd

enum ContactSource: Int, CaseIterable {
    case shell, leftHand, rightHand, artifact
}

enum WaterVoice: String, CaseIterable {
    case chassis, fingertip, sweep, droplets, submergedBell, wetGlass, swell, sluice, ebb
}

struct Impact {
    let point: V
    let voice: WaterVoice
    let energy: Float
    var rate: Double = 1
}

// Use different entry and exit depths so a hand resting at the waterline stays quiet.
struct WetContact {
    private(set) var wet = false
    private var previous: V?
    private var depth: Float = 0
    private var lastSound: Float = -1
    private var origin = V.zero
    private var lastSeen: Float = 0

    mutating func loseTracking(at time: Float) {
        if time - lastSeen > 0.24 { self = WetContact() }
    }

    mutating func sample(
        _ point: V, surface: Float, source: ContactSource, state: Archive,
        time: Float, dt: Float
    ) -> Impact? {
        lastSeen = time
        let next = surface - point.y
        let travel = previous.map { simd_distance(point, $0) } ?? 0
        let speed = previous == nil ? 0 : max(abs(next - depth), travel) / max(0.008, dt)
        let energy = min(1, 0.21 + speed * 0.49)
        previous = point
        depth = next
        let crossing = wet ? next < -0.04 : next > 0.006
        if crossing {
            wet.toggle()
            origin = point
        }
        // Sensor noise travels a long path without moving far from the last splash.
        let stirring =
            wet && source != .shell && speed > 0.08 && next < 0.24
            && simd_distance_squared(origin, point) > 0.105 * 0.105
        guard crossing || stirring else { return nil }
        guard time - lastSound > (crossing ? 0.11 : 0.27) else { return nil }
        lastSound = time
        origin = point
        let at = V(point.x, surface, point.z)
        if !wet { return Impact(point: at, voice: .droplets, energy: energy) }
        switch source {
        case .shell: return Impact(point: at, voice: .chassis, energy: 0.75)
        case .artifact:
            if !crossing { return Impact(point: at, voice: .sweep, energy: 0.6 * energy, rate: 0.88) }
            let rate = [1.34, 1, 0.71][state.measure.rawValue]
            let voice: WaterVoice = state.chapter == .cistern ? .submergedBell : .wetGlass
            return Impact(point: at, voice: voice, energy: min(1, energy * state.measure.factor + 0.14), rate: rate)
        case .leftHand, .rightHand:
            return Impact(point: at, voice: crossing && speed < 0.55 ? .fingertip : .sweep, energy: energy)
        }
    }
}

struct Wave {
    let center: SIMD2<Float>
    let strength: Float
    var age: Float = 0
    var radius: Float { 0.036 + age * 0.89 }
    var decay: Float { max(0, 1 - age / 1.62) }

    func height(at p: SIMD2<Float>) -> Float {
        let r = radius
        let d2 = simd_distance_squared(p, center)
        guard d2 < (r + 0.16) * (r + 0.16) else { return 0 }
        let offset = sqrt(d2) - r
        guard offset > -0.32 else { return 0 }
        let phase = offset * 10
        let envelope = max(0, 1 - abs(phase + 0.8) / 2.4)
        return cos(phase * 2.6) * envelope * strength * decay * 0.052
    }
}

enum Waterline {
    // A shallow trough around the instrument desk keeps the controls above the surface.
    static func desk(_ p: SIMD2<Float>) -> Float {
        let d = simd_distance_squared(p, SIMD2<Float>(0, -1.56))
        return -0.168 * min(1, max(0, (1.44 - d) / 0.94))
    }

    static func level(flooded: Bool, inverted: Bool) -> Float {
        if inverted { return flooded ? 1.31 : 6.68 }
        return flooded ? -0.465 : -1.58
    }
}
