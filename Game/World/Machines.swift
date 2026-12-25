import Foundation
import RealityKit
import simd

// The machines within arm's reach: the intake valve, the gravity glass, the reading glass
// and the brass seal that pauses the passage.
enum Tool: String, CaseIterable {
    case valve, glass, seal, lens

    var place: V {
        switch self {
        case .valve: V(-0.35, -0.38, -0.68)
        case .glass: V(0.35, -0.36, -0.68)
        case .seal: V(0, -0.5, -0.62)
        case .lens: V(-0.92, -0.3, -1.12)
        }
    }

    var reach: Float {
        switch self {
        case .valve, .glass: 0.125
        case .seal: 0.05
        case .lens: 0.12
        }
    }
}

extension Workshop {
    func intakeWheel() {
        ring(.zero, 0.092, 0.013, 0.016, .brass)
        ring(front * 0.002, 0.074, 0.003, 0.006, .gilt)
        for i in 0..<5 { rod(.zero, dial(tau * Float(i) / 5) * 0.09, 0.009, .bronze) }
        // Twelve teeth, one for each click.
        for i in 0..<12 {
            let a = tau * Float(i) / 12
            box(dial(a) * 0.102, V(0.01, 0.008, 0.01), .gilt, turn(a, front))
        }
        local(V(0, 0.092, 0.024), turn(.pi / 2, right)) { drum(.zero, 0.011, 0.04, .flame, sides: 16) }
    }

    func intakePlate() {
        local(V(0, 0, -0.022), turn(.pi / 2, right)) { drum(.zero, 0.045, 0.018, .jade) }
        ring(V(0, 0, -0.012), 0.045, 0.006, 0.008, .brass)
        rod(V(0, -0.03, -0.03), V(0, -0.17, -0.05), 0.022, .bronze)
    }

    func hourglass() {
        for s: Float in [-1, 1] {
            drum(up * (s * 0.092), 0.052, 0.012, .brass, sides: 24)
            band(up * (s * 0.084), 0.046, 0.004, .mint, segments: 24)
        }
        for i in 0..<3 {
            let p = radial(tau * Float(i) / 3) * 0.046
            rod(p - up * 0.09, p + up * 0.09, 0.006, .gilt)
        }
        // The heavy end is dark and the light end glows, so it reads at a glance.
        drum(up * 0.044, 0.005, 0.076, .amber, sides: 20, top: 0.036)
        drum(up * -0.044, 0.036, 0.076, .indigo, sides: 20, top: 0.005)
    }

    func pauseSeal() {
        local(.zero, turn(.pi / 2, right)) { drum(.zero, 0.026, 0.008, .brass, sides: 24) }
        for x: Float in [-0.007, 0.007] { box(V(x, 0, 0.006), V(0.005, 0.022, 0.004), .ink) }
    }

    func readingGlass() {
        let r = Lens.radius
        ring(.zero, r + 0.004, 0.011, 0.016, .brass)
        ring(front * 0.007, r + 0.001, 0.003, 0.005, .gilt)
        for i in 0..<24 {
            let a = tau * Float(i) / 24
            box(dial(a) * (r + 0.011), V(0.005, 0.004, 0.009), .gilt, turn(a, front))
        }
        rod(up * (-r - 0.006), up * (-r - 0.034), 0.009, .gilt)
        rod(up * (-r - 0.03), up * (-r - 0.125), 0.017, .leather)
        star(up * (-r - 0.132), 0.011, 0.012, .brass)
    }
}

@MainActor
final class Machines {
    private static let bright = V(0.5, 1, 0.863)
    private static let current = V(1, 0.94, 0.784)
    private static let idle = V(0.851, 0.604, 0.271)
    private static let spent = V(0.29, 0.227, 0.133)

    let root = Entity()
    let tools: [Tool: Entity]
    let phrase = Entity()
    var borrowed = false  // Whether the reading glass is in the player's hand.
    var lean: Float = 0  // How far a hand has turned the glass from rest.
    private let palette: Palette
    private let wheel: ModelEntity
    private let hourglass: ModelEntity
    private let models: [Tool: [ModelEntity]]
    private var pins = [ModelEntity]()
    private var rings = [ModelEntity]()
    private let bead: ModelEntity
    private var width: Float = 0
    private var shown: Chapter?
    private var glow = [Tool: Float]()
    private var painted = [ObjectIdentifier: V]()
    private var glassAngle: Float = 0
    private var kick: Float = 0
    private var time: Float = 0

    init(_ palette: Palette) throws {
        self.palette = palette
        func model(_ build: (Workshop) -> Void) throws -> ModelEntity {
            let w = Workshop()
            build(w)
            return ModelEntity(mesh: try w.mesh.resource(), materials: [palette.sunlit(1, warmth: 0)])
        }
        wheel = try model { $0.intakeWheel() }
        hourglass = try model { $0.hourglass() }
        let plate = try model { $0.intakePlate() }
        let seal = try model { $0.pauseSeal() }
        let loupe = try model { $0.readingGlass() }
        loupe.orientation = turn(-0.5, front)
        models = [.valve: [plate, wheel], .glass: [hourglass], .seal: [seal], .lens: [loupe]]
        var groups = [Tool: Entity]()
        for tool in Tool.allCases {
            let group = Entity()
            group.name = tool.rawValue
            group.position = tool.place
            group.orientation = facing(from: tool.place, to: .zero)
            for model in models[tool]! { group.addChild(model) }
            root.addChild(group)
            groups[tool] = group
        }
        tools = groups
        let dot = MeshResource.generateSphere(radius: 0.0075)
        for i in 0..<Valve.need {
            let pin = ModelEntity(mesh: dot, materials: [palette.plain(Self.spent)])
            pin.position = V((Float(i) - 1) * 0.028, 0.128, 0)
            pins.append(pin)
            groups[.valve]?.addChild(pin)
        }
        bead = ModelEntity(mesh: dot, materials: [palette.plain(V(1, 0.96, 0.867))])
        let at = Layout.socket(.receiver) + V(0, 0.45, 0.2)
        phrase.position = at
        phrase.orientation = facing(from: at, to: .zero)
        root.addChild(phrase)
    }

    // Rings sized like the object at each scale, read from left to right.
    private func compose(_ chapter: Chapter) {
        guard shown != chapter else { return }
        shown = chapter
        for child in Array(phrase.children) { child.removeFromParent() }
        rings = []
        let notes = chapter.phrase
        guard !notes.isEmpty else { return }
        let radii = notes.map { [Float(0.024), 0.046, 0.074][$0.rawValue] }
        let gap: Float = 0.024
        width = radii.reduce(0) { $0 + $1 * 2 } + gap * Float(notes.count - 1)
        var x = -width / 2
        for r in radii {
            let w = Workshop()
            w.ring(.zero, r, 0.013, 0.008, .gilt, segments: 48)
            guard let mesh = try? w.mesh.resource() else { continue }
            let ring = ModelEntity(mesh: mesh, materials: [palette.plain(Self.idle)])
            ring.position.x = x + r
            phrase.addChild(ring)
            rings.append(ring)
            x += r * 2 + gap
        }
        // A dark slate, so the rings read against the lamps and the city.
        var shade = palette.plain(V(0.024, 0.082, 0.094))
        shade.blending = .transparent(opacity: 0.82)
        shade.writesDepth = false
        let slate = ModelEntity(
            mesh: .generatePlane(width: width + 0.09, height: 0.25, cornerRadius: 0.03), materials: [shade])
        slate.position = V(0, -0.015, -0.012)
        phrase.addChild(slate)
        phrase.addChild(bead)
    }

    func present(_ game: Archive, playing: Bool) {
        let working = playing && game.chapter.isRoom && !game.sealed
        tools[.valve]?.isEnabled = working && game.chapter.usesWater
        tools[.glass]?.isEnabled = working && game.chapter.usesGravity
        tools[.seal]?.isEnabled = playing
        tools[.lens]?.isEnabled = playing && !borrowed
        compose(game.chapter)
        phrase.isEnabled = working && !game.tuned
    }

    func jolt(_ strength: Float) { kick = strength }

    func update(_ dt: Float, game: Archive, valve: Valve, held: Set<Tool>, still: Bool) {
        time += dt
        kick *= exp(-14 * dt)
        wheel.orientation = turn(valve.angle + (still ? 0 : kick), front)
        // Always settle by the short way round.
        let turned = (game.inverted ? Float.pi : 0) + lean
        let near = glassAngle + tau * ((turned - glassAngle) / tau).rounded()
        glassAngle = still ? turned : approach(near, turned, 14, dt)
        hourglass.orientation = turn(glassAngle, front)
        for tool in Tool.allCases {
            let old = glow[tool] ?? 0
            let new = approach(old, held.contains(tool) ? 1 : 0, 12, dt)
            glow[tool] = new
            guard abs(new - old) > 0.002 else { continue }
            for model in models[tool]! { model.model?.materials = [palette.sunlit(1 + 0.7 * new, warmth: 0)] }
        }
        for (i, pin) in pins.enumerated() {
            paint(pin, game.flooded || i < valve.pins ? Self.bright : Self.spent)
        }
        beat(game)
    }

    private func paint(_ model: ModelEntity, _ color: V) {
        let key = ObjectIdentifier(model)
        guard painted[key] != color else { return }
        painted[key] = color
        model.model?.materials = [palette.plain(color)]
    }

    // A bead runs along the phrase the way it must be played, so reversed gravity reverses it.
    private func beat(_ game: Archive) {
        guard phrase.isEnabled, !rings.isEmpty else { return }
        let step = time / 0.55
        let bars = Float(rings.count + 2)
        let at = Int(step) % (rings.count + 2)
        for (i, ring) in (game.inverted ? rings.reversed() : rings).enumerated() {
            paint(ring, i < game.rung.count ? Self.bright : i == at ? Self.current : Self.idle)
        }
        let f = min(1, step.truncatingRemainder(dividingBy: bars) / Float(rings.count))
        bead.position = V((f - 0.5) * width * (game.inverted ? -1 : 1), -0.105, 0)
        bead.isEnabled = f < 1
    }

    // The tool a hand has closed on directly.
    func near(_ point: V) -> Tool? {
        Tool.allCases.first { tools[$0]!.isEnabled && simd_distance($0.place, point) < $0.reach + 0.03 }
    }

    // A point over the tool, as seen on its face.
    func face(_ tool: Tool, _ point: V) -> UV {
        let p = tools[tool]!.orientation.inverse.act(point - tool.place)
        return UV(p.x, p.y)
    }

    // The wrist's angle as seen on the tool's face.
    func roll(_ tool: Tool, _ wrist: Rotation) -> Float? {
        let x = tools[tool]!.orientation.inverse.act(wrist.act(right))
        return simd_length(UV(x.x, x.y)) < 0.3 ? nil : atan2(x.y, x.x)
    }
}
