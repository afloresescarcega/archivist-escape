// swiftc -O Scripts/Atmosphere.swift -o /tmp/atmosphere && /tmp/atmosphere
import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

typealias RGB = SIMD3<Double>
let circle = 2 * Double.pi
var seed: UInt64 = 504
func grain() -> Double {
    seed = seed &* 6_364_136_223_846_793_005 &+ 1
    return Double(seed >> 40) / 16_777_216
}

func texture(_ name: String, _ w: Int, _ h: Int, color: (Double, Double) -> (RGB, Double)) {
    var bytes = [UInt8]()
    bytes.reserveCapacity(w * h * 4)
    for y in 0..<h {
        for x in 0..<w {
            let (rgb, a) = color((Double(x) + 0.5) / Double(w), (Double(y) + 0.5) / Double(h))
            let alpha = min(1, max(0, a))
            for channel in [rgb.x, rgb.y, rgb.z, 255] {
                bytes.append(UInt8(max(0, min(255, channel)) * alpha))
            }
        }
    }
    let source = CGDataProvider(data: Data(bytes) as CFData)!
    let image = CGImage(
        width: w, height: h, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: w * 4,
        space: CGColorSpace(name: CGColorSpace.sRGB)!,
        bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue),
        provider: source, decode: nil, shouldInterpolate: true, intent: .defaultIntent)!
    let url = URL(fileURLWithPath: "Game/Resources/\(name).png")
    let dst = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil)!
    CGImageDestinationAddImage(dst, image, nil)
    precondition(CGImageDestinationFinalize(dst))
}

// Long, gently twisting streamers wrap around the full circumference of the transit corridor.
texture("Aether", 2048, 1024) { u, v in
    let y = circle * v
    let x = circle * u + 0.24 * sin(y + 1.2) + 0.067 * sin(3 * y)
    let band = sin(5 * x - y + 0.63 * sin(3 * x + y)) + 0.52 * cos(11 * x + 2 * y)
    var cloud = 0.0
    var weight = 0.48
    for j in 0..<7 {
        let k = Double(1 << j)
        cloud += weight * sin(8 * k * x + 2.4 * sin(k * y + x)) * cos(k * 3 * y + 1.7 * sin(5 * k * x))
        weight *= 0.65
    }
    let folds = 0.66 * band + cloud
    let glow = exp(-2.6 * abs(folds - 0.32))
    let spray = pow(abs(sin(24 * x + 5 * y + 1.5 * folds)), 28) * glow
    let ribbons = pow(abs(cos(105 * x + 5 * y + 3 * band)), 19)
    let dust = pow(grain(), 810) * (0.35 + 0.86 * glow)
    let blue = RGB(8, 32, 74) * (0.65 + 0.57 * cloud + 0.3 * cos(2 * y - x))
    let tint = RGB(13, 97, 125) * (glow * 0.83 + spray * 0.61 + ribbons * 0.34)
    let seam = RGB(81, 200, 207) * pow(glow, 8) * (0.27 + 0.28 * sin(y + 3 * x))
    let amber = RGB(218, 122, 31) * pow(max(0, cos(7 * x + sin(y))), 54) * (0.38 + 0.44 * cloud)
    let stars = RGB(230, 240, 255) * dust
    var result = RGB(3, 6, 19) + blue + tint + seam + amber + stars
    result.x += 0.58 * result.z + 0.15 * result.y
    return (result, 1)
}

texture("Corona", 512, 512) { u, v in
    let x = u * 2 - 1
    let y = v * 2 - 1
    let r = hypot(x, y)
    let phi = atan2(y, x)
    let spoke = pow(abs(sin(phi * 7)), 18) + 0.44 * pow(abs(cos(phi * 15)), 54)
    let glint = exp(-abs(y) * 104) * pow(max(0, 1 - abs(x)), 1.9)
    let iris = exp(-57 * abs(r - 0.276)) * 0.22 + exp(-130 * abs(r - 0.298)) * 0.13
    let fire = exp(-r * 7) * 1.32 + exp(-r * 21) + spoke * exp(-6 * r) + glint * 0.71
    let alpha = min(1, fire + iris + 0.29 * pow(max(0, 1 - r), 2)) * min(1, max(0, 8 - 8 * r))
    return (RGB(repeating: 255), alpha)
}

texture("Daybreak", 512, 256) { u, v in
    let x = u * 2 - 1
    let veil = exp(-3.9 * x * x) * pow(max(0, sin(v * .pi)), 1.42)
    let streaks = pow(abs(sin(x * 9 + 1.7 * sin(4 * x))), 4)
    let band = 0.43 + 0.24 * sin(34 * x + sin(16 * x)) + 0.16 * sin(66 * x) + 0.11 * cos(135 * x)
    let shaft = pow(abs(sin(11 * x)), 48) * 0.28 + pow(abs(sin(3 * x)), 4) * 0.32
    return (RGB(repeating: 255), veil * (0.24 + 0.44 * band + 0.33 * streaks + shaft))
}
