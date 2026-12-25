import Foundation
import RealityKit
import simd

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
    var toss: Toss?
    var tumble = up
    var settle: ((Command) -> Archive)?
    var docking: Site?  // The mount that would accept the held object now.
    var onRing: ((V) -> Void)?
    var onRebound: ((V, Float) -> Void)?
    private var elapsed: Float = 0
    private var drift: Float = 0
    private var millAngle: Float = 0
    private var transferTime: Float?
    private var transferFrom = Layout.arch
    private var crystal: V?
    private var gust: Float = 0
    private(set) var tide: Tide?
    let outside: Outside

    init(_ initial: Archive, palette: Palette) async throws {
        game = initial
        outside = try await Outside(palette: palette, chapter: initial.chapter)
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
            let key: Part
            switch layer.part {
            case .sky, .warm, .cool, .mist, .shafts: key = layer.part
            case .highMist: key = .mist
            default: key = layer.part.receivesLightmap ? .hall : .artifact
            }
            if materials[key] == nil { materials[key] = palette.material(for: key, in: initial.chapter) }
            let model = ModelEntity(mesh: try layer.mesh.resource(), materials: [materials[key]!])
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
        root.addChild(outside.root)
        architecture.addChild(outside.spill)
        triangles += outside.triangles
        draws += outside.draws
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
            transferFrom = parts[.prism]?.position ?? Layout.arch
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
        if toss != nil && (state.site != .hand || !animated) { endToss() }
        if let p = suspended { suspended = Grip.restingPoint(p, size: state.measure) }
        if let grip, let model = parts[.artifact], state.site == .hand {
            moveGrip(to: model.position, over: grip.target(at: model.position, in: state), state: state)
        } else if grip == nil && toss == nil && (travel || !animated) {
            place(
                .artifact, at: suspended ?? Layout.position(state), scale: state.apparent.factor, animated: travel,
                duration: 0.35)
        }
        let spin = state.inverted ? turn(.pi, front) : turn(0)
        parts[.outer]?.orientation = spin * turn(-0.41)
        parts[.inner]?.orientation = spin * turn(0.74) * turn(0.45, right)
        retarget()
    }

    // Life support frees the crystal in the arch.
    var loose: Bool { game.solved && !game.sealed }

    // Follows a hand that has hold of the crystal. Nil lets it drift back to the arch.
    func haulCrystal(_ at: V?, animated: Bool) {
        crystal = at
        if !animated { moveCrystal(to: at ?? Layout.arch, 1) }
    }

    private func moveCrystal(to: V, _ f: Float) {
        guard let prism = parts[.prism] else { return }
        prism.position += (to - prism.position) * f
        // It shrinks as it comes, from a landmark to something you can carry.
        let near = simd_length(Layout.carrier)
        let away = simd_clamp(
            (simd_length(prism.position) - near) / (simd_length(Layout.arch) - near), 0, 1)
        prism.scale = V(repeating: Layout.cargoScale + (1 - Layout.cargoScale) * away)
    }

    // Shows how far something has been hauled, from 0 to 1.
    func strain(_ part: Part, _ amount: Float) {
        guard let model = parts[part] else { return }
        if part == .model {
            model.position.y = 0.045 * amount
        } else {
            model.scale = V(repeating: 1 + (part == .passage ? 0.45 : 0.25) * amount)
        }
    }

    // A ring sets the loose pages and the orrery moving.
    func stir() { gust = 1 }

    // The point the water feels when the archivist carries an object.
    var heldObjectBottom: V? {
        guard game.site == .hand, let model = parts[.artifact] else { return nil }
        return model.position - up * (0.115 * model.scale.y)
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
        outside.update(step, game: game, artifact: parts[.artifact])
        stepToss(step)
        elapsed += step
        let t = elapsed
        let direction: Float = game.inverted ? -1 : 1
        gust *= exp(-1.4 * step)
        drift += step * direction * (1 + 26 * gust)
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
        parts[.papers]?.position.y = 0.14 * sin(t * 0.41) + (game.inverted ? 0.48 : 0) + 0.22 * gust
        parts[.wreckage]?.orientation = turn(-t * 0.004)
        parts[.outer]?.orientation = turn(-0.46 + 0.36 * sin(t * 0.23)) * turn(drift * 0.149, front)
        parts[.inner]?.orientation =
            turn(0.83 + 0.32 * sin(t * 0.29)) * turn(0.51, right) * turn(-drift * 0.224, front)
        if let time = transferTime {
            serialize(time + step)
        } else if !game.sealed {
            parts[.prism]?.orientation = turn(t * 0.16)
            // Once it's loose it bobs harder, asking to be taken.
            let bob = loose ? 0.075 * sin(t * 2.1) : 0.029 * sin(t * 0.97)
            moveCrystal(to: crystal ?? Layout.arch + up * bob, 1 - exp(-(crystal == nil ? 5 : 18) * step))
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
        let span = simd_distance(Layout.carrier, transferFrom)
        let start = min(1, span / 2) * (1 - Layout.cargoScale) + Layout.cargoScale
        let phase = min(1, time / 1.84)
        let eased = phase * phase * (3 - 2 * phase)
        let offset = (Layout.carrier - transferFrom) * eased + up * (min(0.48, span * 0.2) * sin(phase * .pi))
        parts[.stream]?.orientation = turn(phase * tau)
        for part in [Part.stream, .prism] {
            parts[part]?.position = transferFrom + offset
            parts[part]?.scale = V(repeating: start + (Layout.cargoScale - start) * eased)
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

    private var listening = true  // Whether hands can reach anything in the room.

    func enableTargets(_ value: Bool) {
        listening = value
        retarget()
    }

    private func retarget() {
        #if os(visionOS)
            for (part, model) in parts where model.components.has(InputTargetComponent.self) {
                let on = listening && (part != .prism || loose)
                if model.components[InputTargetComponent.self]?.isEnabled != on {
                    model.components[InputTargetComponent.self]?.isEnabled = on
                }
            }
        #endif
    }

    #if os(visionOS)
        private func configureTargets() {
            func target(_ part: Part, _ size: V, at center: V = .zero) {
                guard let model = parts[part] else { return }
                model.takesHands(.generateBox(size: size).offsetBy(translation: center))
            }
            target(.artifact, V(0.296, 0.342, 0.285))
            target(.journal, V(0.291, 0.224, 0.104))
            target(.carrier, V(0.233, 0.337, 0.19))
            target(.prism, V(0.75, 1, 0.6))
            target(.passage, V(1.69, 1.88, 0.12))
            target(.model, V(0.178, 0.18, 0.093), at: Layout.table + V(0, 0.095, 0.315))
        }
    #endif
}

#if os(visionOS)
    extension Entity {
        // Lets eyes rest on this and hands take hold of it.
        func takesHands(_ shape: ShapeResource, hover: Bool = true) {
            components.set(CollisionComponent(shapes: [shape], mode: .trigger, filter: .init(group: [], mask: [])))
            components.set(InputTargetComponent())
            if hover { components.set(HoverEffectComponent()) }
        }
    }
#endif
