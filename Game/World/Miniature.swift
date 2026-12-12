import Foundation
import simd

extension Workshop {
    func miniature() {
        local(Layout.table) {
            for i in 0..<4 {
                let x: Float = (i % 2 == 0 ? -1 : 1) * (i < 2 ? 0.318 : 0.66)
                let z: Float = i < 2 ? 0.34 : -0.25
                local(V(x, 0.078, z), turn(i % 2 == 0 ? 0.44 : -0.44), 0.044) {
                    pavilion(i)
                }
                for offset: Float in [-0.035, 0.035] {
                    rod(V(0, 0.02, z + offset), V(x, 0.02, z + offset), 0.006, .gilt)
                }
            }
            box(V(0, 0.01, 0.012), V(0.184, 0.022, 0.82), .jade)
            for i in 0..<21 {
                let z = 0.415 - Float(i) * 0.04
                box(V(0, 0.022, z), V(0.166, 0.002, 0.002), .brass)
                for x: Float in [-0.089, 0.089] {
                    box(V(x, 0.037, z), V(0.003, 0.031, 0.003), .gilt)
                    if i % 2 == 0 { star(V(x, 0.057, z), 0.004, 0.009, .amber) }
                }
            }
            for x: Float in [-0.089, 0.089] { box(V(x, 0.05, 0.015), V(0.006, 0.004, 0.825), .brass) }
            local(V(0, 0.095, 0.315), turn(0), 0.063) {
                local(-Layout.arch) { gate() }
                passage()
                for i in 0..<4 {
                    star(V((Float(i) - 1.5) * 0.265, 1.008, 0.107), 0.061, 0.108, .mint)
                }
            }
        }
    }

    private func pavilion(_ index: Int) {
        drum(V(0, -1.45, 0), 5.72, 0.39, .slate)
        band(V(0, -1.26, 0), 5.58, 0.12, .brass)
        for i in 0..<12 {
            local(.zero, turn(tau * (Float(i) + 0.5) / 12)) {
                box(V(0, 0.54, -5.41), V(0.21, 3.62, 0.21), .bronze)
                box(V(0, 0.54, -5.53), V(0.1, 3.62, 0.1), .gilt)
                star(V(0, 2.26, -5.41), 0.2, 0.56, .gilt)
            }
            local(.zero, turn(tau * Float(i) / 12)) {
                ring(V(0, 2.1, -5.29), 1.4, 0.131, 0.24, .brass, segments: 13, sweep: .pi)
            }
        }
        band(up * 3.44, 5.39, 0.18, .gilt)
        band(up * 3.6, 5.39, 0.05, .mint)
        for i in 0..<6 {
            let spin = turn(Float(i) * tau / 6) * turn(.pi / 2)
            ring(up * 3.48, 5.28, 0.084, 0.087, .bronze, spin, segments: 12, start: 0, sweep: .pi / 2)
        }
        star(up * 8.71, 0.38, 0.91, .gilt)
        local(Layout.arch) {
            ring(.zero, 1.31, 0.204, 0.34, .brass, segments: 28)
            ring(.zero, 0.91, 0.088, 0.14, .gilt, turn(0.47), segments: 28)
            star(.zero, 0.29, 0.47, .amber)
        }
        drum(Layout.table - up * 0.39, 1.23, 0.81, .jade)
        band(Layout.table + up * 0.021, 1.19, 0.059, .gilt, segments: 24)
        switch index {
        case 0:
            for x: Float in [-3, 3] {
                for j in 0..<6 {
                    box(V(x, Float(j) * 0.54 - 1, -2), V(0.9, 0.35, 0.41), j % 2 == 0 ? .leather : .cedar)
                }
            }
        case 1:
            drum(-up * 0.67, 5.1, 0.08, .sea)
            for i in 0..<6 { drum(V(-3.4 + Float(i) * 0.29, 0, -1.6), 0.123, 3.2, .oxidized, sides: 8) }
        case 2: carillon()
        default:
            for i in 0..<5 { ring(V(0, 0.24, -Float(i) * 0.4), 1.65, 0.07, 0.05, .mint, segments: 18) }
        }
    }
}
