import CoreGraphics
// Run with swiftc -O Scripts/Materials.swift -o /tmp/materials && /tmp/materials
import Foundation
import ImageIO
import UniformTypeIdentifiers

let swatches: [SIMD3<Double>] = [
    [12, 26, 31], [26, 55, 60], [32, 99, 97], [59, 133, 123],
    [113, 72, 43], [198, 143, 76], [242, 195, 119], [220, 197, 151],
    [123, 52, 39], [46, 59, 82], [55, 146, 158], [84, 56, 49],
    [255, 158, 44], [255, 233, 166], [109, 250, 222], [250, 104, 83],
]

func write(_ image: CGImage, _ name: String) {
    let url = URL(fileURLWithPath: "Game/Resources/\(name).png")
    let destination = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil)!
    CGImageDestinationAddImage(destination, image, nil)
    precondition(CGImageDestinationFinalize(destination))
}

func raster(_ name: String, width: Int, height: Int, pixel: (Int, Int) -> (SIMD3<Double>, Double)) {
    var data = [UInt8]()
    data.reserveCapacity(width * height * 4)
    for y in 0..<height {
        for x in 0..<width {
            let (color, alpha) = pixel(x, y)
            for c in [color.x, color.y, color.z, 255] { data.append(UInt8(clamping: Int(c * alpha))) }
        }
    }
    let image = CGImage(
        width: width, height: height, bitsPerComponent: 8, bitsPerPixel: 32,
        bytesPerRow: width * 4, space: CGColorSpace(name: CGColorSpace.sRGB)!,
        bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue),
        provider: CGDataProvider(data: Data(data) as CFData)!, decode: nil,
        shouldInterpolate: true, intent: .defaultIntent)!
    write(image, name)
}

var seed: UInt64 = 1536
func noise() -> Double {
    seed = seed &* 6_364_136_223_846_793_005 &+ 1
    return Double(seed >> 48) / 65536 - 0.5
}

let side = 128
raster("Finishes", width: 8 * side, height: 16 * side) { x, y in
    let row = y / side
    let metal = (4...6).contains(row)
    let u = Double(x % side) / Double(side - 1)
    let v = Double(y % side) / Double(side - 1)
    let edge = min(u, v, 1 - u, 1 - v)
    let cloud = sin(17 * u + sin(v * 11)) * cos(12 * v + sin(u * 6))
    let thread = sin(u * 97 + sin(v * 15) + sin(v * 76 + sin(u * 4)) * 0.6)
    let marble = sin(6 * u + 9 * v + 1.2 * cloud + 0.07 * thread)
    let grain = noise() * 0.11 + 0.027 * thread + cloud * 0.07
    let index = Double(x / side) / 7
    var level = 0.3 + index * 0.94
    if row > 11 {
        level = 0.65 + index * 0.43
    } else if metal {
        level += 0.11 * sin(v * 6) + 0.35 * pow(abs(sin(5 * u + 0.3 * v)), 24)
    } else if row == 10 {
        level += 0.36 * pow(abs(sin(12 * u + 14 * v + 1.8 * cloud)), 18)
    } else {
        level += 0.17 * pow(abs(marble), 120)
    }
    level += grain
    level *= min(1, 0.65 + edge * 4.5)
    let glint: Double = metal ? max(0, level - 1) * 80 : 0
    return (swatches[row] * level + SIMD3(repeating: glint), 1)
}
raster("Halo", width: 128, height: 128) { x, y in
    let d = hypot(Double(x) - 63.5, Double(y) - 63.5) / 63.5
    return (SIMD3(repeating: 255), pow(max(0, 1 - d), 3) * 0.82)
}

// One seamless tile of refracted light. A moving 3D surface samples this in meters.
func ripples(_ u: Double, _ v: Double, octaves: Int, seed: Double) -> Double {
    var sum = 0.0
    var weight = 0.5
    for i in 0..<octaves {
        let k = Double(1 << i)
        let phase = seed * (k + 0.2)
        sum += weight * sin(u * k + cos(v * k + phase) + phase) * cos(v * k + sin(u * k - phase))
        weight *= 0.64
    }
    return sum
}

raster("Undertow", width: 512, height: 512) { x, y in
    let u = 2 * Double.pi * Double(x) / 512
    let v = 2 * Double.pi * Double(y) / 512
    let a = ripples(3 * u, 3 * v, octaves: 5, seed: 5.3)
    let b = ripples(2 * v, 2 * u, octaves: 6, seed: 9.1)
    let caustic = pow(max(0, 1 - abs(a + b * 0.47)), 18)
    let ridge = abs(sin(4 * v + 2.2 * b + sin(u - 2 * v) + 2.6 * a))
    let lace = pow(ridge, 19) * (0.58 + a * 0.48)
    let specular = pow(max(0, cos(11 * u + 9 * v + 9 * a)), 12) * pow(ridge, 8)
    let tint = SIMD3<Double>(12, 85, 115) + SIMD3<Double>(22, 59, 54) * (a + b + 0.19)
    let edge = SIMD3<Double>(56, 113, 97) * (0.67 * caustic + 0.68 * lace)
    let glint = SIMD3<Double>(229, 193, 133) * specular
    return (tint + edge + glint, 1)
}

raster("Cloudbank", width: 1024, height: 256) { x, y in
    let u = 2 * Double.pi * Double(x) / 1024
    let v = Double(y) / 256
    let n = ripples(4 * u, v * 5.6, octaves: 7, seed: 12.1)
    let m = ripples(7 * u + n, v * 7 + n, octaves: 6, seed: 2.5)
    let thickness = max(0, 1 - abs(v - 0.54 + 0.09 * n + 0.065 * sin(u * 3)) * 2.65)
    let light = min(1, max(0, 0.43 + n * 0.68 + m * 0.34))
    let color = SIMD3<Double>(24, 81, 111) + SIMD3<Double>(128, 157, 116) * light
    return (color, max(0, min(1, thickness * (0.44 + 0.59 * n + 0.45 * m))))
}
