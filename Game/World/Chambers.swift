import Foundation
import simd

extension Workshop {
    func gate() {
        for i in 0..<6 {
            let y = Float(i) * 0.13
            box(V(0, -1.4 + y, -3.61 - y), V(3.15 - y, 0.13, 1.08), .slate)
            box(V(0, -1.35 + y, -3.068 - y), V(3.15 - y, 0.016, 0.033), .gilt)
        }
        local(Layout.arch) {
            for (r, w, f) in [
                (1.31, 0.14, Finish.bronze), (1.23, 0.04, .gilt), (1.13, 0.13, .slate), (1.06, 0.017, .brass),
            ] {
                ring(.zero, Float(r), Float(w), 0.16, f, segments: 96, start: -0.8, sweep: .pi + 1.6)
            }
            local(front * 0.084) { ticks(1.129, count: 150, length: 0.051, width: 0.012) }
            for side: Float in [-1, 1] {
                for x: Float in [1.06, 1.23, 1.33] {
                    let dx = x * side
                    box(V(dx, -0.514, 0), V(0.053, 1.04, 0.21), .brass)
                    star(V(dx, 0, 0.148), 0.051, 0.137, .gilt)
                }
                lamp(V(1.55 * side, -1.72, 0.13), height: 1.42)
                for i in 0..<5 {
                    let h = Float(i) * 0.119
                    box(V(side * (1.29 + h), -0.35, 0), V(0.078, 1.63 - h, 0.105), .jade)
                    star(V(side * (1.29 + h), 0.47 - h / 2, 0), 0.04, 0.106, .gilt)
                }
            }
            for j in -2...2 {
                let y = 1.36 - abs(Float(j)) * 0.09
                star(V(Float(j) * 0.167, y, 0.055), 0.076, 0.24, .brass)
            }
        }
    }

    func orbit(_ outer: Bool) {
        let r: Float = outer ? 0.936 : 0.768
        ring(.zero, r, 0.035, 0.045, .brass, segments: 96)
        ring(.zero, r - 0.07, 0.009, 0.012, .gilt, segments: 96)
        ticks(r - 0.041, count: 100, length: 0.039, width: 0.006)
        for j in 0..<8 {
            local(.zero, turn(tau * Float(j) / 8, front)) {
                star(up * r, 0.049, 0.082, .gilt)
                star(up * r + front * 0.054, 0.017, 0.034, outer ? .amber : .mint)
            }
        }
    }

    func vessel(_ completed: Int) {
        // The city stays in the carrier when the surrounding machinery opens.
        var dice = Dice(47)
        for i in 0..<8 {
            let a = tau * Float(i) / 8
            let edge = radial(a) * 0.31
            rod(edge, up * 0.47, 0.009, .flame)
            rod(edge, -up * 0.47, 0.009, .amber)
            rod(edge, radial(a + tau / 8) * 0.31, 0.009, .flame)
            star(edge, 0.018, 0.025, .gilt)
        }
        drum(-up * 0.027, 0.22, 0.044, .bronze, sides: 16, top: 0.263)
        band(-up * 0.023, 0.261, 0.01, .flame, segments: 32)
        star(-up * 0.151, 0.175, 0.204, .amber, sides: 8)
        for i in 0..<31 {
            let radius = 0.207 * sqrt(Float(i) / 31)
            let h = dice.value(0.6, 1.1) * (0.334 - 1.29 * radius)
            let p = radial(2.39996 * Float(i)) * radius
            let w: Float = i < 5 ? 0.045 : 0.029
            box(p + up * h / 2, V(w, h, w), i % 3 == 0 ? .brass : .jade)
            box(p + up * h, V(w * 0.67, 0.032, w * 0.67), .gilt)
            star(p + up * (h + 0.033), w * 0.31, 0.033, i % 3 == 0 ? .mint : .flame)
            for floor in 1...3 {
                let left = p + V(-w * 0.09, h * Float(floor) * 0.23, w * 0.51)
                box(left, V(w * 0.59, 0.007, 0.003), .flame)
            }
        }
        for i in 0..<4 {
            let a = tau * Float(i) / 4
            star(dial(a) * 0.537, 0.039, 0.076, i < completed ? .mint : .gilt)
        }
        light(.zero, 1.38)
    }

    func dataStream() {
        var dice = Dice(22)
        for _ in 0..<95 {
            let p = radial(dice.value(0, tau)) * dice.value(0.2, 0.73) + up * dice.value(-0.57, 0.57)
            let width = dice.value(0.006, 0.017)
            box(p, V(width, dice.value(0.012, 0.091), width), dice.value() > 0.5 ? .mint : .flame)
        }
    }

    func theme(_ chapter: Chapter) {
        for side: Float in [-1, 1] {
            local(.zero, turn(side * 0.87)) {
                switch chapter {
                case .scriptorium:
                    shelves(side > 0 ? 32 : 31)
                    lamp(V(0, -1.45, -3.67), height: 1.23)
                case .cistern: aqueduct()
                case .meridian: carillon()
                case .confluence:
                    local(.zero, turn(0.4 * side)) { aqueduct() }
                    carillon()
                default: break
                }
            }
        }
        if chapter == .confluence {
            var dice = Dice(18)
            for i in 0..<12 {
                local(.zero, turn(tau * Float(i) / 12 + 0.34)) {
                    var p = V(0, 4.2, -4)
                    for _ in 0..<11 {
                        let q = p + V(dice.value(-0.41, 0.41), -0.42, dice.value(-0.19, 0.19))
                        let margin = right * dice.value(0.003, 0.04)
                        let shard = q + V(dice.value(-0.21, 0.21), 0.18, 0.007)
                        face(p - margin, p + margin, q + margin, q - margin, .ink)
                        face(p - margin, q - margin, shard, shard, .indigo, -2)
                        rod(p + margin, q + margin, 0.009, .coral)
                        rod(q - margin, shard, 0.004, .amber)
                        if dice.value() > 0.5 {
                            let tip = shard + V(0.12, -0.32, 0)
                            rod(shard, tip, 0.006, .coral)
                            star(tip, 0.011, 0.028, .flame)
                        }
                        p = q
                    }
                }
            }
        }
    }

    private func aqueduct() {
        for j in 0...5 {
            let x = (Float(j) - 2.5) * 0.28
            let h = 1.82 + Float(j) * 0.31
            local(V(x, -1.45, -3.42)) {
                drum(up * h / 2, 0.118, h, .oxidized, sides: 16)
                for level: Float in [0.7, 1.12, h - 0.09] { drum(up * level, 0.136, 0.065, .brass, sides: 16) }
                box(V(0, h * 0.5, 0.119), V(0.024, h * 0.78, 0.006), .mint)
                ring(V(0, h, -0.26), 0.26, 0.21, 0.24, .bronze, turn(.pi / 2), segments: 18, sweep: .pi)
            }
        }
    }

    func waterwheel() {
        ring(.zero, 0.39, 0.055, 0.067, .leather)
        ring(front * 0.036, 0.41, 0.012, 0.014, .brass)
        for j in 0..<16 {
            let a = Float(j) * tau / 16
            let spoke = dial(a)
            if j % 2 == 0 { rod(.zero, spoke * 0.39, 0.033, .brass) }
            if j != 9 { box(spoke * 0.44, V(0.077, 0.061, 0.14), .jade, turn(a, front)) }
            star(spoke * 0.386 + front * 0.04, 0.014, 0.019, .gilt)
        }
        star(.zero, 0.101, 0.105, .gilt)
    }

    func carillon() {
        for j in 0..<9 {
            let x = Float(j - 4) * 0.19
            let y = 0.22 + sin(Float(j) * 0.68) * 0.55
            local(V(x, y, -3.22 + abs(x) * 0.53)) {
                rod(up * 0.8, up * 4.1, 0.009, .brass)
                drum(up * 0.5, 0.069, 1, .bronze, sides: 12)
                drum(.zero, 0.097, 0.15, .brass, sides: 12, top: 0.056)
                band(-up * 0.07, 0.091, 0.009, .flame, segments: 16)
                star(-up * 0.151, 0.033, 0.08, .gilt)
            }
        }
    }

    func passage() {
        for i in 0...6 {
            let u = Float(i) * 0.33
            let r = 0.99 - u * 0.36
            local(V(0, 0, -u)) {
                ring(.zero, r, 0.028, 0.045, i % 2 == 0 ? .mint : .gilt, segments: 48)
                for x: Float in [-r, r] { box(V(x, -0.54, 0), V(0.02, 1.1, 0.04), .brass) }
            }
        }
        light(V(0, 0, -1.1), 2.41, warm: false)
    }
}
