import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

let space = CGColorSpace(name: CGColorSpace.sRGB)!
func color(_ rgb: UInt32) -> CGColor {
    CGColor(
        red: CGFloat((rgb >> 16) & 255) / 255, green: CGFloat((rgb >> 8) & 255) / 255,
        blue: CGFloat(rgb & 255) / 255, alpha: 1)
}
func layer(_ name: String, paint: (CGContext) -> Void) {
    let c = CGContext(
        data: nil, width: 1024, height: 1024, bitsPerComponent: 8, bytesPerRow: 4096,
        space: space, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    c.translateBy(x: 512, y: 512)
    paint(c)
    let url = URL(
        fileURLWithPath:
            "Game/Assets.xcassets/AppIcon.solidimagestack/\(name).solidimagestacklayer/Content.imageset/Icon.png")
    let dest = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil)!
    CGImageDestinationAddImage(dest, c.makeImage()!, nil)
    precondition(CGImageDestinationFinalize(dest))
}
layer("Back") { c in
    let colors = [color(0x49b5a1), color(0x114348), color(0x05191e)] as CFArray
    let gradient = CGGradient(colorsSpace: space, colors: colors, locations: [0, 0.56, 1])!
    c.drawRadialGradient(
        gradient, startCenter: .zero, startRadius: 0, endCenter: .zero, endRadius: 522,
        options: .drawsAfterEndLocation)
}
layer("Middle") { c in
    c.setStrokeColor(color(0xf9d590))
    for r: CGFloat in [302, 343, 362] {
        c.setLineWidth(r == 343 ? 14 : 5)
        c.strokeEllipse(in: CGRect(x: -r, y: -r, width: 2 * r, height: 2 * r))
    }
    for i in 0..<80 {
        c.rotate(by: .pi / 40)
        c.setLineWidth(i % 5 == 0 ? 8 : 3)
        c.move(to: CGPoint(x: 0, y: i % 5 == 0 ? 282 : 302))
        c.addLine(to: CGPoint(x: 0, y: 337))
        c.strokePath()
    }
    c.rotate(by: 0.57)
    c.setLineWidth(9)
    c.strokeEllipse(in: CGRect(x: -398, y: -128, width: 796, height: 256))
}
layer("Front") { c in
    let top = CGPoint(x: 0, y: 268)
    let bottom = CGPoint(x: 0, y: -268)
    let waist = [CGPoint(x: -185, y: 0), CGPoint(x: -58, y: -17), CGPoint(x: 91, y: -14), CGPoint(x: 185, y: 0)]
    c.setStrokeColor(color(0xffefbf))
    c.setLineJoin(.round)
    c.setLineWidth(6)
    for (tip, colors) in [(top, [0xfdab27, 0xffdf83, 0xe6831f]), (bottom, [0xd06812, 0xf69911, 0xffd260])] {
        for i in 0..<3 {
            c.setFillColor(color(UInt32(colors[i])))
            c.addLines(between: [tip, waist[i], waist[i + 1]])
            c.closePath()
            c.drawPath(using: .fillStroke)
        }
    }
}
