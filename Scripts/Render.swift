import CoreImage
import Foundation
import Metal
// Mac-only visual check. Compile with the same Engine and World sources as the game.
import RealityKit
import simd

@main
struct Render {
    @MainActor
    static func main() async throws {
        let device = MTLCreateSystemDefaultDevice()!
        let descriptor = MTLTextureDescriptor.texture2DDescriptor(
            pixelFormat: .bgra8Unorm_srgb, width: 1600, height: 1000, mipmapped: false)
        descriptor.usage = [.renderTarget, .shaderRead]
        descriptor.storageMode = .shared
        let texture = device.makeTexture(descriptor: descriptor)!
        let renderer = try RealityRenderer()
        let output = try RealityRenderer.CameraOutput(.singleProjection(colorTexture: texture))
        let context = CIContext(mtlDevice: device)
        let palette = try await Palette(in: URL(fileURLWithPath: "Game/Resources"))
        let camera = PerspectiveCamera()
        camera.camera.fieldOfViewInDegrees = 62
        camera.camera.far = 120
        camera.orientation = turn(-0.072, right)
        renderer.entities.append(camera)
        renderer.activeCamera = camera
        renderer.cameraSettings.isToneMappingEnabled = false
        renderer.cameraSettings.antialiasing = .multisample4X
        func snapshot(_ name: String) async throws {
            for _ in 0..<4 {
                try await withCheckedThrowingContinuation { (cc: CheckedContinuation<Void, Error>) in
                    do {
                        try renderer.updateAndRender(
                            deltaTime: 0.016, cameraOutput: output, onComplete: { _ in cc.resume() })
                    } catch { cc.resume(throwing: error) }
                }
            }
            let space = CGColorSpace(name: CGColorSpace.sRGB)!
            let image = CIImage(mtlTexture: texture, options: [.colorSpace: space])!.oriented(.downMirrored)
            let url = URL(fileURLWithPath: "/tmp/last-index-\(name).png")
            try context.writePNGRepresentation(of: image, to: url, format: .RGBA8, colorSpace: space)
        }
        let passage = try PassageScene(palette: palette)
        let stage = Entity()
        renderer.entities.append(stage)
        stage.addChild(passage.root)
        for chapter in Chapter.allCases where chapter != .escaped {
            var game = Archive(chapter: chapter)
            let start = Date()
            let gallery = try await Gallery(game, palette: palette)
            print(
                "\(chapter): \(gallery.triangles) triangles, \(gallery.draws) models, \(Int(-start.timeIntervalSinceNow*1000)) ms"
            )
            precondition(gallery.lightmapped, "Missing or obsolete lighting bake for \(chapter)")
            stage.addChild(gallery.root)
            if chapter.usesWater {
                game = exerciseTide(gallery, state: game)
            }
            for step in (0...(chapter == .table ? 2 : 0)) {
                if step > 0 {
                    game.play(.shrink)
                    gallery.sync(game, animated: false)
                }
                try await snapshot("\(chapter)-\(step)")
            }

            let next = try await Gallery(destination(after: gallery), palette: palette)
            let crossing = Crossing(from: gallery, to: next.game.chapter, using: passage)
            for _ in 0..<90 { crossing.update(1.0 / 30) }
            precondition(!gallery.root.isEnabled && !crossing.time.done && passage.root.isEnabled)
            try await snapshot("\(chapter)-flight")
            crossing.prepare(next)
            stage.addChild(next.root)
            precondition(!next.root.isEnabled)
            for _ in 0..<90 { crossing.update(1.0 / 30) }
            precondition(gallery.root.parent == nil && !passage.root.isEnabled)
            precondition(next.root.isEnabled && next.parts[.cargo]?.isEnabled == true)
            precondition(!next.root.components.has(OpacityComponent.self))
            if chapter == .table {
                try await snapshot("escaped")
            }
            stage.removeChild(next.root)
            print("  Baked surfaces, covered wait and arrival in \(next.game.chapter) passed")
        }
    }

    @MainActor
    private static func destination(after room: Gallery) -> Archive {
        var game = Archive(chapter: room.game.chapter)
        let lift = Command.tap(.cradle)
        let fit = Command.tap(.receiver)
        let center = Command.tap(.middle)
        let small = Command.resize(.small)
        let large = Command.resize(.large)
        let phrase = game.expected.flatMap { [Command.resize($0), .ring] }
        let steps: [Command]
        switch game.chapter {
        case .scriptorium: steps = [lift] + phrase + [small, fit, .serialize]
        case .cistern: steps = [lift, small, center, .water, center, large, fit, .serialize]
        case .meridian:
            steps = [lift] + phrase + [.gravity, large, center, center, small, fit, .gravity, .serialize]
        case .confluence:
            steps = [lift] + phrase + [small, center, .water, center, fit, .gravity, .water, .serialize]
        case .table: steps = [.shrink, .shrink]
        case .escaped: preconditionFailure()
        }
        for step in steps {
            let response = game.play(step)
            precondition(response.cue != .blocked)
        }
        room.sync(game, animated: false)
        let response = game.play(.cross)
        precondition(response.cue == .passage)
        return game
    }

    // Replay room-space pinch samples on the same models used by the visionOS gesture handler.
    @MainActor
    static func exerciseTide(_ gallery: Gallery, state: Archive) -> Archive {
        var game = state
        let model = gallery.parts[.artifact]!
        let tide = gallery.tide!
        var contacts = [WaterVoice]()
        var clock = 0.0
        tide.onImpact = { contacts.append($0.voice) }
        func apply(_ action: Command) -> Archive {
            game.play(action)
            gallery.sync(game, animated: true)
            return game
        }
        func carry(_ offset: V, release: Bool = false) {
            clock += 0.1
            gallery.carry(offset, state: game, released: release, animated: false, now: clock, apply: apply)
        }
        let origin = model.position
        let target = Layout.socket(.middle) + up * 0.156
        carry(.zero)
        precondition(game.site == .hand && gallery.parts[.clasp]!.isEnabled)
        carry(target - origin)
        precondition(gallery.parts[.reject]!.isEnabled)
        _ = apply(.resize(.small))
        precondition(gallery.parts[.accept]!.isEnabled && simd_distance(model.position, target) < 0.002)
        carry(target - origin, release: true)
        precondition(game.site == .middle && !gallery.parts[.clasp]!.isEnabled)
        _ = apply(.water)
        for i in 0..<92 {
            let finger = V(0.83, (76...81).contains(i) ? -0.52 : -0.32, -0.24)
            tide.tick(1.0 / 30, game: game, head: .zero, left: nil, right: finger, object: nil)
        }
        precondition(contacts.contains(.chassis) && contacts.contains(.sweep) && contacts.contains(.droplets))
        let rest = Layout.socket(.hand)
        let start = model.position
        carry(.zero)
        carry(rest - start)
        carry(rest - start, release: true)
        _ = apply(.resize(.large))
        precondition(game.site == .hand && gallery.grip == nil && simd_distance(model.position, rest) < 0.002)
        tide.onImpact = nil
        print("  Pickup, blocked rim, live resize, valid drop, flood, contact and release passed")
        return game
    }
}
