import Metal
import RealityKit
import simd

private struct WaterVertex {
    var position: V
    var uv: UV
}

@MainActor
private func buffer(vertices: Int, indices: [UInt32]) throws -> LowLevelMesh {
    let descriptor = LowLevelMesh.Descriptor(
        vertexCapacity: vertices,
        vertexAttributes: [
            .init(semantic: .position, format: .float3, offset: 0),
            .init(semantic: .uv0, format: .float2, offset: MemoryLayout<WaterVertex>.offset(of: \.uv)!),
        ],
        vertexLayouts: [.init(bufferIndex: 0, bufferStride: MemoryLayout<WaterVertex>.stride)],
        indexCapacity: indices.count)
    let mesh = try LowLevelMesh(descriptor: descriptor)
    mesh.withUnsafeMutableIndices { buffer in
        indices.withUnsafeBytes { buffer.copyMemory(from: $0) }
    }
    mesh.parts.replaceAll([
        .init(indexCount: indices.count, bounds: .init(min: [-6, -0.64, -6], max: [6, 0.64, 6]))
    ])
    return mesh
}

// Keep the topology fixed. Sample densely within arm's reach and more coarsely at the walls.
@MainActor
private final class WaveSheet {
    private struct Sample {
        let point: UV
        let desk: Float
        let phases: V
    }

    private var samples = [Sample]()
    let mesh: LowLevelMesh

    init() throws {
        let count = 76
        var triangles: [UInt32] = []
        func axis(_ i: Int) -> Float {
            let a = Float(i) * 2 / Float(count) - 1
            return a * (2.44 + 3.44 * abs(a))
        }
        for j in 0...count {
            for i in 0...count {
                let xy = UV(axis(i), axis(j))
                let p = xy * min(1, 5.85 / max(0.01, simd_length(xy)))
                let phases = V(3.8 * p.x + 1.9 * p.y, 6.4 * p.y - 3.7 * p.x, 10.2 * p.x + 7.2 * p.y)
                samples.append(Sample(point: p, desk: Waterline.desk(p), phases: phases))
                if i < count && j < count && simd_length_squared(xy) < 39 {
                    let a = UInt32(j * (count + 1) + i)
                    let b = a + UInt32(count + 1)
                    triangles += [a, b, a + 1, b, b + 1, a + 1]
                }
            }
        }
        mesh = try buffer(vertices: samples.count, indices: triangles)
    }

    func update(_ t: Float, waves: [Wave], inverted: Bool) {
        let drift = UV(t * 0.024, -t * 0.04)
        let clock = V(1.62, -2.27, 3.45) * t
        mesh.withUnsafeMutableBytes(bufferIndex: 0) { raw in
            let vertices = raw.bindMemory(to: WaterVertex.self)
            for (i, sample) in samples.enumerated() {
                let p = sample.point
                let cycle = sample.phases + clock
                let a = sin(cycle.x)
                let b = sin(cycle.y + a * 0.58)
                let c = sin(cycle.z + b)
                var swell = 0.022 * a + 0.014 * b + 0.008 * c
                for wave in waves { swell += wave.height(at: p) }
                let h = inverted ? -swell : sample.desk + swell
                let distortion = UV(0.018 * b + 0.011 * c, 0.54 * swell + 0.008 * c)
                vertices[i] = WaterVertex(position: V(p.x, h, p.y), uv: p * 0.48 + drift + distortion)
            }
        }
    }
}

// One batch for every broken crest, pearl of spray and current streak.
@MainActor
private final class Whitecaps {
    let mesh: LowLevelMesh
    private let capacity = 820
    private var currents = [(p: UV, rate: Float, heading: Float, width: Float)]()

    init() throws {
        var indices = [UInt32]()
        for i in 0..<capacity {
            let a = UInt32(i * 4)
            indices += [a, a + 1, a + 2, a, a + 2, a + 3]
        }
        mesh = try buffer(vertices: capacity * 4, indices: indices)
        var random = Dice(316)
        for _ in 0..<175 {
            let angle = random.value(0, tau)
            let r = random.value(0.48, 5.3)
            currents.append(
                (UV(sin(angle), cos(angle)) * r, random.value(0.6, 1.5), angle, random.value(0.02, 0.17)))
        }
    }

    func update(_ t: Float, waves: [Wave], inverted: Bool) {
        let dir: Float = inverted ? -1 : 1
        let frost = UV(0.8125, 0.09375)
        let gold = UV(0.8125, 0.15625)
        let pearl = UV(0.8125, 0.34375)
        mesh.withUnsafeMutableBytes(bufferIndex: 0) { raw in
            let vertices = raw.bindMemory(to: WaterVertex.self)
            var offset = 0
            func streak(_ center: V, _ across: V, _ width: V, _ uv: UV) {
                guard offset + 4 <= vertices.count else { return }
                vertices[offset] = WaterVertex(position: center - across - width, uv: uv)
                vertices[offset + 1] = WaterVertex(position: center - across + width, uv: uv)
                vertices[offset + 2] = WaterVertex(position: center + across + width, uv: uv)
                vertices[offset + 3] = WaterVertex(position: center + across - width, uv: uv)
                offset += 4
            }
            for (i, current) in currents.enumerated() {
                let phase = current.heading * 13 + t * current.rate
                let length = max(0, sin(phase))
                if length < 0.08 { continue }
                let u = UV(cos(current.heading), -sin(current.heading))
                let p = current.p + u * (0.23 * cos(phase))
                let lift = inverted ? 0 : Waterline.desk(p)
                let y = lift + dir * (0.024 + 0.018 * sin(phase * 2))
                let edge = V(u.x, 0, u.y)
                let normal = V(-u.y, 0, u.x)
                streak(V(p.x, y, p.y), edge * current.width * length, normal * 0.003, i % 7 == 0 ? gold : pearl)
            }
            for wave in waves {
                let base = inverted ? 0 : Waterline.desk(wave.center)
                let center = V(wave.center.x, base, wave.center.y)
                let scale = wave.decay * wave.strength
                for i in 0..<44 {
                    let angle = Float(i) * tau / 44
                    let r = radial(angle)
                    let edge = V(r.z, 0, -r.x)
                    let p = center + r * (wave.radius + 0.012 * sin(angle * 5 + t * 4))
                    let width: Float = (i % 4 == 0 ? 0.003 : 0.009) * scale
                    streak(p + up * (dir * (0.02 + 0.028 * scale)), edge * (0.068 * wave.radius), r * width, frost)
                    if i % 2 == 0 && wave.age < 0.45 {
                        let speed = (1.2 + 1.21 * abs(sin(29 * angle))) * wave.strength
                        let h = wave.age * (speed - 5.1 * wave.age)
                        if h > 0 {
                            let drop = center + r * (wave.age * (0.28 + 0.44 * speed)) + up * (dir * h)
                            streak(drop, right * 0.006 * scale, up * 0.016 * scale, i % 3 == 0 ? gold : frost)
                        }
                    }
                }
            }
            if offset < vertices.count {
                let tail = UnsafeMutableRawBufferPointer(
                    rebasing: raw[(offset * MemoryLayout<WaterVertex>.stride)...])
                tail.initializeMemory(as: UInt8.self, repeating: 0)
            }
        }
    }
}

@MainActor
final class Tide {
    let root = Entity()
    private let sheet: WaveSheet
    private let caps: Whitecaps
    private var waves = [Wave]()
    private var contacts = [WetContact](repeating: WetContact(), count: ContactSource.allCases.count)
    private var level: Float = -1.58
    private var target: Float = -1.58
    private var time: Float = 0
    private var sinceUpdate: Float = 0
    private var nextJet: Float = 0
    private var port = false
    var atRest = false
    var onImpact: ((Impact) -> Void)?
    var active: Bool { root.isEnabled }

    init(_ palette: Palette) throws {
        root.isEnabled = false
        sheet = try WaveSheet()
        caps = try Whitecaps()
        var water = UnlitMaterial(applyPostProcessToneMap: false)
        water.faceCulling = .none
        water.color.texture = palette.sampled(palette.water, .repeat)
        water.blending = .transparent(opacity: 0.69)
        water.writesDepth = false
        var foam = UnlitMaterial(applyPostProcessToneMap: false)
        foam.faceCulling = .none
        foam.color.texture = .init(palette.surfaces)
        for (mesh, material) in [(sheet.mesh, water), (caps.mesh, foam)] {
            root.addChild(ModelEntity(mesh: try MeshResource(from: mesh), materials: [material]))
        }
    }

    var triangles: Int { (sheet.mesh.indexCapacity + caps.mesh.indexCapacity) / 3 }

    func sync(_ state: Archive, previous: Archive, animated: Bool) {
        target = Waterline.level(flooded: state.flooded, inverted: state.inverted)
        if (!animated && (level != target || !root.isEnabled)) || previous.inverted != state.inverted {
            level = target
            waves.removeAll(keepingCapacity: true)
            contacts = Array(repeating: WetContact(), count: contacts.count)
            root.position.y = level
            redraw(state.inverted)
        }
        root.isEnabled = state.flooded || level != target
        if state.flooded && !previous.flooded {
            nextJet = time + 0.32
        }
        if state.flooded && state.site == .receiver && state.site != previous.site {
            let p = Layout.socket(.receiver)
            hit(
                Impact(
                    point: V(p.x, target, p.z), voice: state.chapter == .cistern ? .submergedBell : .wetGlass,
                    energy: 0.8, rate: [1.34, 1, 0.71][state.measure.rawValue]))
        }
    }

    func hit(_ impact: Impact) {
        onImpact?(impact)
        guard !atRest else { return }
        if waves.count >= 7 { waves.removeFirst() }
        waves.append(Wave(center: UV(impact.point.x, impact.point.z), strength: impact.energy))
    }

    // Rings travel over the water too.
    func ripple(at p: V, _ strength: Float) {
        guard !atRest, active else { return }
        if waves.count >= 7 { waves.removeFirst() }
        waves.append(Wave(center: UV(p.x, p.z), strength: strength))
    }

    // The spot on the surface a hand has reached for, looking from `eye` along `direction`.
    func meet(_ eye: V, _ direction: V) -> V? {
        guard active, abs(direction.y) > 0.02 else { return nil }
        let t = (level - eye.y) / direction.y
        let at = eye + direction * t
        let overDesk = level < 0 && simd_length(UV(at.x, at.z + 1.56)) < 1
        guard t > 0, !overDesk, simd_length(UV(at.x, at.z)) < 5.6 else { return nil }
        return at
    }

    private func redraw(_ inverted: Bool) {
        sheet.update(time, waves: waves, inverted: inverted)
        caps.update(time, waves: waves, inverted: inverted)
    }

    func tick(_ dt: Float, game: Archive, head: V, left: V?, right: V?, object: V?) {
        guard active else { return }
        time += dt
        let travel = dt * (game.inverted ? 3.8 : (game.flooded ? 0.54 : 0.83))
        level += min(travel, max(-travel, target - level))
        root.position.y = level
        if !game.flooded && abs(target - level) < 0.001 {
            root.isEnabled = false
            waves.removeAll(keepingCapacity: true)
            contacts = Array(repeating: WetContact(), count: contacts.count)
            return
        }
        if !game.inverted {
            func sample(_ source: ContactSource, _ point: V?) {
                guard let point else {
                    if source == .artifact {
                        contacts[source.rawValue] = WetContact()
                    } else {
                        contacts[source.rawValue].loseTracking(at: time)
                    }
                    return
                }
                let height = level + Waterline.desk(UV(point.x, point.z))
                if let impact = contacts[source.rawValue].sample(
                    point, surface: height, source: source,
                    state: game, time: time, dt: dt)
                {
                    hit(impact)
                }
            }
            sample(.shell, head - up * 0.56)
            sample(.leftHand, left)
            sample(.rightHand, right)
            sample(.artifact, object)
        }
        guard !atRest else { return }
        if game.flooded && time >= nextJet {
            port.toggle()
            let p = V(port ? -2.36 : 2.36, level, -1.94)
            hit(Impact(point: p, voice: .sluice, energy: port ? 0.48 : 0.65, rate: port ? 0.86 : 1.09))
            nextJet = time + (port ? 2.17 : 3.38)
        }
        for i in waves.indices { waves[i].age += dt }
        waves.removeAll { $0.decay <= 0 }
        sinceUpdate += dt
        if sinceUpdate >= 1.0 / 30 {
            sinceUpdate.formTruncatingRemainder(dividingBy: 1.0 / 30)
            redraw(game.inverted)
        }
    }
}
