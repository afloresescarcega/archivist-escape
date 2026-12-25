import Foundation
import simd

extension Workshop {
    func fogBank(radius: Float, height: Float, thickness: Float, repeats: Int) {
        for i in 0..<96 {
            let lo = Float(i) * tau / 96
            let hi = Float(i + 1) * tau / 96
            let a = radial(lo) * radius + up * (height + 0.47 * sin(3 * lo))
            let b = radial(hi) * radius + up * (height + 0.47 * sin(3 * hi))
            let vertical = up * thickness / 2
            let segments = 96 / repeats
            let u = Float(i % segments) / Float(segments)
            raw(a - vertical, b - vertical, b + vertical, a + vertical, UV(u, 0), UV(u + 1 / Float(segments), 1))
        }
    }

    // The raised railway and its neighboring wards have real depth between the windows and the horizon.
    func neighborhoods(_ chapter: Chapter) {
        var dice = Dice(580)
        for i in 0..<64 {
            let angle = tau * (Float(i) + dice.value(-0.36, 0.34)) / 64
            let radius = dice.value(13.4, 31)
            let crown = dice.value(-1.65, 1.34) + (i % 7 == 0 ? 2.31 : 0)
            // Low ahead, so the arch stands clear, and lower behind, where the sky has a hem.
            let ceiling: Float = cos(angle) < 0 ? -4.2 : -1.72
            let summit = abs(sin(angle)) < 0.15 ? min(ceiling, crown) : crown
            let width = dice.value(0.36, 1.22)
            let tint: Finish = radius > 20 ? .oxidized : .slate
            local(.zero, turn(angle)) {
                local(V(0, summit, -radius)) {
                    let height = 8 + summit
                    box(-up * height / 2, V(width, height, width), tint)
                    box(up * 0.18, V(width * 0.78, 0.36, width * 0.73), .jade)
                    box(up * 0.413, V(width * 0.49, 0.19, width * 0.49), tint)
                    let antenna = dice.value(0.48, 1.71)
                    box(up * (0.51 + antenna * 0.5), V(0.055, antenna, 0.053), .slate)
                    for side: Float in [-1, 1] {
                        let at = V(side * width * 0.43, -1.85, width * 0.51)
                        box(at, V(width * 0.069, 3.91, 0.086), .jade)
                    }
                    let powered = (i * 7 + 1) % 5 >= chapter.rawValue
                    if powered {
                        star(up * (0.52 + antenna), 0.045, 0.09, .flame)
                        for j in 0..<12 where dice.value() > 0.36 {
                            let x = Float(j % 2) * 0.42 - 0.21
                            let y = -0.14 - Float(j / 2) * 0.34
                            let w = width * dice.value(0.075, 0.29)
                            let p = V(width * x, y, width * 0.503)
                            let a = right * w / 2
                            let b = up * 0.032
                            face(p - a - b, p + a - b, p + a + b, p - a + b, i % 3 == 0 ? .amber : .mint)
                        }
                    }
                }
            }
        }
        for j in 0..<52 {
            let a = Float(j) * tau / 52
            let b = Float(j + 1) * tau / 52
            let start = radial(a) * 12.34 - up * 1.13
            let end = radial(b) * 12.34 - up * 1.13
            if j % 13 < chapter.rawValue { continue }
            rod(start, end, 0.116, .slate)
            rod(start + up * 0.077, end + up * 0.077, 0.025, .oxidized)
            if j % 2 == 0 {
                box(start - up * 2.1, V(0.133, 4.2, 0.133), .slate)
                rod(start - up * 0.79, simd_mix(start, end, V(repeating: 0.47)), 0.072, .slate)
                star(start + up * 0.12, 0.038, 0.075, .amber)
            }
        }
    }

    // Empty ferry cars circle on their last route. Their benches survive the passengers.
    func ferries() {
        for i in 0..<6 {
            local(.zero, turn(Float(i) * tau / 6 + 0.38)) {
                let h = 0.76 + Float(i % 3) * 0.73
                local(V(0, h, -10.6)) {
                    box(.zero, V(0.86, 0.077, 0.29), .jade)
                    box(up * 0.24, V(0.92, 0.048, 0.33), .brass)
                    for j in -2...2 {
                        let x = Float(j) * 0.183
                        box(V(x, 0.115, 0.127), V(0.023, 0.219, 0.026), .bronze)
                        box(V(x, 0.074, 0), V(0.061, 0.09, 0.19), .leather)
                        if j < 2 { box(V(x + 0.0915, 0.18, -0.115), V(0.132, 0.073, 0.013), .amber) }
                    }
                    for sign: Float in [-1, 1] {
                        rod(V(sign * 0.32, 0.24, 0), up * 0.48, 0.016, .brass)
                        star(V(sign * 0.443, 0.033, 0), 0.044, 0.073, .mint)
                    }
                    box(up * 0.48, V(0.21, 0.044, 0.095), .gilt)
                    light(V(0, 0.16, 0.03), 0.94)
                    for k in 0..<14 {
                        let f = Float(k) / 14
                        let y = 0.03 + 0.104 * f * sin(f * 7)
                        let p = V(0.55 + f * 1.5, y, f * f * 0.19)
                        star(p, 0.02 * (1 - f), 0.037 * (1 - f), k % 4 == 0 ? .amber : .mint, sides: 3)
                    }
                }
            }
        }
    }

    func liftedWindows(_ chapter: Chapter) {
        var dice = Dice(952)
        for i in 0..<(120 + chapter.rawValue * 55) {
            let p = radial(dice.value(0, tau)) * dice.value(9, 22) + up * dice.value(-2, 5.3)
            let w = dice.value(0.011, 0.058)
            let dx = right * w
            let dy = up * w * dice.value(0.81, 2.08)
            let color: Finish = i % 5 == 0 ? .mint : .amber
            face(p - dx, p - dy, p + dx, p + dy, color)
            face(p + dx, p - dy, p - dx, p + dy, color)
        }
    }
}

extension Workshop {
    // A piece of the old ferry landing is still solid on the far side of the last arch.
    func landing() {
        drum(-up * 1.56, 2.72, 0.2, .slate, sides: 72)
        for r: Float in [0.62, 1.25, 1.3, 2.41, 2.57, 2.66] {
            band(-up * 1.451, r, 0.016, .brass, segments: 96)
        }
        for i in 0..<24 {
            let dir = radial(tau * (Float(i) + 0.5) / 24)
            let base = dir * 2.55 - up * 1.45
            rod(dir * 0.63 - up * 1.452, base, 0.009, .bronze)
            rod(base, base + up * 0.59, 0.031, .brass)
            star(base + up * 0.63, 0.038, 0.083, i % 3 == 0 ? .flame : .gilt)
            if i % 3 == 0 { light(base + up * 0.64, 0.54) }
        }
        for y: Float in [-0.86, -0.95, -1.34] { band(up * y, 2.55, 0.03, .brass, segments: 72) }
    }
}
