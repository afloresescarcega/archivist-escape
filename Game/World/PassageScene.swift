import Foundation
import RealityKit
import simd

private let corridorLength: Float = 16
private let depthScale: Float = 2.7

extension Workshop {
    func firmament() {
        for row in 0..<24 {
            let v = Float(row) / 24
            let w = Float(row + 1) / 24
            for j in 0..<64 {
                let a = Float(j) / 64
                let b = Float(j + 1) / 64
                func point(_ u: Float, _ v: Float) -> V {
                    let h = (v - 0.5) * Float.pi
                    return (radial(tau * u) * cos(h) + up * sin(h)) * 80
                }
                raw(point(a, v), point(b, v), point(b, w), point(a, w), UV(a, v), UV(b, w))
            }
        }
    }

    fileprivate func tunnel() {
        for j in 0..<128 {
            let a = Float(j) / 128
            let b = Float(j + 1) / 128
            let p = dial(a * tau)
            let q = dial(b * tau)
            raw(p, q, q - front * corridorLength, p - front * corridorLength, UV(a, 0), UV(b, 1))
        }
    }

    // The rim repeats the index marks, fins and diamonds of the physical arch.
    fileprivate func threshold() {
        ring(.zero, 0.982, 0.041, 0.071, .bronze, segments: 96)
        ring(front * 0.037, 0.987, 0.008, 0.011, .flame, segments: 96)
        ring(.zero, 0.955, 0.016, 0.041, .mint, segments: 96)
        ring(.zero, 0.852, 0.003, 0.015, .gilt, segments: 96)
        local(front * 0.016) { ticks(0.921, count: 120, length: 0.047, width: 0.006) }
        for j in 0..<12 {
            local(.zero, turn(tau * Float(j) / 12, front)) {
                for sign: Float in [1, -1] {
                    let a = V(0, 0.81, 0.017)
                    let b = V(sign * 0.051, 0.915, 0.019)
                    rod(a, b, 0.012, .brass)
                    rod(b, up * 0.981, 0.015, .gilt)
                }
                star(V(0, 0.883, 0.023), 0.019, 0.049, j % 3 == 0 ? .flame : .mint, sides: 4)
            }
        }
    }

    // Perforated rings at different distances give the transit a physical sense of scale.
    fileprivate func hoops(even: Bool) {
        for i in 1...7 where i.isMultiple(of: 2) == even {
            local(-front * Float(i) * 2, turn(Float(i) * 0.29, front)) {
                ring(.zero, 0.958, 0.016, 0.03, .brass, segments: 80)
                ring(.zero, 0.934, 0.005, 0.008, even ? .flame : .mint, segments: 80)
                for j in 0..<8 {
                    let a = tau * Float(j) / 8
                    ring(.zero, 0.784, 0.008, 0.012, .gilt, segments: 10, start: a + 0.068, sweep: 0.651)
                    let p = dial(a)
                    let l = dial(a - 0.066)
                    let r = dial(a + 0.066)
                    face(p * 0.947, r * 0.778, p * 0.72, l * 0.778, .bronze)
                    rod(p * 0.95, l * 0.784, 0.009, .brass)
                    rod(p * 0.95, r * 0.784, 0.009, .brass)
                    local(p * 0.814, turn(a - .pi / 2, front)) {
                        star(front * 0.017, 0.017, 0.067, even ? .amber : .mint, sides: 4)
                    }
                    for k in 1...5 {
                        let spoke = dial(a + Float(k) * tau / 48)
                        rod(spoke * (k == 3 ? 0.86 : 0.894), spoke * 0.935, 0.008, .gilt)
                    }
                }
            }
        }
    }

    fileprivate func strands() {
        for line in 0..<18 {
            let a = tau * Float(line) / 18
            let warm = line % 3 == 0
            let width: Float = warm ? 0.0038 : 0.0016
            func point(_ f: Float) -> V {
                let angle = a + (warm ? -1.36 : 1.67) * f + 0.11 * sin(9 * f + a)
                let radius = 0.811 + 0.09 * sin(12 * f + 5 * a)
                return dial(angle) * radius - front * f * corridorLength
            }
            for i in 0..<64 {
                let p = point(Float(i) / 64)
                let q = point(Float(i + 1) / 64)
                let offset = simd_normalize(simd_cross(front, p)) * width
                face(p - offset, p + offset, q + offset, q - offset, warm ? .flame : .mint)
                if i % 4 == 0 {
                    star(p, 0.009, 0.013, warm ? .flame : .mint, sides: 4)
                }
            }
        }
    }

    fileprivate func relics(_ from: Chapter) {
        var random = Dice(87)
        for i in 0..<(from == .scriptorium ? 97 : 53) {
            let angle = random.value(0, tau)
            let p = dial(angle) * random.value(0.59, 0.93) - front * random.value(0.3, 15.9)
            let pose = turn(angle, front) * turn(random.value(-1.2, 1.2), right) * turn(random.value(-1.2, 1.2))
            local(p, pose, random.value(0.54, 1.24)) {
                if i % 4 == 0 {
                    star(.zero, 0.029, 0.089, .amber, sides: 4)
                    return
                }
                switch from {
                case .cistern:
                    // The same little rings a touch left on the water.
                    ring(.zero, 0.044, 0.002, 0.002, .mint, segments: 18)
                    ring(.zero, 0.038, 0.003, 0.003, .flame, segments: 7, start: 1.2, sweep: 1.64)
                    star(V(0.014, 0.021, 0), 0.006, 0.009, .mint, sides: 4)
                    return
                case .meridian:
                    drum(up * 0.033, 0.018, 0.11, .bronze, sides: 8)
                    drum(-up * 0.029, 0.043, 0.048, .gilt, sides: 8, top: 0.017)
                    band(-up * 0.053, 0.046, 0.004, .flame, segments: 10)
                    star(-up * 0.064, 0.013, 0.027, .gilt, sides: 4)
                    return
                case .confluence:
                    let p = V(0, -0.109, 0)
                    let q = V(0.027, 0.04, -0.015)
                    let r = V(-0.048, 0.122, 0.04)
                    face(p, q, r, r, .slate)
                    rod(p, q, 0.004, .coral)
                    rod(q, r, 0.002, .flame)
                    return
                case .table, .escaped:
                    // The broken transport grid reforms into miniature, lighted towers.
                    box(.zero, V(0.045, 0.121, 0.037), .jade)
                    for k in -2...2 {
                        box(V(0, Float(k) * 0.019, 0.019), V(0.031, 0.005, 0.003), .flame)
                    }
                    star(up * 0.069, 0.014, 0.043, .mint)
                    return
                case .scriptorium: break
                }
                let material: Finish = i % 5 == 0 ? .oxidized : .paper
                // A folded sheet, with writing on one side.
                let a = V(-0.042, -0.056, 0.008)
                let b = V(0, -0.056, -0.008)
                let c = V(0.042, -0.056, 0.003)
                let h = up * 0.112
                face(a, b, b + h, a + h, material)
                face(b, c, c + h, b + h, material)
                for j in 0..<4 {
                    let start = a + up * (0.098 - Float(j) * 0.012)
                    let end = start + (b - a) * 0.85
                    let ink = front * 0.0007
                    face(start + ink, end + ink, end + up * 0.003 + ink, start + up * 0.003 + ink, .bronze)
                }
            }
        }
    }

    fileprivate func meteorField() {
        var dice = Dice(58)
        for i in 0..<840 {
            let theta = dice.value(0, tau)
            let p = dial(theta) * dice.value(0.49, 0.99) - front * dice.value(0.18, 15.94)
            let wing = dial(theta + .pi / 2) * dice.value(0.0006, 0.0023)
            let tail = p + front * dice.value(0.016, 0.17)
            face(p, p + wing + front * 0.012, tail, p - wing + front * 0.012, i % 4 == 0 ? .amber : .mint)
        }
    }

    fileprivate func flares() {
        for i in 0...8 {
            let phase = Float(i) * 0.47
            for j in 0..<8 {
                let theta = phase + tau * Float(j) / 8
                let radius: Float = j % 2 == 0 ? 0.25 : 0.14
                let p = dial(theta) * 0.922 + front * (0.069 - Float(i) * 2)
                raw(
                    p - right * radius - up * radius, p + right * radius - up * radius,
                    p + right * radius + up * radius, p - right * radius + up * radius, .zero, UV(repeating: 1))
            }
        }
    }
}

@MainActor
extension Entity {
    func reveal(_ alpha: Float) {
        if alpha <= 0 {
            if isEnabled { isEnabled = false }
            return
        }
        if !isEnabled { isEnabled = true }
        if alpha >= 1 {
            if components.has(OpacityComponent.self) { components.remove(OpacityComponent.self) }
        } else {
            components.set(OpacityComponent(opacity: alpha))
        }
    }
}

@MainActor
final class PassageScene {
    let root = Entity()
    private let corridor = Entity()
    private let mouth: ModelEntity
    private let rim: ModelEntity
    private let first: ModelEntity
    private let second: ModelEntity
    private let cords: ModelEntity
    private let memories: [ModelEntity]
    private let sparks: ModelEntity
    private let lights: ModelEntity
    private let beacon: ModelEntity
    private let city: ModelEntity
    private let aura: ModelEntity
    private let palette: Palette
    private var entry = Layout.arch
    private var departure = turn(0)
    private var arrival = turn(0)

    init(palette: Palette) throws {
        self.palette = palette
        var bronze = palette.material(for: .outer, in: .scriptorium)
        bronze.faceCulling = .none
        func batch(_ material: UnlitMaterial, _ build: (Workshop) -> Void) throws -> ModelEntity {
            let w = Workshop()
            build(w)
            var shape = MeshDescriptor()
            shape.positions = .init(w.mesh.positions)
            shape.textureCoordinates = .init(w.mesh.uv)
            shape.primitives = .triangles(w.mesh.triangles)
            return ModelEntity(mesh: try MeshResource.generate(from: [shape]), materials: [material])
        }
        let blue = palette.tinted(palette.corridor, color: V(0.13, 0.28, 0.53))
        let glow = palette.tinted(palette.corona, color: V(1, 0.78, 0.42), opacity: 1)
        let sky = try batch(blue) { $0.firmament() }
        mouth = try batch(blue) { $0.tunnel() }
        rim = try batch(bronze) { $0.threshold() }
        first = try batch(bronze) { $0.hoops(even: false) }
        second = try batch(bronze) { $0.hoops(even: true) }
        cords = try batch(bronze) { $0.strands() }
        memories = try Chapter.allCases.filter { $0 != .escaped }.map { chapter in
            try batch(bronze) { $0.relics(chapter) }
        }
        sparks = try batch(bronze) { $0.meteorField() }
        lights = try batch(glow) { $0.flares() }
        city = try batch(bronze) { w in w.local(.zero, Layout.carrierTilt, Layout.cargoScale) { w.vessel(4) } }
        beacon = try batch(glow) {
            $0.raw(V(-1, -1, 0), V(1, -1, 0), V(1, 1, 0), V(-1, 1, 0), .zero, UV(repeating: 1))
        }
        aura = beacon.clone(recursive: false)
        let far = rim.clone(recursive: false)
        far.position.z = -corridorLength
        for entity in [mouth, rim, first, second, cords, sparks, lights, far] + memories {
            corridor.addChild(entity)
        }
        for entity in [sky, corridor, city, aura, beacon] { root.addChild(entity) }
        root.isEnabled = false
    }

    func start(from room: Gallery, to chapter: Chapter) {
        root.isEnabled = true
        entry = room.game.canEscape ? V(0, -0.08, -3.008) : Layout.arch
        departure = room.parts[.outer]?.orientation ?? turn(0)
        arrival = room.parts[.inner]?.orientation ?? turn(0)
        let tint = Illumination(chapter).tint
        for (i, relic) in memories.enumerated() { relic.isEnabled = i == room.game.chapter.rawValue }
        let hues: [V] = [
            V(1, 1, 1), V(0.22, 1, 1), V(0.97, 0.57, 1), V(1, 0.41, 0.24), V(1, 0.94, 0.63), V(0.46, 0.92, 1),
        ]
        mouth.model?.materials = [palette.tinted(palette.corridor, color: hues[chapter.rawValue])]
        beacon.model?.materials = [palette.tinted(palette.corona, color: tint * 0.74 + 0.26, opacity: 1)]
        room.parts[.cargo]?.isEnabled = false
        render(PassageClock(reduced: false), from: room)
    }

    func render(_ time: PassageClock, from room: Gallery) {
        let t = time.seconds
        let align = time.rise(0, 0.52)
        let spin = time.rise(0.18, 1.49)
        if time.outgoing > 0 {
            room.parts[.outer]?.orientation = simd_slerp(departure, turn(0), align) * turn(spin * 2.75, front)
            room.parts[.inner]?.orientation = simd_slerp(arrival, turn(0), align) * turn(-spin * 3.5, front)
        }
        let opening = time.rise(0.17, 0.64)
        let entryTravel = time.rise(0.52, 1.46)
        let width = 0.04 + 0.96 * opening + 1.7 * time.rise(0.62, 1.56)
        corridor.position = entry * (1 - entryTravel) + front * time.distance
        corridor.scale = V(width, width, depthScale)
        corridor.reveal(opening * (1 - time.rise(4.18, 4.7)))
        rim.orientation = turn(-spin * 1.46, front)
        first.orientation = turn(0.28 * t, front)
        second.orientation = turn(-0.25 * t, front)
        cords.orientation = turn(t * 0.18, front)
        sparks.orientation = turn(-t * 0.14, front)
        lights.orientation = turn(t * 0.24, front)
        memories[room.game.chapter.rawValue].orientation = turn(-0.21 * t, front)

        let ignition = time.rise(0, 0.46) - time.rise(0.54, 1.49)
        let dawn = time.rise(2.73, 3.47) - time.rise(3.52, 4.4)
        let flare = ignition + dawn
        beacon.position = t < 2 ? entry + front * 0.42 : V(0, 0, -3.24)
        beacon.scale = V(repeating: 0.13 + 2.15 * ignition + 2.7 * dawn)
        beacon.reveal(flare * 0.81)
        city.position = Layout.carrier * (1 - time.carried) + V(0, -0.07, -2.41) * time.carried
        city.position.y += 0.29 * sin(time.carried * .pi) + 0.062 * sin(t * 3) * time.inFlight
        city.orientation = turn(tau * time.rise(0.27, 4.31))
        city.scale = V(repeating: 1 + 1.67 * time.inFlight)
        aura.position = city.position - front * 0.1
        aura.scale = V(repeating: 0.26 + 0.66 * time.inFlight)
        aura.reveal(0.8 * time.carried)
        city.reveal(1 - time.rise(4.57, 4.72))
        if time.done { root.isEnabled = false }
    }
}

// Ownership stays with the outgoing room until the reveal finishes. An unusually
// slow room load can pause the clock only in the covered part of the flight.
@MainActor
final class Crossing {
    private let source: Gallery
    private let scenery: PassageScene?
    private(set) var destination: Gallery?
    private(set) var time: PassageClock

    init(from room: Gallery, to chapter: Chapter, using scenery: PassageScene?) {
        source = room
        room.enableTargets(false)
        self.scenery = scenery
        time = PassageClock(reduced: scenery == nil)
        scenery?.start(from: room, to: chapter)
    }

    func prepare(_ next: Gallery) {
        next.root.isEnabled = false
        next.enableTargets(false)
        next.parts[.cargo]?.isEnabled = time.reduced
        destination = next
    }

    func update(_ dt: TimeInterval) {
        guard !time.done else { return }
        time.advance(dt, ready: destination != nil)
        source.root.reveal(time.outgoing)
        scenery?.render(time, from: source)
        if let destination {
            if time.incoming > 0 && !time.reduced { destination.animate(dt) }
            destination.root.reveal(time.incoming)
            if !time.reduced && time.seconds >= 4.65 { destination.parts[.cargo]?.isEnabled = true }
        }
        if time.done {
            source.root.removeFromParent()
            destination?.enableTargets(true)
        }
    }
}
