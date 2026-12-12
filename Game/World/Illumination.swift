import Foundation
import simd

// Static layers get a second, unique UV layout. Moving parts keep the shared finish atlas.
extension Part {
    var receivesLightmap: Bool {
        switch self {
        case .hall, .installation, .desk, .model, .cradle, .receiver, .middle: true
        default: false
        }
    }
}

struct Illumination {
    let daylight: V
    let direction: V
    let tint: V

    init(_ chapter: Chapter) {
        // Light comes through one bay of the arcade at a different hour in each chamber.
        let angle: Float
        switch chapter {
        case .scriptorium: (angle, tint) = (1.047, V(1, 0.68, 0.32))
        case .cistern: (angle, tint) = (-1.047, V(0.28, 0.94, 1))
        case .meridian: (angle, tint) = (0.524, V(0.76, 0.52, 1))
        case .confluence: (angle, tint) = (-0.524, V(1, 0.32, 0.15))
        case .table, .escaped: (angle, tint) = (1.047, V(1, 0.84, 0.56))
        }
        daylight = turn(angle).act(V(0, 2.64, -5.31))
        direction = simd_normalize(daylight + up * 0.85)
    }

    static func name(_ chapter: Chapter) -> String { "Vault\(min(chapter.rawValue, Chapter.table.rawValue))" }
    static let dimension = 2048

    // Half-texel coordinates include a guard pixel around each island. Counts are
    // stored per layer so an out-of-date bake can't scramble the room's materials.
    static func applyUVs(_ data: Data, to layers: inout [Layer]) throws -> Bool {
        let decoded = try (data as NSData).decompressed(using: .lzfse) as Data
        return decoded.withUnsafeBytes { bytes in
            let words = bytes.bindMemory(to: UInt16.self)
            var index = 0
            for layer in layers where layer.part.receivesLightmap {
                let count = layer.mesh.positions.count
                guard index + 2 + count * 2 <= words.count,
                    Int(words[index]) | (Int(words[index + 1]) << 16) == count
                else { return false }
                index += 2 + count * 2
            }
            guard index == words.count else { return false }
            index = 0
            for i in layers.indices where layers[i].part.receivesLightmap {
                index += 2
                layers[i].mesh.uv = layers[i].mesh.positions.indices.map { _ in
                    defer { index += 2 }
                    return UV(Float(words[index]), Float(words[index + 1])) / Float(dimension * 2)
                }
            }
            return true
        }
    }
}

extension Workshop {
    // Each sheet starts in a different window and follows the key light in the bake.
    func shafts(_ chapter: Chapter) {
        let light = Illumination(chapter)
        let sideways = simd_normalize(simd_cross(up, light.direction))
        for offset: Float in [-2.42, 0, 2.42] {
            let origin = light.daylight + sideways * offset + up * 0.47
            let foot = origin - light.direction * 5.84
            let spread = simd_normalize(simd_cross(light.direction, -origin))
            let edge = spread * (offset == 0 ? 1.06 : 0.78)
            raw(foot - edge * 1.5, foot + edge * 1.5, origin + edge, origin - edge, .zero, UV(repeating: 1))
        }
    }
}
