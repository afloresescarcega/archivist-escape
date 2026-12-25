import Foundation
import simd

extension Workshop {
    func horizon() {
        // Mirrored rear half hides both seams behind the east and west piers.
        for i in 0..<96 {
            let a = radial(.pi * (1.5 - Float(i) / 48)) * 45
            let b = radial(.pi * (1.5 - Float(i + 1) / 48)) * 45
            let u = 1 - abs(Float(i) / 48 - 1)
            let v = 1 - abs(Float(i + 1) / 48 - 1)
            raw(a - up * 30, b - up * 30, b + up * 18, a + up * 18, UV(u, 0), UV(v, 0.85))
            raw(a + up * 18, b + up * 18, b + up * 66, a + up * 66, UV(u, 0.85), UV(v, 1))
        }
    }

    func rotunda() {
        exposure = -0.8
        drum(V(0, -1.56, 0), 5.94, 0.2, .slate, sides: 96)
        drum(V(0, 6.42, 0), 6.2, 0.3, .ink, sides: 48)
        for r: Float in [0.58, 0.62, 1.25, 1.3, 2.8, 2.93, 3.02, 4.7, 4.85, 5.01] {
            band(V(0, -1.453, 0), r, 0.016, .brass, segments: 96)
        }
        for r: Float in [0.8, 1.16, 1.35, 2.86, 4.28] {
            band(V(0, 6.18, 0), r, 0.12, .brass)
            band(V(0, 6.11, 0), r - 0.09, 0.025, .amber)
        }
        for i in 0..<12 {
            local(.zero, turn(tau * (Float(i) + 0.5) / 12)) {
                pier()
                rod(V(0, 3, -5.4), V(0, 6.15, -2.8), 0.15, .bronze)
                rod(V(0, 6.15, -2.8), V(0, 6.15, -0.6), 0.1, .brass)
                if i >= 2 && i <= 9 { shelves(i) }
            }
            local(V.zero, turn(tau * Float(i) / 12)) {
                local(V(0, 2.2, -5.31)) { vault() }
                parapet()
                for j in -2...2 {
                    let dir = radial(.pi + Float(j) * tau / 60)
                    rod(dir * 0.67 - up * 1.456, dir * 4.86 - up * 1.456, 0.014, j == 0 ? .brass : .ink)
                }
                let a = V(0, -1.448, -1.38)
                let b = V(0, -1.448, -2.7)
                for dx: Float in [-0.13, 0.13] {
                    let tip = V(dx, -1.448, -2.01)
                    rod(a, tip, 0.012, .brass)
                    rod(tip, b, 0.012, .brass)
                }
            }
        }
        exposure = 0
    }

    private func pier() {
        local(V(0, 0, -5.5)) {
            box(V(0, 2.36, 0), V(0.36, 7.64, 0.41), .ink)
            for dx: Float in [-0.19, -0.13, 0, 0.13, 0.19] {
                let width: Float = dx == 0 ? 0.11 : 0.043
                box(V(dx, 2.36, 0.22), V(width, 7.64, 0.075), dx == 0 ? .jade : .brass)
            }
            for y: Float in [-1.28, -0.66, 1.94, 2.04, 2.24, 4.05] {
                box(V(0, y, 0), V(0.54, 0.076, 0.64), .bronze)
                box(V(0, y + 0.047, 0), V(0.56, 0.022, 0.655), .gilt)
            }
            box(V(0, 0.42, 0.32), V(0.2, 1.46, 0.17), .slate)
            box(V(0, 0.42, 0.42), V(0.066, 1.06, 0.04), .flame)
            for y: Float in [-0.1, 0.94] { star(V(0, y, 0.45), 0.135, 0.24, .brass) }
            light(V(0, 0.42, 0.5), 1.65)
        }
    }

    private func vault() {
        for (radius, width, finish) in [
            (1.42, 0.26, Finish.slate), (1.27, 0.056, .brass), (1.19, 0.015, .gilt), (1.61, 0.065, .bronze),
        ] {
            ring(.zero, Float(radius), Float(width), 0.22, finish, segments: 32, sweep: .pi)
        }
        for side: Float in [-1, 1] {
            for x: Float in [1.19, 1.27] {
                box(V(side * x, -1.79, 0), V(0.028, 3.58, 0.07), .brass)
            }
            rod(V(side * 1.24, 0.04, 0), V(side * 0.98, 0.35, 0), 0.023, .brass)
            rod(V(side * 0.98, 0.35, 0), V(side * 0.98, 0.75, 0), 0.023, .brass)
        }
        for j in -3...3 {
            let h = 1.16 - abs(Float(j)) * 0.22
            box(V(Float(j) * 0.13, 1.35 + h / 2, 0), V(0.077, h, 0.29), .bronze)
        }
        star(V(0, 1.31, 0.21), 0.09, 0.25, .amber)
    }

    private func parapet() {
        box(V(0, -1.26, -5.27), V(2.9, 0.4, 0.45), .slate)
        for y: Float in [-1.06, -0.93, -0.51, -0.46] {
            box(V(0, y, -5.18), V(2.84, 0.035, 0.08), .brass)
        }
        for j in -6...6 {
            let x = Float(j) * 0.203
            box(V(x, -0.74, -5.18), V(0.017, 0.55, 0.018), .bronze)
            box(V(x, -0.71, -5.18), V(0.085, 0.085, 0.036), .brass, turn(.pi / 4, front))
        }
    }

    func shelves(_ index: Int) {
        var dice = Dice(index)
        local(V(0, 0, -4.65)) {
            box(.zero, V(1.46, 3.04, 0.25), .ink)
            for side: Float in [-0.74, 0.74] {
                box(V(side, 0, 0.09), V(0.07, 3.24, 0.48), .cedar)
                box(V(side, 0, 0.34), V(0.026, 3.24, 0.02), .brass)
            }
            for j in 0...7 {
                let y = Float(j) * 0.39 - 1.38
                box(V(0, y, 0.11), V(1.48, 0.04, 0.48), .bronze)
                if j == 7 { continue }
                var x: Float = -0.68
                while x < 0.58 {
                    let h = dice.value(0.2, 0.34)
                    let w = dice.value(0.041, 0.108)
                    let color: Finish = [.leather, .indigo, .jade, .cedar, .bronze][Int(dice.value(0, 5))]
                    let z = dice.value(0.19, 0.226)
                    box(V(x + w / 2, y + 0.02 + h / 2, z), V(w - 0.006, h, 0.21), color)
                    box(V(x + w / 2, y + 0.8 * h, z + 0.107), V(w - 0.008, 0.011, 0.005), .gilt)
                    x += w
                }
            }
        }
    }

    func wreckage(_ chapter: Chapter) {
        var dice = Dice(90)
        for i in 0..<(185 + 72 * chapter.rawValue) {
            let angle = dice.value(0, tau)
            let pos = radial(angle) * dice.value(7.5, 24) + up * dice.value(-6, 10)
            let s = dice.value(0.02, 0.5)
            let spin = turn(dice.value(0, tau)) * turn(dice.value(0, tau), right)
            let size = V(s, s * dice.value(0.6, 2.6), s)
            // Keep the bay behind the player clear, where the night comes apart.
            if pos.z > 0 && abs(pos.x) < 0.2 * pos.z { continue }
            box(pos, size, i % 5 == 0 ? .bronze : .slate, spin)
            if i % 8 == 0 { box(pos + up * s * 1.44, V(s * 0.42, 0.022, s * 0.5), .amber, spin) }
        }
    }

    func flotsam(_ chapter: Chapter) {
        var dice = Dice(42)
        for i in 0..<(24 + chapter.rawValue * 9) {
            let p = radial(dice.value(0, tau)) * dice.value(2.9, 4.3) + up * dice.value(-1.2, 3.5)
            local(p, turn(dice.value(0, tau)) * turn(dice.value(0, tau), right)) {
                if i % 3 == 0 {
                    book(.zero, .leather)
                } else {
                    box(.zero, V(0.165, 0.002, 0.227), .paper)
                    for line in 0..<5 {
                        box(
                            V(-0.01, 0.0015, Float(line) * 0.012 - 0.075), V(dice.value(0.06, 0.11), 0.001, 0.003),
                            .cedar)
                    }
                }
            }
        }
        for _ in 0..<380 {
            let p = radial(dice.value(0, tau)) * dice.value(1.7, 5) + up * dice.value(-1.45, 3.8)
            star(p, 0.003, dice.value(0.003, 0.013), dice.value() > 0.4 ? .flame : .mint, sides: 3)
        }
    }

    func book(_ at: V, _ finish: Finish) {
        box(at, V(0.159, 0.037, 0.214), .paper)
        for y: Float in [-0.021, 0.021] { box(at + up * y, V(0.17, 0.005, 0.23), finish) }
        box(at - right * 0.081, V(0.013, 0.044, 0.23), finish)
        for z: Float in [-0.092, 0.092] {
            box(at - right * 0.083 + front * z, V(0.015, 0.045, 0.008), .gilt)
        }
    }
}
