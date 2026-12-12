import Foundation
import simd

extension Layout {
    static let table = V(0, -0.56, -2.02)
    static let arch = V(0, 0.27, -3.88)
    static let journal = V(-1.12, -0.03, -1.46)
    static let carrier = V(1.08, -0.018, -1.46)
    static let carrierTilt = turn(-0.637)
    static let cargoScale: Float = 0.15

    static func bezel(_ index: Int) -> V {
        V((Float(index) - 1.5) * 0.113, 0.022, 0.854)
    }

    static func stud(_ index: Int) -> V {
        carrierTilt.act(dial(.pi * (0.875 - Float(index) * 0.25)) * 0.111 + front * 0.019)
    }

}

extension Workshop {
    func table(_ completed: Int) {
        local(Layout.table) {
            drum(V(0, -0.5, 0), 0.75, 0.91, .slate, sides: 64, top: 1.07)
            let rims: [(Float, Float, Float, Finish)] = [
                (-0.76, 0.93, 0.17, .bronze), (-0.631, 0.825, 0.024, .gilt),
                (-0.26, 1.14, 0.061, .brass), (-0.21, 1.12, 0.038, .ink),
                (-0.138, 1.18, 0.12, .jade), (-0.08, 1.191, 0.017, .brass),
                (-0.051, 1.24, 0.038, .bronze), (-0.028, 1.25, 0.009, .gilt),
                (-0.012, 1.229, 0.024, .slate),
            ]
            for (y, r, h, f) in rims { drum(up * y, r, h, f, sides: 80) }
            for r: Float in [0.29, 0.33, 0.8, 0.824, 1.12, 1.19, 1.21] {
                band(up * 0.004, r, 0.007, .brass, segments: 80)
            }
            local(up * 0.005, turn(.pi / 2, right)) { ticks(1.055, count: 180, length: 0.04, width: 0.005) }
            for i in 0..<48 {
                let a = tau * Float(i) / 48
                box(radial(a) * 1.184 - up * 0.14, V(0.042, 0.099, 0.016), .brass, turn(a))
                let end = radial(a) * 1.188 + up * 0.007
                star(end, 0.009, 0.007, i % 4 == 0 ? .flame : .gilt)
                if i % 4 == 0 {
                    let dir = radial(a)
                    rod(dir * 0.34 + up * 0.003, dir * 0.79 + up * 0.003, 0.005, .brass)
                }
            }
            // The broken kettle mark and two pins identify the table on the return.
            let scar = V(-0.389, 0.0055, 0.879)
            ring(scar, 0.086, 0.006, 0.001, .cedar, turn(.pi / 2, right), segments: 50, sweep: 5.69)
            for dx: Float in [0, 0.042] {
                drum(scar + V(dx, 0.009, 0.113), 0.009, 0.012, .gilt, sides: 10)
            }
            for i in 0..<4 {
                let p = Layout.bezel(i)
                drum(p, 0.047, 0.026, .bronze, sides: 8)
                band(p + up * 0.014, 0.041, 0.005, .gilt, segments: 16)
                star(p + up * 0.029, 0.031, 0.023, i < completed ? .mint : .ink, sides: 4)
            }
            for i in 0..<3 {
                local(V(0.91, 0.024 + Float(i) * 0.049, 0.24), turn(1.4 + Float(i) * 0.19)) {
                    book(.zero, i == 1 ? .jade : .leather)
                    band(up * 0.026, 0.041, 0.003, .gilt, segments: 24)
                }
            }
            local(V(-0.917, 0.016, 0.24), turn(-0.28)) {
                box(.zero, V(0.24, 0.003, 0.31), .paper)
                for j in 0..<14 {
                    box(V(0, 0.002, Float(j) * 0.016 - 0.12), V(j % 4 == 3 ? 0.12 : 0.18, 0.001, 0.002), .bronze)
                }
                drum(V(0.069, 0.006, 0.113), 0.023, 0.01, .leather, sides: 18)
            }
            for dx: Float in [-1, 1] { lamp(V(dx * 1.01, 0, -0.34), height: 0.52) }
        }
    }

    func carrier(_ saved: Int) {
        local(.zero, Layout.carrierTilt) {
            ring(.zero, 0.11, 0.018, 0.022, .jade)
            for r: Float in [0.098, 0.12] {
                ring(.zero, r, 0.005, 0.026, .gilt)
            }
            local(front * 0.012) { ticks(0.109, count: 60, length: 0.006, width: 0.0018) }
            for side: Float in [-1, 1] {
                let p = right * 0.089 * side
                for end: Float in [-1, 1] {
                    let tip = up * 0.151 * end
                    rod(p, tip, 0.005, .brass)
                }
                star(right * 0.121 * side, 0.012, 0.028, .brass)
                star(up * 0.151 * side, 0.011, 0.022, .gilt)
            }
            ring(-up * 0.153, 0.03, 0.005, 0.012, .gilt, segments: 24)
            star(-up * 0.183, 0.013, 0.031, .amber)
        }
        for i in 0..<4 {
            star(Layout.stud(i), 0.011, 0.017, i < saved ? .mint : .brass)
        }
    }

    func receipt(_ index: Int) {
        star(Layout.table + Layout.bezel(index) + up * 0.029, 0.032, 0.024, .mint, sides: 4)
        star(Layout.carrier + Layout.stud(index), 0.012, 0.018, .mint)
    }

    func lamp(_ foot: V, height: Float) {
        local(foot) {
            drum(up * 0.035, 0.1, 0.07, .bronze, sides: 16, top: 0.066)
            drum(up * height / 2, 0.027, height, .brass, sides: 12)
            drum(up * height, 0.04, 0.227, .flame, sides: 12)
            for h: Float in [-0.12, 0.12] {
                drum(up * (height + h), 0.057, 0.023, .brass, sides: 12)
            }
            for j in 0..<4 {
                box(up * height + radial(Float(j) * tau / 4) * 0.042, V(0.009, 0.24, 0.009), .bronze)
            }
            star(up * (height + 0.18), 0.042, 0.084, .gilt)
            light(up * height, 0.84)
        }
    }

    func mount(_ site: Site, chapter: Chapter) {
        let p = Layout.socket(site)
        let finish: Finish = site == .cradle ? .brass : .mint
        local(p) {
            drum(-up * 0.211, 0.221, 0.032, .bronze, sides: 40)
            drum(-up * 0.178, 0.198, 0.051, .jade, sides: 40, top: 0.15)
            drum(-up * 0.103, 0.143, 0.12, .slate, sides: 32)
            for j in 0..<24 {
                let a = Float(j) * tau / 24
                box(radial(a) * 0.145 - up * 0.102, V(0.009, 0.107, 0.014), .brass, turn(a))
            }
            drum(-up * 0.046, 0.158, 0.06, .brass, top: 0.208)
            drum(-up * 0.011, 0.214, 0.021, .ink)
            band(.zero, 0.202, 0.013, .gilt)
            band(up * 0.004, 0.18, 0.005, finish)
            band(up * 0.002, 0.083, 0.012, finish)
            local(up * 0.003, turn(.pi / 2, right)) { ticks(0.151, count: 45, length: 0.025, width: 0.004) }
            guard site != .cradle else { return }
            switch (chapter, site) {
            case (.scriptorium, _):
                local(V(0, 0.156, 0), turn(-0.31)) {
                    ring(.zero, 0.106, 0.03, 0.057, .brass)
                    ring(front * 0.029, 0.094, 0.005, 0.004, .mint)
                    local(front * 0.032) { ticks(0.109, count: 40, length: 0.009, width: 0.003) }
                    star(-up * 0.117, 0.044, 0.068, .brass)
                    for dx: Float in [-0.133, 0.133] { star(right * dx, 0.018, 0.037, .mint) }
                }
            case (.meridian, .middle):
                drum(up * 0.026, 0.16, 0.045, .bronze, sides: 8)
                band(up * 0.054, 0.119, 0.008, .amber, segments: 8)
                for dx: Float in [-0.052, 0, 0.052] { box(V(dx, 0.052, 0), V(0.018, 0.005, 0.106), .gilt) }
            case (_, .middle):
                for dx in -2...2 { box(V(0.026 * Float(dx), 0.006, 0), V(0.01, 0.012, 0.104), .brass) }
                band(up * 0.014, 0.081, 0.01, .bronze)
            default:
                for x: Float in [-0.239, 0.239] {
                    box(V(x, 0.439, -0.071), V(0.021, 0.9, 0.028), .bronze)
                    for i in 0...10 {
                        box(V(x, 0.081 * Float(i), -0.051), V(i % 5 == 0 ? 0.041 : 0.023, 0.004, 0.009), .gilt)
                    }
                    star(V(x, 0.87, -0.071), 0.033, 0.078, .brass)
                }
                band(up * 0.87, 0.229, 0.023, .brass)
                band(up * 0.848, 0.204, 0.008, .mint)
                if chapter == .meridian {
                    drum(up * 0.932, 0.126, 0.14, .gilt, top: 0.06)
                    star(up * 0.859, 0.039, 0.08, .bronze)
                }
            }
            light(up * 0.084, 0.44, warm: false)
        }
    }

    func artifact(_ chapter: Chapter) {
        exposure = 1
        switch chapter {
        case .scriptorium: prism()
        case .cistern:
            drum(-up * 0.02, 0.111, 0.116, .brass, sides: 24, top: 0.052)
            drum(up * 0.058, 0.054, 0.042, .jade, sides: 24, top: 0.033)
            ring(up * 0.092, 0.028, 0.009, 0.014, .gilt, segments: 24)
            for r: Float in [0.108, 0.115] { band(-up * 0.072, r, 0.012, .gilt) }
            band(-up * 0.054, 0.103, 0.007, .amber)
            star(-up * 0.083, 0.034, 0.043, .flame)
            for j in 0..<12 {
                local(.zero, turn(Float(j) * tau / 12)) {
                    rod(V(0, 0.04, 0.053), V(0, -0.07, 0.113), 0.006, .bronze)
                }
            }
        case .meridian:
            star(-up * 0.032, 0.098, 0.108, .indigo, sides: 8)
            for i in 0..<5 {
                let y = Float(i) * 0.016 - 0.043
                band(up * y, 0.103 - Float(i) * 0.006, 0.011, i == 2 ? .mint : .gilt, segments: 8)
            }
            drum(up * 0.06, 0.042, 0.041, .brass, sides: 8)
            ring(up * 0.096, 0.028, 0.013, 0.014, .gilt, segments: 20)
        default:
            star(.zero, 0.053, 0.113, .flame)
            for i in 0..<6 {
                let angle = tau * Float(i) / 6
                local(.zero, turn(angle)) {
                    rod(V(0, 0.083, 0.054), V(0, -0.083, 0.054), 0.009, .brass)
                    rod(V(0, 0.083, 0.054), V(0, 0.133, 0), 0.009, .gilt)
                }
            }
            for y: Float in [-0.082, 0.082] { drum(up * y, 0.08, 0.028, .bronze, sides: 6) }
            band(.zero, 0.085, 0.009, .gilt)
        }
        light(.zero, 0.41, warm: chapter != .meridian)
    }

    func prism() {
        star(.zero, 0.113, 0.164, .amber, sides: 8)
        for j in 0..<8 {
            let dir = radial(Float(j) * tau / 8)
            let waist = dir * 0.115
            for sign: Float in [-1, 1] {
                rod(waist, up * (sign * 0.166), 0.003, .flame)
                let tip = up * (sign * 0.149)
                rod(dir * 0.023 + up * 0.132 * sign, tip, 0.007, .gilt)
            }
            let h: Float = j % 2 == 0 ? 0.049 : 0.021
            rod(waist - up * 0.004, dir * 0.083 + up * h, 0.009, .flame)
        }
        band(.zero, 0.116, 0.006, .flame, segments: 8)
    }

    func record() {
        local(.zero, turn(0.6) * turn(-0.31, right)) {
            for x: Float in [-0.068, 0.068] {
                box(V(x, 0, 0), V(0.133, 0.169, 0.016), .leather)
                box(V(x, 0, 0.012), V(0.123, 0.16, 0.011), .paper)
                for j in 0..<6 {
                    box(V(x, Float(j) * 0.017 - 0.038, 0.019), V(j % 3 == 0 ? 0.062 : 0.093, 0.003, 0.002), .bronze)
                }
            }
            box(V(0, 0, 0.014), V(0.01, 0.18, 0.008), .gilt)
            box(V(0.086, -0.073, 0.023), V(0.017, 0.069, 0.003), .leather)
        }
        light(.zero, 0.41)
    }
}
