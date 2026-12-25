import Foundation
import RealityKit
import simd

struct Ray {
    var origin: V
    var direction: V

    func at(_ distance: Float) -> V { origin + direction * distance }
}

// The residents as drifting lights, and the ripple a ring sends through the room.
@MainActor
final class Lanterns {
    private static let waiting = V(0.498, 1, 0.863)
    private static let known = V(1, 0.773, 0.42)
    private static let gold = V(1, 0.875, 0.62)

    @MainActor private struct Light {
        let id: Int
        let group = Entity()
        let glow: ModelEntity
        let core: ModelEntity
        var home = V.zero
        var born: Float = 0  // 0 to 1 as it emerges
        var beckoned: Float = 0  // 0 to 1 as it answers a pointing hand
        var near = V.zero
        var warmth: Float = 0
        var flare: Float = 0
        var cues = [Double]()
        var touched = false
        var span: Float = 0  // Radius of the space around it that eyes can rest on.
        var paint = V(repeating: -1)
    }

    private struct Ripple {
        let model: ModelEntity
        let reach: Float
        let open: Bool
        var age: Float = 0
    }

    let root = Entity()
    private let palette: Palette
    private let halo: TextureResource
    private let wave: TextureResource  // Dark at one end, bright at the other.
    private let sphere = MeshResource.generateSphere(radius: 0.016)
    private let quad = MeshResource.generatePlane(width: 1, height: 1)
    private let hoop: MeshResource
    private var lights = [Light]()
    private var ripples = [Ripple]()
    private var time: Double = 0

    init(_ palette: Palette) async throws {
        self.palette = palette
        halo = try await Painting.lantern.texture()
        wave = try await Painting.wave.texture()
        let w = Workshop()
        for i in 0..<96 {
            let a = radial(tau * Float(i) / 96)
            let b = radial(tau * Float(i + 1) / 96)
            // The texture runs from the ring's own +z round to the far side.
            func shore(_ i: Int) -> UV { UV(0.5, 0.98 - 0.96 * min(Float(i), 96 - Float(i)) / 48) }
            w.raw(a * 0.9, a, b, b * 0.9, shore(i), shore(i + 1))
        }
        hoop = try w.mesh.resource()
        root.name = "choir"
    }

    // Brings the lights in line with who is present. Returns anyone who has just emerged.
    func show(_ ids: [Int], in chapter: Chapter) -> [Int] {
        for light in lights where !ids.contains(light.id) { light.group.removeFromParent() }
        lights.removeAll { !ids.contains($0.id) }
        let fresh = ids.filter { id in !lights.contains { $0.id == id } }
        for id in fresh { add(id) }
        for (i, id) in ids.enumerated() {
            guard let k = lights.firstIndex(where: { $0.id == id }) else { continue }
            lights[k].home = Self.home(id, i, of: ids.count, in: chapter)
        }
        return fresh
    }

    func clear() {
        for light in lights { light.group.removeFromParent() }
        for ripple in ripples { ripple.model.removeFromParent() }
        lights = []
        ripples = []
    }

    // In a room each light keeps its own corner. Later they gather around the player.
    private static func home(_ id: Int, _ index: Int, of count: Int, in chapter: Chapter) -> V {
        if chapter.isRoom { return Resident.all[id].home }
        let i = Float(index)
        if chapter == .table {
            let a = -1.15 + 2.3 * (count == 1 ? 0.5 : i / Float(count - 1))
            return V(2.7 * sin(a), 0.72 + 0.16 * sin(i * 2.4), -2.7 * cos(a))
        }
        let a = tau * i / Float(count) + .pi / 2
        let r: Float = index.isMultiple(of: 2) ? 1 : 1.17
        return V(1.42 * r * cos(a), 1.12 * r * sin(a) - 0.08, -2.3)
    }

    private func add(_ id: Int) {
        let blank = palette.glowing(halo, color: .zero)
        let light = Light(
            id: id, glow: ModelEntity(mesh: quad, materials: [blank]),
            core: ModelEntity(mesh: sphere, materials: [palette.plain(Self.waiting)]))
        light.group.name = "resident-\(id)"
        light.group.addChild(light.glow)
        light.group.addChild(light.core)
        light.group.scale = V(repeating: 0.001)
        root.addChild(light.group)
        lights.append(light)
    }

    func entity(_ id: Int) -> Entity? { lights.first { $0.id == id }?.group }
    func position(_ id: Int) -> V? { entity(id)?.position }

    // The light nearest the line, with more room to miss at a distance.
    func pick(_ ray: Ray) -> Int? {
        var best: (id: Int, miss: Float)?
        for light in lights {
            let to = light.group.position - ray.origin
            let along = simd_dot(to, ray.direction)
            guard along > 0 else { continue }
            let miss = simd_length(to - ray.direction * along) / max(0.09, 0.09 * along)
            if miss < min(1, best?.miss ?? 1) { best = (light.id, miss) }
        }
        return best?.id
    }

    func flare(_ id: Int) {
        if let i = lights.firstIndex(where: { $0.id == id }) { lights[i].flare = 1 }
    }

    func sing(_ beats: [Beat]) {
        for i in lights.indices {
            lights[i].cues = beats.filter { $0.id == lights[i].id }.map { time + $0.delay }.sorted()
        }
    }

    // A wide ripple would sweep right through the player's face, so it opens toward `eye`.
    func ripple(at p: V, reach: Float, clearing eye: V? = nil) {
        let model = ModelEntity(mesh: hoop, materials: [palette.glowing(nil, color: .zero)])
        model.position = p
        if let eye { model.orientation = turn(atan2(eye.x - p.x, eye.z - p.z)) }
        model.scale = V(repeating: 0.001)
        root.addChild(model)
        ripples.append(Ripple(model: model, reach: reach, open: eye != nil))
        if ripples.count > 4 { ripples.removeFirst().model.removeFromParent() }
    }

    // `beckons` maps a light to the ray pointing at it. `hands` are fingertips.
    // Returns the lights a hand has just touched.
    func update(
        _ dt: Float, still: Bool, eye: V, met: (Int) -> Bool, beckons: [Int: Ray], hands: [V]
    ) -> [Int] {
        time += Double(dt)
        var touched = [Int]()
        for i in lights.indices {
            move(&lights[i], dt, still, beckons[lights[i].id])
            shade(&lights[i], dt, still, met(lights[i].id), eye)
            let p = lights[i].group.position
            let near = hands.contains { simd_distance($0, p) < (lights[i].touched ? 0.14 : 0.085) }
            if near && !lights[i].touched { touched.append(lights[i].id) }
            lights[i].touched = near
        }
        for i in ripples.indices {
            ripples[i].age += dt
            let f = min(1, ripples[i].age / 1.5)
            let model = ripples[i].model
            model.scale = V(repeating: 0.08 + ripples[i].reach * (1 - (1 - f) * (1 - f)))
            // Additive light needs more behind it than a flat blend to read as strongly.
            let alpha = pow(0.5 * (1 - f) * (1 - f), 0.6)
            model.model?.materials = [palette.glowing(ripples[i].open ? wave : nil, color: Self.gold * alpha)]
            if f >= 1 { model.removeFromParent() }
        }
        ripples.removeAll { $0.age >= 1.5 }
        return touched
    }

    private func move(_ light: inout Light, _ dt: Float, _ still: Bool, _ ray: Ray?) {
        let t = Float(time) + Float(light.id) * 1.7
        let wander: Float = still ? 0 : 1
        let rest = light.home + V(0.07 * sin(t * 0.61), 0.05 * sin(t * 0.93), 0.06 * cos(t * 0.47)) * wander
        // Pointing at a light calls it down the ray, within reach of a hand.
        let call = still ? nil : ray
        if let call { light.near = call.at(max(0.65, simd_distance(light.home, call.origin) * 0.5)) }
        light.beckoned = approach(light.beckoned, call == nil ? 0 : 1, call == nil ? 2.4 : 1.6, dt)
        light.born = still ? 1 : min(1, light.born + dt / 1.1)
        var p = rest + (light.near - rest) * light.beckoned
        p.y -= 0.25 * (1 - light.born) * (1 - light.born)
        light.group.position = p
    }

    private func shade(_ light: inout Light, _ dt: Float, _ still: Bool, _ met: Bool, _ eye: V) {
        while let cue = light.cues.first, cue <= time {
            light.cues.removeFirst()
            light.flare = 1
        }
        light.flare = max(0, light.flare - dt * 1.7)
        light.warmth = approach(light.warmth, met ? 1 : 0, 4, dt)
        let breath = still ? 0 : 0.12 * sin(Float(time) * 2.1 + Float(light.id))
        let size = 1 + breath + 0.9 * light.flare + 0.35 * light.beckoned
        light.group.scale = V(repeating: max(0.001, light.born))
        light.group.orientation = facing(from: light.group.position, to: eye)
        light.glow.scale = V(repeating: 0.3 * size)
        light.core.scale = V(repeating: 0.85 + 0.6 * light.flare)
        let color = Self.waiting + (Self.known - Self.waiting) * light.warmth
        let paint = color * (min(1, 0.8 + 0.2 * light.flare + breath) * 32).rounded() / 32
        if simd_distance(paint, light.paint) > 0.01 {
            light.paint = paint
            light.glow.model?.materials = [palette.glowing(halo, color: paint)]
            light.core.model?.materials = [palette.plain(color + (V.one - color) * 0.6)]
        }
        #if os(visionOS)
            // Generous at a distance, so a far light is as easy to look at as a near one.
            let span = max(0.075, simd_distance(light.group.position, eye) * 0.08)
            guard abs(span - light.span) > 0.15 * span else { return }
            light.span = span
            light.group.takesHands(.generateSphere(radius: span))
        #endif
    }
}
