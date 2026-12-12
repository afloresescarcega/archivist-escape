import Foundation
import simd

typealias UV = SIMD2<Float>
typealias Rotation = simd_quatf
let right = V(1, 0, 0)
let up = V(0, 1, 0)
let front = V(0, 0, 1)
let tau = 2 * Float.pi

func turn(_ angle: Float, _ axis: V = up) -> Rotation {
    Rotation(angle: angle, axis: axis)
}

func radial(_ angle: Float) -> V { V(sin(angle), 0, cos(angle)) }
func dial(_ angle: Float) -> V { V(cos(angle), sin(angle), 0) }

enum Finish: Int {
    case ink, slate, jade, oxidized, bronze, brass, gilt, paper
    case leather, indigo, sea, cedar, amber, flame, mint, coral
}

struct MeshData {
    var positions = [V]()
    var uv = [UV]()
    var triangles = [UInt32]()
}

struct Dice {
    private var state: UInt64
    init(_ seed: Int) { state = UInt64(seed) &+ 823 }
    mutating func value(_ low: Float = 0, _ high: Float = 1) -> Float {
        state = state &* 6_364_136_223_846_793_005 &+ 1_442_695_040_888_963_407
        return low + (high - low) * Float(state >> 40) / 16_777_216
    }
}

// A whole architectural layer shares one texture, one mesh and one draw material.
// Shading is evaluated once in the room's coordinate system, never per frame.
final class Workshop {
    var mesh = MeshData()
    var origin = V.zero
    var rotation = turn(0)
    var scale: Float = 1
    var exposure: Float = 0
    var lamps = [(position: V, width: Float, warm: Bool)]()

    func local(_ offset: V, _ spin: Rotation = turn(0), _ factor: Float = 1, _ build: () -> Void) {
        let saved = (origin, rotation, scale)
        origin = point(offset)
        rotation *= spin
        scale *= factor
        build()
        (origin, rotation, scale) = saved
    }

    func point(_ v: V) -> V { origin + rotation.act(v * scale) }

    func raw(_ a: V, _ b: V, _ c: V, _ d: V, _ lo: UV, _ hi: UV) {
        let i = UInt32(mesh.positions.count)
        mesh.positions.append(contentsOf: [a, b, c, d])
        mesh.uv.append(contentsOf: [lo, UV(hi.x, lo.y), hi, UV(lo.x, hi.y)])
        mesh.triangles.append(contentsOf: [i, i + 1, i + 2, i, i + 2, i + 3])
    }

    func face(_ a: V, _ b: V, _ c: V, _ d: V, _ finish: Finish, _ bias: Float = 0) {
        let p = point(a)
        let q = point(b)
        let r = point(c)
        let s = point(d)
        let normal = simd_normalize(simd_cross(r - p, s - q))
        let center = (p + q + r + s) * 0.25
        let key = simd_dot(normal, V(0.52, 0.76, -0.38))
        let metal = (4...6).contains(finish.rawValue)
        var light = 3 + exposure + key * 2.3 + bias
        if metal {
            light += 1.25 * sin(13 * normal.x - 4 * normal.z + center.x)
            light += 2 * pow(max(0, simd_dot(normal, V(-0.6, 0, 0.8))), 12)
        }
        if finish.rawValue >= 12 { light = 6.4 + key + bias }
        let level = light.isFinite ? Int(min(7, max(0, light.rounded()))) : 3
        let tile = UV(Float(level), Float(15 - finish.rawValue))
        let grid = UV(8, 16)
        raw(p, q, r, s, (tile + 0.024) / grid, (tile + 0.976) / grid)
    }

    func box(_ at: V, _ size: V, _ finish: Finish, _ spin: Rotation = turn(0)) {
        let x = spin.act(right) * (size.x / 2)
        let y = spin.act(up) * (size.y / 2)
        let z = spin.act(front) * (size.z / 2)
        let a = at - x - y
        let b = at + x - y
        let c = at + x + y
        let d = at - x + y
        face(a + z, b + z, c + z, d + z, finish)
        face(b - z, a - z, d - z, c - z, finish)
        face(a - z, a + z, d + z, d - z, finish)
        face(b + z, b - z, c - z, c + z, finish)
        face(d + z, c + z, c - z, d - z, finish)
        face(a - z, b - z, b + z, a + z, finish)
    }

    func rod(_ from: V, _ to: V, _ width: Float, _ finish: Finish) {
        let delta = to - from
        let length = simd_length(delta)
        guard length > 0.00001 else { return }
        box((from + to) / 2, V(width, length, width), finish, Rotation(from: up, to: delta / length))
    }

    func drum(
        _ at: V, _ radius: Float, _ height: Float, _ finish: Finish,
        sides: Int = 32, top: Float? = nil, caps: Bool = true
    ) {
        let lower = at - up * height * 0.5
        let upper = lower + up * height
        var prev = front
        for i in 1...sides {
            let next = radial(tau * Float(i) / Float(sides))
            let a = lower + prev * radius
            let b = lower + next * radius
            let d = upper + prev * (top ?? radius)
            let c = upper + next * (top ?? radius)
            face(a, b, c, d, finish)
            if caps {
                face(d, c, upper, upper, finish)
                if top == nil { face(b, a, lower, lower, finish) }
            }
            prev = next
        }
    }

    func ring(
        _ at: V, _ radius: Float, _ width: Float, _ depth: Float, _ finish: Finish,
        _ spin: Rotation = turn(0), segments: Int = 64, start: Float = 0, sweep: Float = tau
    ) {
        let z = spin.act(front) * depth / 2
        var prev = spin.act(dial(start))
        for i in 1...segments {
            let next = spin.act(dial(start + sweep * Float(i) / Float(segments)))
            let a = at + prev * (radius - width / 2)
            let b = at + prev * (radius + width / 2)
            let c = at + next * (radius + width / 2)
            let d = at + next * (radius - width / 2)
            face(a + z, b + z, c + z, d + z, finish)
            face(c - z, b - z, a - z, d - z, finish)
            face(b + z, b - z, c - z, c + z, finish)
            face(a - z, a + z, d + z, d - z, finish)
            prev = next
        }
    }

    func band(_ at: V, _ radius: Float, _ width: Float, _ finish: Finish, segments: Int = 48) {
        ring(at, radius, width, width * 0.55, finish, turn(.pi / 2, right), segments: segments)
    }

    func star(_ at: V, _ radius: Float, _ height: Float, _ finish: Finish, sides: Int = 6) {
        for i in 0..<sides {
            let a = at + radial(tau * Float(i) / Float(sides)) * radius
            let b = at + radial(tau * Float(i + 1) / Float(sides)) * radius
            let north = at + up * height
            let south = at - up * height
            face(a, b, north, north, finish, Float(i % 3) - 1)
            face(b, a, south, south, finish, Float(i % 3) - 2)
        }
    }

    func light(_ at: V, _ width: Float, warm: Bool = true) {
        lamps.append((point(at), width * scale, warm))
    }

    func ticks(_ radius: Float, count: Int, length: Float, width: Float, finish: Finish = .gilt) {
        for i in 0..<count {
            let angle = tau * Float(i) / Float(count)
            let major = i.isMultiple(of: 5)
            box(
                dial(angle) * radius, V(length * (major ? 1.8 : 1), width, width),
                finish, turn(angle, front))
        }
    }
}
