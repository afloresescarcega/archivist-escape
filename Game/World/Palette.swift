import Foundation
import Metal
import RealityKit
import simd

#if os(macOS)
    import AppKit
    typealias Pigment = NSColor
#else
    import UIKit
    typealias Pigment = UIColor
#endif

func pigment(_ color: V) -> Pigment {
    Pigment(red: CGFloat(color.x), green: CGFloat(color.y), blue: CGFloat(color.z), alpha: 1)
}

// Mixes a finish into colored cloud by its height on the model.
private let hazeGraph = """
    #usda 1.0
    def Xform "Root"
    {
        def Material "Haze"
        {
            asset inputs:Surfaces
            color3f inputs:Cloud = (0.2, 0.6, 0.6)
            float inputs:Light = 1
            float inputs:Clear = 1
            float inputs:Low = 0
            float inputs:High = 1
            token outputs:mtlx:surface.connect = </Root/Haze/Surface.outputs:out>

            def Shader "Surface"
            {
                uniform token info:id = "ND_realitykit_unlit_surfaceshader"
                bool inputs:applyPostProcessToneMap = 0
                color3f inputs:color.connect = </Root/Haze/Mix.outputs:out>
                token outputs:out
            }

            def Shader "Mix"
            {
                uniform token info:id = "ND_mix_color3"
                color3f inputs:bg.connect = </Root/Haze.inputs:Cloud>
                color3f inputs:fg.connect = </Root/Haze/Lit.outputs:out>
                float inputs:mix.connect = </Root/Haze/Depth.outputs:out>
                color3f outputs:out
            }

            def Shader "Lit"
            {
                uniform token info:id = "ND_multiply_color3FA"
                color3f inputs:in1.connect = </Root/Haze/Finish.outputs:out>
                float inputs:in2.connect = </Root/Haze.inputs:Light>
                color3f outputs:out
            }

            def Shader "Finish"
            {
                uniform token info:id = "ND_image_color3"
                asset inputs:file.connect = </Root/Haze.inputs:Surfaces>
                color3f outputs:out
            }

            def Shader "Depth"
            {
                uniform token info:id = "ND_multiply_float"
                float inputs:in1.connect = </Root/Haze/Rise.outputs:out>
                float inputs:in2.connect = </Root/Haze.inputs:Clear>
                float outputs:out
            }

            def Shader "Rise"
            {
                uniform token info:id = "ND_smoothstep_float"
                float inputs:in.connect = </Root/Haze/Axes.outputs:outy>
                float inputs:low.connect = </Root/Haze.inputs:Low>
                float inputs:high.connect = </Root/Haze.inputs:High>
                float outputs:out
            }

            def Shader "Axes"
            {
                uniform token info:id = "ND_separate3_vector3"
                float3 inputs:in.connect = </Root/Haze/Place.outputs:out>
                float outputs:outx
                float outputs:outy
                float outputs:outz
            }

            def Shader "Place"
            {
                uniform token info:id = "ND_position_vector3"
                string inputs:space = "object"
                float3 outputs:out
            }
        }
    }
    """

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
    private let haze: ShaderGraphMaterial?
    private let light: UnlitMaterial.Program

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
        // Without the shader, distant things stand clear of the cloud. The rooms still play.
        haze = try? await ShaderGraphMaterial(named: "/Root/Haze", from: Data(hazeGraph.utf8))
        var additive = UnlitMaterial.Program.Descriptor()
        additive.blendMode = .add
        additive.applyPostProcessToneMap = false
        light = await UnlitMaterial.Program(descriptor: additive)
    }

    // Finishes seen through a depth of lit cloud, thicker toward the bottom.
    func hazed(_ color: V, amount: Float, low: Float, high: Float, light: Float) -> any Material {
        guard var material = haze else { return sunlit(light, warmth: 0) }
        do {
            try material.setParameter(name: "Surfaces", value: .textureResource(surfaces))
            try material.setParameter(name: "Cloud", value: .color(pigment(color).cgColor))
            for (name, value) in ["Light": light, "Clear": 1 - amount, "Low": low, "High": high] {
                try material.setParameter(name: name, value: .float(value))
            }
        } catch { return sunlit(light, warmth: 0) }
        return material
    }

    // Above 1, a finish looks sunlit.
    func sunlit(_ light: Float, _ texture: TextureResource? = nil, warmth: Float = 0.06) -> UnlitMaterial {
        var material = UnlitMaterial(applyPostProcessToneMap: false)
        let level = CGFloat(light)
        let tint = CGColor(
            colorSpace: CGColorSpace(name: CGColorSpace.extendedLinearSRGB)!,
            components: [level, level, level * CGFloat(1 - warmth), 1])!
        #if os(macOS)
            let pigment = NSColor(cgColor: tint)!
        #else
            let pigment = UIColor(cgColor: tint)
        #endif
        material.color = .init(tint: pigment, texture: sampled(texture ?? surfaces, .repeat))
        return material
    }

    func sampled(_ texture: TextureResource, _ edges: MTLSamplerAddressMode) -> MaterialParameters.Texture {
        let sampler = MTLSamplerDescriptor()
        sampler.sAddressMode = edges
        sampler.tAddressMode = edges
        sampler.minFilter = .linear
        sampler.magFilter = .linear
        sampler.mipFilter = .linear
        sampler.maxAnisotropy = 4
        return .init(texture, sampler: .init(sampler))
    }

    func plain(_ color: V) -> UnlitMaterial {
        var material = UnlitMaterial(applyPostProcessToneMap: false)
        material.color.tint = pigment(color)
        return material
    }

    // Light that adds to whatever is behind it.
    func glowing(_ texture: TextureResource?, color: V) -> UnlitMaterial {
        var material = UnlitMaterial(program: light)
        material.color = .init(tint: pigment(color), texture: texture.map { .init($0) })
        material.faceCulling = .none
        material.blending = .transparent(opacity: 1.0)
        material.writesDepth = false
        return material
    }

    // One meter square, facing +z.
    func sprite(_ material: any Material) -> ModelEntity {
        ModelEntity(mesh: .generatePlane(width: 1, height: 1), materials: [material])
    }

    func tinted(_ texture: TextureResource, color: V, opacity: Float? = nil) -> UnlitMaterial {
        var material = UnlitMaterial(applyPostProcessToneMap: false)
        material.color = .init(tint: pigment(color), texture: sampled(texture, .clampToEdge))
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
            material.color = .init(tint: pigment(tints[chapter.rawValue]), texture: .init(sky))
        case .warm, .cool:
            let tint = part == .warm ? V(1, 0.68, 0.19) : V(0.25, 1, 0.88)
            material.color = .init(tint: pigment(tint), texture: .init(halo))
            material.blending = .transparent(opacity: 1.0)
            material.writesDepth = false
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

extension MeshData {
    // Lower `smooth` toward 0 to sample only the middle of each finish's tile.
    @MainActor
    func resource(smooth: Float = 1) throws -> MeshResource {
        var shape = MeshDescriptor()
        shape.positions = .init(positions)
        shape.textureCoordinates = .init(
            smooth == 1
                ? uv
                : uv.map {
                    let middle = (floor($0 * UV(8, 16)) + 0.5) / UV(8, 16)
                    return middle + ($0 - middle) * smooth
                })
        shape.primitives = .triangles(triangles)
        return try MeshResource.generate(from: [shape])
    }
}

// Turns a flat picture, or the face of a tool, toward an eye.
func facing(from p: V, to eye: V) -> Rotation {
    let z = simd_normalize(eye - p)
    let x = simd_normalize(simd_cross(abs(z.y) > 0.999 ? front : up, z))
    return Rotation(simd_float3x3(x, simd_cross(z, x), z))
}

func approach(_ from: Float, _ to: Float, _ rate: Float, _ dt: Float) -> Float {
    to + (from - to) * exp(-rate * dt)
}
