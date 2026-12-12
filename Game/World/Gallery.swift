import Foundation
import RealityKit
import simd

#if os(macOS)
    import AppKit
    private typealias Pigment = NSColor
#else
    import UIKit
    private typealias Pigment = UIColor
#endif

@MainActor
struct Palette {
    let directory: URL
    let corridor: TextureResource
    let corona: TextureResource
    let shaft: TextureResource
    let sky: TextureResource
    let surfaces: TextureResource
    let halo: TextureResource
    let water: TextureResource
    let clouds: TextureResource

    init(in directory: URL) async throws {
        func texture(_ name: String) async throws -> TextureResource {
            try await TextureResource(contentsOf: directory.appendingPathComponent(name + ".png"))
        }
        self.directory = directory
        sky = try await texture("Pelagos")
        surfaces = try await texture("Finishes")
        halo = try await texture("Halo")
        water = try await texture("Undertow")
        clouds = try await texture("Cloudbank")
        shaft = try await texture("Daybreak")
        corridor = try await texture("Aether")
        corona = try await texture("Corona")
    }

    func tinted(_ texture: TextureResource, color: V, opacity: Float? = nil) -> UnlitMaterial {
        var material = UnlitMaterial(applyPostProcessToneMap: false)
        let pigment = Pigment(red: CGFloat(color.x), green: CGFloat(color.y), blue: CGFloat(color.z), alpha: 1)
        material.color = .init(tint: pigment, texture: .init(texture))
        material.faceCulling = .none
        if let opacity {
            material.blending = .transparent(opacity: .init(floatLiteral: opacity))
            material.writesDepth = false
        }
        return material
    }

    func material(for part: Part, in chapter: Chapter) -> UnlitMaterial {
        var material = UnlitMaterial(applyPostProcessToneMap: false)
        material.faceCulling = [.sky, .warm, .cool, .mist].contains(part) ? .none : .back
        switch part {
        case .sky:
            let tints: [V] = [
                [0.82, 0.9, 0.92], [0.52, 0.82, 1], [0.94, 0.69, 0.86], [1, 0.51, 0.37], [0.7, 0.85, 0.95],
                [0.7, 0.85, 0.95],
            ]
            let color = tints[chapter.rawValue]
            material.color = .init(
                tint: Pigment(red: CGFloat(color.x), green: CGFloat(color.y), blue: CGFloat(color.z), alpha: 1),
                texture: .init(sky))
        case .warm, .cool:
            let tint =
                part == .warm
                ? Pigment(red: 1, green: 0.68, blue: 0.19, alpha: 1)
                : Pigment(red: 0.25, green: 1, blue: 0.88, alpha: 1)
            material.color = .init(tint: tint, texture: .init(halo))
            material.blending = .transparent(opacity: 1.0)
            material.writesDepth = false
        case .beyond:
            return tinted(corridor, color: V(0.17, 0.29, 0.53))
        case .shafts:
            return tinted(shaft, color: Illumination(chapter).tint, opacity: 0.31)
        case .mist:
            material.color.texture = .init(clouds)
            material.blending = .transparent(opacity: 0.57)
            material.writesDepth = false
        default: material.color.texture = .init(surfaces)
        }
        return material
    }
}

@MainActor
final class Gallery {
    let root = Entity()
    let architecture = Entity()
    private(set) var parts: [Part: ModelEntity] = [:]
    private(set) var game: Archive
    private(set) var triangles = 0
    private(set) var draws = 0
    private(set) var lightmapped = false
    var grip: Grip?
    var suspended: V?
    private var elapsed: Float = 0
    private var drift: Float = 0
    private var millAngle: Float = 0
    private var transferTime: Float?
    private(set) var tide: Tide?

    init(_ initial: Archive, palette: Palette) async throws {
        game = initial
        let url = palette.directory.appendingPathComponent(Illumination.name(initial.chapter))
        let geometry = Task.detached(priority: .userInitiated) { Blueprint(initial) }
        let texture: TextureResource?
        if initial.chapter == .escaped {
            texture = nil
        } else {
            texture = try? await TextureResource(
                contentsOf: url.appendingPathExtension("png"),
                options: .init(semantic: .color, mipmapsMode: .none))
        }
        let apply = texture != nil
        let (blueprint, mapped) = await Task.detached(priority: .userInitiated) {
            var room = await geometry.value
            guard apply, let data = try? Data(contentsOf: url.appendingPathExtension("uvmap")) else {
                return (room, false)
            }
            let valid = (try? Illumination.applyUVs(data, to: &room.layers)) == true
            return (room, valid)
        }.value
        lightmapped = mapped
        root.addChild(architecture)
        var materials = [Part: UnlitMaterial]()
        if let texture, mapped {
            var surface = UnlitMaterial(applyPostProcessToneMap: false)
            surface.color.texture = .init(texture)
            materials[.hall] = surface
        }
        for layer in blueprint.layers {
            try Task.checkCancellation()
            var shape = MeshDescriptor(name: layer.part.rawValue)
            shape.positions = .init(layer.mesh.positions)
            shape.textureCoordinates = .init(layer.mesh.uv)
            shape.primitives = .triangles(layer.mesh.triangles)
            let key: Part
            switch layer.part {
            case .sky, .warm, .cool, .mist, .shafts, .beyond: key = layer.part
            case .highMist: key = .mist
            default: key = layer.part.receivesLightmap ? .hall : .artifact
            }
            if materials[key] == nil { materials[key] = palette.material(for: key, in: initial.chapter) }
            let model = ModelEntity(mesh: try MeshResource.generate(from: [shape]), materials: [materials[key]!])
            model.position = layer.position
            model.name = layer.part.rawValue
            if let parent = layer.parent {
                parts[parent]?.addChild(model)
            } else {
                parts[layer.part] = model
                (layer.part.travelsWithPlayer ? root : architecture).addChild(model)
            }
            triangles += layer.mesh.triangles.count / 3
            draws += 1
            await Task.yield()
        }
        if initial.chapter.usesWater {
            let basin = try Tide(palette)
            architecture.addChild(basin.root)
            triangles += basin.triangles
            draws += 2
            tide = basin
        }
        #if os(visionOS)
            configureTargets()
        #endif
        parts[.clasp]?.isEnabled = false
        parts[.accept]?.isEnabled = false
        parts[.reject]?.isEnabled = false
        sync(initial, animated: false)
    }

    func sync(_ state: Archive, animated: Bool) {
        let old = game
        game = state
        if state.chapter == .escaped { return }
        if state.chapter == .table {
            parts[.cargo]?.isEnabled = true
            let scales: [Float] = [1, 4, 16]
            let eyes = [V.zero, Layout.table + V(0, 0.328, 0.895), Layout.table + V(0, 0.1, 0.503)]
            let step = state.bodyStep
            let scale = scales[step]
            architecture.scale = V(repeating: scale)
            architecture.position = -eyes[step] * scale
            parts[.journal]?.isEnabled = step == 0
            return
        }
        if state.sealed && !old.sealed && animated {
            transferTime = 0
        } else if !animated {
            transferTime = nil
        }
        parts[.stream]?.isEnabled = transferTime != nil
        parts[.cargo]?.isEnabled = state.completed > (transferTime == nil ? 0 : 1)
        parts[.receipt]?.isEnabled = state.sealed && transferTime == nil
        parts[.passage]?.isEnabled = state.sealed && transferTime == nil
        parts[.prism]?.isEnabled = !state.sealed || transferTime != nil
        parts[.artifact]?.isEnabled = !state.sealed
        parts[.signal]?.isEnabled = state.chapter == .meridian ? state.primed : state.flooded
        tide?.sync(state, previous: old, animated: animated)
        turnWheels()
        let travel =
            animated
            && (state.site != old.site || state.measure != old.measure || state.flooded != old.flooded
                || state.inverted != old.inverted)
        if state.site != .hand { suspended = nil }
        if let p = suspended { suspended = Grip.restingPoint(p, size: state.measure) }
        if let grip, let model = parts[.artifact], state.site == .hand {
            moveGrip(to: model.position, over: grip.target(at: model.position, in: state), state: state)
        } else if grip == nil && (travel || !animated) {
            place(
                .artifact, at: suspended ?? Layout.position(state), scale: state.apparent.factor, animated: travel,
                duration: 0.35)
        }
        let spin = state.inverted ? turn(.pi, front) : turn(0)
        parts[.outer]?.orientation = spin * turn(-0.41)
        parts[.inner]?.orientation = spin * turn(0.74) * turn(0.45, right)
    }

    func place(_ part: Part, at position: V, scale: Float = 1, animated: Bool, duration: Double) {
        guard let entity = parts[part] else { return }
        var pose = entity.transform
        pose.translation = position
        pose.scale = V(repeating: scale)
        if animated && entity.scene != nil {
            entity.move(to: pose, relativeTo: architecture, duration: duration, timingFunction: .easeInOut)
        } else {
            entity.transform = pose
        }
    }

    func animate(_ dt: TimeInterval) {
        let step = min(0.05, Float(dt))
        elapsed += step
        let t = elapsed
        let direction: Float = game.inverted ? -1 : 1
        drift += step * direction
        parts[.mist]?.orientation = turn(0.019 * t)
        parts[.mist]?.position.y = 0.3 * sin(t * 0.19)
        parts[.highMist]?.orientation = turn(-0.008 * t)
        parts[.ferries]?.orientation = turn(t * 0.046)
        parts[.ferries]?.position.y = 0.082 * sin(t * 0.91)
        parts[.embers]?.orientation = turn(-0.011 * t)
        parts[.embers]?.position.y = 0.53 * sin(0.27 * t) + (game.sealed ? 1.8 : 0)
        if game.flooded {
            millAngle += step * direction * 0.43
            turnWheels()
        }
        parts[.papers]?.orientation = turn(drift * 0.018)
        parts[.papers]?.position.y = 0.14 * sin(t * 0.41) + (game.inverted ? 0.48 : 0)
        parts[.wreckage]?.orientation = turn(-t * 0.004)
        parts[.outer]?.orientation = turn(-0.46 + 0.36 * sin(t * 0.23)) * turn(drift * 0.149, front)
        parts[.inner]?.orientation =
            turn(0.83 + 0.32 * sin(t * 0.29)) * turn(0.51, right) * turn(-drift * 0.224, front)
        if let time = transferTime {
            serialize(time + step)
        } else if !game.sealed {
            parts[.prism]?.orientation = turn(t * 0.16)
            parts[.prism]?.position.y = Layout.arch.y + 0.029 * sin(t * 0.97)
        }
        parts[.journal]?.position.y = Layout.journal.y + 0.012 * sin(t * 0.82)
    }

    private func turnWheels() {
        guard game.chapter.usesWater else { return }
        let angle: Float = game.chapter == .cistern ? 0.87 : 1.27
        parts[.wheelLeft]?.orientation = turn(angle) * turn(millAngle, front)
        parts[.wheelRight]?.orientation = turn(-angle) * turn(-millAngle, front)
    }

    private func serialize(_ time: Float) {
        let phase = min(1, time / 1.84)
        let eased = phase * phase * (3 - 2 * phase)
        let offset = (Layout.carrier - Layout.arch) * eased + up * (0.48 * sin(phase * .pi))
        parts[.stream]?.orientation = turn(phase * tau)
        for part in [Part.stream, .prism] {
            parts[part]?.position = Layout.arch + offset
            parts[part]?.scale = V(repeating: 1 + (Layout.cargoScale - 1) * eased)
        }
        if phase >= 0.5 { parts[.passage]?.isEnabled = true }
        if phase >= 1 {
            transferTime = nil
            parts[.stream]?.isEnabled = false
            parts[.prism]?.isEnabled = false
            parts[.cargo]?.isEnabled = true
            parts[.receipt]?.isEnabled = true
        } else {
            transferTime = time
        }
    }

    func enableTargets(_ value: Bool) {
        #if os(visionOS)
            for part in parts.values where part.components.has(InputTargetComponent.self) {
                part.components[InputTargetComponent.self]?.isEnabled = value
                part.components[AccessibilityComponent.self]?.isAccessibilityElement = value
            }
        #endif
    }

    #if os(visionOS)
        private func configureTargets() {
            func target(_ part: Part, _ size: V, at center: V = .zero) {
                guard let model = parts[part] else { return }
                let shape = ShapeResource.generateBox(size: size).offsetBy(translation: center)
                model.components.set(
                    CollisionComponent(shapes: [shape], mode: .trigger, filter: .init(group: [], mask: [])))
                model.components.set(InputTargetComponent())
                model.components.set(HoverEffectComponent())
            }
            func describe(_ part: Part, label: LocalizedStringResource) {
                var access = AccessibilityComponent()
                access.isAccessibilityElement = true
                access.label = label
                parts[part]?.components.set(access)
            }
            describe(.artifact, label: "Carry \(game.chapter.artifact)")
            describe(.receiver, label: "Place in \(game.chapter.receiver)")
            target(.artifact, V(0.296, 0.342, 0.285))
            target(.journal, V(0.291, 0.224, 0.104))
            target(.carrier, V(0.233, 0.337, 0.19))
            for (part, site) in [(Part.cradle, Site.cradle), (.middle, .middle), (.receiver, .receiver)] {
                target(part, V(0.435, 0.32, 0.4), at: Layout.socket(site) + up * 0.019)
            }
            target(.passage, V(1.69, 1.88, 0.12))
            target(.model, V(0.178, 0.18, 0.093), at: Layout.table + V(0, 0.095, 0.315))
        }
    #endif
}
