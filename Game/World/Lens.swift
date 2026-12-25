import Foundation
import RealityKit
import simd

// The reading glass. Hold it up and look through it: the far side of the window comes close.
//
// The disc is a portal onto a second copy of the scenery, stretched around the aim. Each eye
// looks through it separately, so what's in the glass keeps its depth.
@MainActor
final class Lens {
    nonisolated static let radius: Float = 0.085
    static let power: Float = 3.2

    // What the glass can bring close. Things within arm's reach would only get in the way.
    private static let near: Set<Part> = [
        .journal, .carrier, .cargo, .artifact, .clasp, .accept, .reject, .desk, .cradle, .middle, .receiver,
        .receipt, .signal, .stream, .model,
    ]

    let root = Entity()
    private(set) var eye = V.zero
    private(set) var direction = -front  // Where the glass is pointed, eased.
    private(set) var raised = false
    private let world = Entity()
    private let barrel = Entity()
    private let scenery = Entity()
    private weak var room: Gallery?
    private var pairs = [(real: Entity, image: Entity)]()

    init(_ palette: Palette) async throws {
        world.components.set(WorldComponent())
        barrel.addChild(scenery)
        world.addChild(barrel)
        root.addChild(world)
        let disc = MeshResource.generatePlane(
            width: Self.radius * 2, height: Self.radius * 2, cornerRadius: Self.radius)
        let view = ModelEntity(mesh: disc, materials: [PortalMaterial()])
        var portal = PortalComponent(target: world)
        portal.clippingMode = .disabled
        view.components.set(portal)
        let shade = ModelEntity(
            mesh: disc, materials: [palette.tinted(try await Painting.rim.texture(), color: .one, opacity: 1)])
        shade.position.z = 0.001
        let w = Workshop()
        w.readingGlass()
        let frame = ModelEntity(mesh: try w.mesh.resource(), materials: [palette.sunlit(1, warmth: 0)])
        glass = Entity()
        for part in [view, shade, frame] { glass.addChild(part) }
        root.addChild(glass)
        lower()
    }

    let glass: Entity

    func lower() {
        raised = false
        glass.isEnabled = false
        world.isEnabled = false
    }

    // Lets go of a room before the next one opens.
    func forget() {
        lower()
        room = nil
        pairs = []
        for child in Array(scenery.children) { child.removeFromParent() }
    }

    // Copies what a room shows from afar. The copies share its meshes and materials.
    func study(_ gallery: Gallery) {
        guard room !== gallery else { return }
        forget()
        room = gallery
        let skipped = Set(Self.near.compactMap { gallery.parts[$0] }.map(ObjectIdentifier.init))
        func copy(_ real: Entity, into parent: Entity) {
            guard !skipped.contains(ObjectIdentifier(real)) else { return }
            let image = real.clone(recursive: false)
            parent.addChild(image)
            #if os(visionOS)
                image.components.remove(InputTargetComponent.self)
                image.components.remove(CollisionComponent.self)
                image.components.remove(AccessibilityComponent.self)
                image.components.remove(HoverEffectComponent.self)
            #endif
            pairs.append((real, image))
            for child in real.children { copy(child, into: image) }
        }
        copy(gallery.root, into: scenery)
    }

    // Places the glass between the eye and whatever it's held up to. All in the player's space.
    func raise(to at: V, eye: V, _ dt: Float) {
        glass.isEnabled = true
        world.isEnabled = true
        glass.position = at
        glass.orientation = facing(from: at, to: eye)
        let aim = simd_normalize(at - eye)
        // Magnified hands shake. Ease toward the aim, but keep up with a real turn.
        let angle = acos(simd_clamp(simd_dot(aim, direction), -1, 1))
        let settle = raised ? 1 - exp(-(9 + 60 * angle) * dt) : 1
        direction = simd_normalize(direction + (aim - direction) * settle)
        self.eye = eye
        raised = true
        // Stretching across the line of sight, and not along it, magnifies without moving anything closer.
        let pose = facing(from: direction, to: .zero)
        barrel.position = eye
        barrel.orientation = pose
        barrel.scale = V(Self.power, Self.power, 1)
        scenery.orientation = pose.inverse
        scenery.position = pose.inverse.act(-eye)
        for (real, image) in pairs {
            image.transform = real.transform
            if image.isEnabled != real.isEnabled { image.isEnabled = real.isEnabled }
            if let fade = real.components[OpacityComponent.self] { image.components.set(fade) }
        }
    }
}
