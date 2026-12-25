import CoreGraphics
import Foundation
import RealityKit

// Surfaces the game paints for itself: the morning past the last door, the kitchen's
// wallpaper, the hem of the night, and the soft marks that light leaves.
enum Painting: Hashable {
    case morning, wallpaper, drapery, lantern, daylight, rim, wave

    // Each picture is painted once, off the main thread, and kept for the next room.
    @MainActor private static var hung = [Painting: TextureResource]()

    @MainActor
    func texture() async throws -> TextureResource {
        if let texture = Self.hung[self] { return texture }
        let picture = await Task.detached(priority: .userInitiated) { Canvas(self) }.value
        let texture = try await TextureResource(image: picture.image, options: .init(semantic: .color))
        Self.hung[self] = texture
        return texture
    }
}

private struct Canvas: @unchecked Sendable {
    let image: CGImage

    init(_ painting: Painting) {
        let size =
            switch painting {
            case .morning: CGSize(width: 2048, height: 1024)
            case .wallpaper: CGSize(width: 512, height: 512)
            case .drapery: CGSize(width: 512, height: 1024)
            case .lantern, .rim: CGSize(width: 256, height: 256)
            case .daylight: CGSize(width: 128, height: 64)
            case .wave: CGSize(width: 8, height: 256)
            }
        let c = CGContext(
            data: nil, width: Int(size.width), height: Int(size.height), bitsPerComponent: 8, bytesPerRow: 0,
            space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
        // Measure down from the top left.
        c.translateBy(x: 0, y: size.height)
        c.scaleBy(x: 1, y: -1)
        switch painting {
        case .morning: c.morning()
        case .wallpaper: c.wallpaper()
        case .drapery: c.drapery()
        case .lantern: c.lantern()
        case .daylight: c.daylight()
        case .wave: c.wash([(0, 0xFFFFFF, 0), (0.16, 0xFFFFFF, 0), (0.5, 0xFFFFFF, 1)], from: 0, to: size.height)
        case .rim:
            c.radial([(0, 0x030E12, 0), (0.86, 0x030E12, 0.35), (1, 0x030E12, 0.85)], from: 84, to: 128)
        }
        image = c.makeImage()!
    }
}

private func ink(_ hex: Int, _ alpha: CGFloat = 1) -> CGColor {
    CGColor(
        srgbRed: CGFloat(hex >> 16) / 255, green: CGFloat(hex >> 8 & 255) / 255, blue: CGFloat(hex & 255) / 255,
        alpha: alpha)
}

private func gradient(_ stops: [(CGFloat, Int, CGFloat)]) -> CGGradient {
    CGGradient(
        colorsSpace: CGColorSpace(name: CGColorSpace.sRGB)!, colors: stops.map { ink($0.1, $0.2) } as CFArray,
        locations: stops.map(\.0))!
}

extension Dice {
    fileprivate mutating func next(_ low: CGFloat = 0, _ high: CGFloat = 1) -> CGFloat {
        CGFloat(value(Float(low), Float(high)))
    }
}

extension CGContext {
    private func fill(_ color: CGColor, _ x: CGFloat, _ y: CGFloat, _ w: CGFloat, _ h: CGFloat) {
        setFillColor(color)
        fill(CGRect(x: x, y: y, width: w, height: h))
    }

    private func shape(_ color: CGColor, _ points: [(CGFloat, CGFloat)]) {
        setFillColor(color)
        addLines(between: points.map { CGPoint(x: $0.0, y: $0.1) })
        fillPath()
    }

    private func stroke(_ color: CGColor, _ width: CGFloat, _ from: CGPoint, _ to: CGPoint) {
        setStrokeColor(color)
        setLineWidth(width)
        move(to: from)
        addLine(to: to)
        strokePath()
    }

    fileprivate func wash(_ stops: [(CGFloat, Int, CGFloat)], from top: CGFloat, to bottom: CGFloat) {
        saveGState()
        clip(to: CGRect(x: 0, y: top, width: CGFloat(width), height: bottom - top))
        drawLinearGradient(
            gradient(stops), start: CGPoint(x: 0, y: top), end: CGPoint(x: 0, y: bottom), options: [])
        restoreGState()
    }

    fileprivate func radial(_ stops: [(CGFloat, Int, CGFloat)], from inner: CGFloat, to outer: CGFloat) {
        let center = CGPoint(x: width / 2, y: height / 2)
        drawRadialGradient(
            gradient(stops), startCenter: center, startRadius: inner, endCenter: center, endRadius: outer,
            options: .drawsAfterEndLocation)
    }

    // An ordinary morning. The horizon sits exactly halfway up.
    fileprivate func morning() {
        var dice = Dice(611)
        wash([(0, 0x6FB1E0, 1), (0.65, 0xBFE0EE, 1), (1, 0xFDF0D6, 1)], from: 0, to: 512)
        for _ in 0..<15 {
            let x = dice.next(0, 2048)
            let y = dice.next(70, 400)
            for _ in 0..<26 {
                let r = dice.next(14, 46)
                setFillColor(ink(0xFFFCF4, dice.next(0.05, 0.16)))
                let p = CGPoint(x: x + dice.next(-130, 130), y: y + dice.next(-14, 12))
                fillEllipse(in: CGRect(x: p.x - r * 1.8, y: p.y - r * 0.6, width: r * 3.6, height: r * 1.2))
            }
        }
        wash([(0, 0x9FCFD8, 1), (0.3, 0x4F9DB5, 1), (1, 0x2F7A96, 1)], from: 512, to: 1024)
        for _ in 0..<1500 {
            let f = dice.next()
            let y = 514 + 330 * f * f
            let color = ink(0xFFFFFA, dice.next(0.08, 0.4))
            fill(color, dice.next(0, 2048), y, dice.next(4, 26) * (0.4 + f), 1 + 2 * f)
        }
        // A sail, a headland, and a village with nothing the matter with it.
        shape(ink(0xFFFAF0), [(905, 509), (905, 482), (922, 509)])
        fill(ink(0x7A4A33), 897, 509, 28, 5)
        land(0x86A98C, 530, [(1030, 516), (1120, 496), (1240, 470), (1380, 452), (1600, 440), (2048, 410)])
        land(
            0x6F9A5C, 1024,
            [(930, 600), (985, 566), (1100, 552), (1230, 530), (1420, 512), (1700, 500), (2048, 480)])
        for i in 0..<15 {
            let x = 1108 + CGFloat(i) * 56 + dice.next(-14, 14)
            let y = 550 - (x - 1108) * 0.075
            let s = dice.next(15, 24)
            fill(ink(i % 4 == 1 ? 0xF3D9B0 : 0xFBF6EA), x, y - s, s * 1.3, s)
            shape(
                ink(i % 3 == 0 ? 0x5B6B78 : 0xB4553C),
                [(x - 3, y - s), (x + s * 0.65, y - s * 1.7), (x + s * 1.3 + 3, y - s)])
            fill(ink(0x48616E), x + s * 0.3, y - s * 0.7, s * 0.25, s * 0.3)
        }
        land(
            0x7FAE57, 1024,
            [(0, 578), (300, 572), (640, 580), (980, 590), (1300, 582), (1700, 570), (2048, 560)])
        for i in 0..<5200 {
            let x = dice.next(0, 2048)
            let y = dice.next(596, 1024)
            let h = dice.next(5, 22)
            stroke(
                ink([0x94C065, 0x5F8F46, 0xA9CC78, 0x4D7D3C][i % 4]), 1.6, CGPoint(x: x, y: y),
                CGPoint(x: x + dice.next(-5, 7), y: y - h))
            if i % 37 == 0 { fill(ink(i % 2 == 0 ? 0xF2B84B : 0xFFF6D8), x, y - h, 4, 4) }
        }
    }

    private func land(_ color: Int, _ shore: CGFloat, _ points: [(CGFloat, CGFloat)]) {
        let points = points.map { CGPoint(x: $0.0, y: $0.1) }
        let last = points[points.count - 1]
        setFillColor(ink(color))
        move(to: CGPoint(x: points[0].x, y: shore))
        for (i, p) in points.enumerated() {
            let q = points[max(0, i - 1)]
            addQuadCurve(to: CGPoint(x: (q.x + p.x) / 2, y: (q.y + p.y) / 2), control: q)
        }
        addLine(to: last)
        addLine(to: CGPoint(x: last.x, y: shore))
        fillPath()
    }

    fileprivate func wallpaper() {
        fill(ink(0xF3EAD6), 0, 0, 512, 512)
        for x in stride(from: CGFloat(0), to: 512, by: 128) { fill(ink(0xD6C49E, 0.28), x, 0, 60, 512) }
        for i in 0..<4 {
            for j in 0..<4 { sprig(30 + CGFloat(i) * 128, 48 + CGFloat(j) * 128 + CGFloat(i % 2) * 64) }
        }
    }

    private func sprig(_ x: CGFloat, _ y: CGFloat) {
        setStrokeColor(ink(0x7D9A78))
        setLineWidth(2.5)
        move(to: CGPoint(x: x, y: y + 20))
        addQuadCurve(to: CGPoint(x: x + 1, y: y - 8), control: CGPoint(x: x - 5, y: y + 5))
        strokePath()
        for (dx, dy, turned) in [(-9, 6, 0.6), (8, 0, -0.6)] as [(CGFloat, CGFloat, CGFloat)] {
            saveGState()
            translateBy(x: x + dx, y: y + dy)
            rotate(by: turned)
            setFillColor(ink(0x9DB592))
            fillEllipse(in: CGRect(x: -9, y: -4, width: 18, height: 8))
            restoreGState()
        }
        setFillColor(ink(0xC9705A))
        for i in 0..<5 {
            let a = CGFloat(i) * 2 * .pi / 5
            fillEllipse(in: CGRect(x: x - 3 + 6 * cos(a), y: y - 17 + 6 * sin(a), width: 8, height: 8))
        }
    }

    // The edge of the night, seen close: folds, stitched stars and a gilt hem.
    fileprivate func drapery() {
        for x in 0..<512 {
            let x = CGFloat(x)
            let fold = 0.5 + 0.5 * sin(x * 0.062 + 1.3 * sin(x * 0.017))
            let color = CGColor(
                srgbRed: (10 + 24 * fold) / 255, green: (24 + 40 * fold) / 255, blue: (48 + 62 * fold) / 255,
                alpha: 1)
            fill(color, x, 0, 1, 1024)
        }
        var dice = Dice(31)
        for _ in 0..<120 {
            let x = dice.next(0, 512)
            let y = dice.next(0, 960)
            let r = dice.next(1.5, 4.5)
            stroke(ink(0xFFE2A0, 0.9), 1.4, CGPoint(x: x - r, y: y), CGPoint(x: x + r, y: y))
            stroke(ink(0xFFE2A0, 0.9), 1.4, CGPoint(x: x, y: y - r), CGPoint(x: x, y: y + r))
        }
        fill(ink(0xB98A45), 0, 984, 512, 40)
        for x in stride(from: CGFloat(6), to: 512, by: 26) { fill(ink(0xFFDF9E), x, 994, 15, 5) }
        // It fades into the painted sky away from the gap.
        setBlendMode(.destinationIn)
        drawLinearGradient(
            gradient([(0, 0, 1), (0.3, 0, 0.9), (1, 0, 0)]), start: .zero, end: CGPoint(x: 512, y: 0), options: [])
    }

    // A soft glow inside a fine halo, so a resident can't be mistaken for a star or a lamp.
    fileprivate func lantern() {
        radial(
            [(0, 0xFFFFFF, 1), (0.16, 0xFFFFFF, 0.75), (0.42, 0xFFFFFF, 0.24), (1, 0xFFFFFF, 0)], from: 0, to: 126)
        setStrokeColor(ink(0xFFFFFF, 0.8))
        setLineWidth(3)
        strokeEllipse(in: CGRect(x: 58, y: 58, width: 140, height: 140))
    }

    // A blade of light with soft edges, bright at the top of the picture and gone at the bottom.
    fileprivate func daylight() {
        for x in 0..<128 {
            let edge = min(1, (64 - abs(CGFloat(x) - 63.5)) / 24)
            for y in 0..<64 {
                fill(ink(0xFFFFFF, edge * (1 - CGFloat(y) / 63)), CGFloat(x), CGFloat(y), 1, 1)
            }
        }
    }
}
