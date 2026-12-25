import Foundation
import RealityKit
import simd

// What lies beyond the windows, and where the last door leads. The clues agree with one
// another across rooms: the mountain, the hem of the sky and the shelf are one place.

// MARK: Models

extension Workshop {
    func lathe(_ profile: [(radius: Float, y: Float)], _ finish: Finish, sides: Int = 40) {
        for (a, b) in zip(profile, profile.dropFirst()) {
            drum(up * ((a.y + b.y) / 2), a.radius, b.y - a.y, finish, sides: sides, top: b.radius, caps: false)
        }
    }

    // One meter across the shoulder, standing on its base.
    fileprivate func kettle() {
        lathe([(0.86, 0), (0.98, 0.08), (1.03, 0.3), (1, 0.58), (0.86, 0.84), (0.62, 1.02), (0.46, 1.08)], .jade)
        band(up * 0.05, 0.95, 0.05, .brass)
        band(up * 1.07, 0.47, 0.05, .brass, segments: 40)
        lathe([(0.44, 1.08), (0.3, 1.17), (0.06, 1.21)], .jade, sides: 32)
        star(up * 1.29, 0.08, 0.09, .gilt, sides: 10)
        var last = V(0.86, 0.42, 0)
        for i in 1...7 {
            let f = Float(i) / 7
            let next = V(0.86 + 0.72 * f, 0.42 + 0.62 * f * f + 0.12 * f, 0)
            rod(last, next, 0.32 - 0.17 * f, i == 7 ? .brass : .jade)
            last = next
        }
        ring(up * 0.94, 0.8, 0.085, 0.1, .bronze, segments: 40, start: 0.12, sweep: .pi - 0.24)
        for x: Float in [-0.79, 0.79] { star(V(x, 1, 0), 0.075, 0.09, .brass, sides: 8) }
    }

    // Every window on this street has the same address, so every window has the same person in it.
    private func panes(_ build: (V) -> Void) {
        for j in 0..<10 {
            for i in 0..<4 { build(V((Float(i) - 1.5) * 0.56, -0.75 - Float(j) * 0.66, 1.33)) }
        }
    }

    fileprivate func street() {
        box(V(0, -8, 0), V(2.6, 16, 2.6), .ink)
        box(V(0, 0.12, 0), V(2.86, 0.24, 2.86), .slate)
        box(V(0, 0.5, 0), V(1.9, 0.6, 1.9), .ink)
        box(V(0, 0.84, 0), V(2.06, 0.1, 2.06), .slate)
        for x: Float in [-1.22, 1.22] { box(V(x, -8, 1.3), V(0.16, 16, 0.12), .slate) }
        panes {
            box($0, V(0.38, 0.46, 0.02), .amber)
            box($0 + V(0, -0.26, 0.05), V(0.46, 0.04, 0.12), .bronze)
        }
    }

    fileprivate func pacers() {
        panes {
            let c = $0 + front * 0.018
            box(c - up * 0.1, V(0.1, 0.25, 0.006), .ink)
            box(c + up * 0.02, V(0.075, 0.03, 0.006), .ink)
            box(c + up * 0.085, V(0.068, 0.085, 0.006), .ink, turn(0.2, front))
        }
    }

    fileprivate func pavilion(lit: Bool) {
        drum(-up * 1.62, 4, 0.3, .slate, sides: 40)
        for r: Float in [3.98, 3.7] { band(-up * 1.45, r, 0.06, .brass, segments: 40) }
        // A stack of rock, deep enough to go down into the cloud.
        var dice = Dice(77)
        for i in 0..<26 {
            let r = 3.3 - Float(i) * 0.045
            let at = V(dice.value(-0.5, 0.5), -2.1 - Float(i) * 0.62, dice.value(-0.5, 0.5))
            box(at, V(r * 1.7, 0.9, r * 1.7), i % 2 == 0 ? .ink : .slate, turn(dice.value(0, tau)))
        }
        for i in 0..<10 {
            let a = tau * (Float(i) + 0.5) / 10
            let foot = radial(a) * 3.75
            box(foot + up * 0.75, V(0.3, 4.4, 0.3), .bronze, turn(a))
            box(foot + up * 2.75, V(0.5, 0.16, 0.5), .gilt, turn(a))
            rod(foot - up * 0.7, radial(a + tau / 10) * 3.75 - up * 0.7, 0.07, .brass)
        }
        drum(up * 3.1, 4.15, 0.5, .jade, sides: 40)
        band(up * 3.32, 4.2, 0.1, .gilt, segments: 40)
        lathe([(3.9, 3.35), (3.5, 4.2), (2.6, 5), (1.4, 5.5), (0.2, 5.75)], .oxidized)
        star(up * 6.3, 0.24, 0.8, .gilt)
        // Lamplight on the far wall, so whoever stands at the table reads as a silhouette.
        for i in -7..<7 {
            let p = radial(Float(i) * .pi / 14) * 3.5
            let q = radial(Float(i + 1) * .pi / 14) * 3.5
            face(q - up * 1.4, p - up * 1.4, p + up * 2.9, q + up * 2.9, lit ? .amber : .ink)
        }
        drum(V(0, -0.98, -2), 0.75, 0.84, .ink, sides: 28, top: 1.05)
        band(V(0, -0.56, -2), 1.08, 0.06, .brass, segments: 32)
        if lit { return }
        // The way out, left standing open on the table.
        ring(V(0, -0.1, -2.2), 0.4, 0.07, 0.08, .mint, segments: 32)
        box(V(0.56, -0.12, -2.4), V(0.05, 0.72, 0.36), .brass, turn(0.5))
    }

    // Archivist 07, or something built from the same drawings.
    fileprivate func machine() {
        lathe([(0.34, -1.45), (0.26, -0.95), (0.42, -0.45), (0.44, -0.2), (0.2, -0.06)], .bronze, sides: 20)
        drum(up * 0.02, 0.09, 0.16, .ink, sides: 12)
        drum(up * 0.27, 0.23, 0.36, .bronze, sides: 20)
        lathe([(0.23, 0.45), (0.16, 0.56), (0.03, 0.6)], .brass, sides: 20)
        ring(V(0, 0.28, -0.23), 0.12, 0.05, 0.06, .gilt, segments: 24)
        star(V(0, 0.28, -0.24), 0.075, 0.075, .mint, sides: 8)
        for x: Float in [-0.44, 0.44] { star(V(x, -0.26, 0), 0.13, 0.16, .brass, sides: 8) }
    }

    func cage(_ number: Int) {
        lathe([(1.02, 0), (1.02, 0.1), (0.92, 0.16), (0.92, 0.22)], .bronze)
        drum(up * 0.19, 0.93, 0.04, .slate, sides: 40)
        band(up * 0.1, 1.03, 0.03, .gilt)
        func rib(_ a: Float, _ f: Float) -> V {
            let bend = max(0, f - 0.5) * .pi
            return radial(a) * (0.9 * cos(bend)) + up * (0.2 + 2.5 * min(f, 0.5) + 0.75 * sin(bend))
        }
        for i in 0..<12 {
            let a = tau * (Float(i) + 0.5) / 12
            for k in 0..<12 { rod(rib(a, Float(k) / 12), rib(a, Float(k + 1) / 12), 0.03, .brass) }
        }
        for y: Float in [0.82, 1.45] { band(up * y, 0.91, 0.028, .gilt) }
        star(up * 2.28, 0.07, 0.17, .gilt)
        ring(up * 2.5, 0.12, 0.025, 0.025, .brass, segments: 24)
        // The little door, swung out, and one stud for each time this has been tried.
        local(V(0, 0.5, -0.94)) {
            ring(.zero, 0.2, 0.035, 0.05, .gilt, segments: 28)
            local(V(-0.2, 0, -0.02), turn(-2)) { ring(V(0.2, 0, 0), 0.17, 0.05, 0.03, .brass, segments: 28) }
        }
        for i in 0..<number {
            star(V((Float(i) - Float(number - 1) / 2) * 0.09, 0.05, -1.04), 0.025, 0.035, .flame, sides: 4)
        }
    }

    fileprivate func washing() {
        exposure = 2.5
        func sag(_ x: Float) -> Float { 0.9 - 0.45 * (1 - x * x / 16) }
        for x: Float in [-4, 4] { box(V(x, -0.7, 0), V(0.09, 3.4, 0.09), .cedar) }
        for i in -8..<8 {
            let a = Float(i) / 2
            rod(V(a, sag(a), 0), V(a + 0.5, sag(a + 0.5), 0), 0.025, .ink)
        }
        let cloth: [(x: Float, width: Float, drop: Float, finish: Finish)] = [
            (-2.9, 1.3, 1.2, .paper), (-1.4, 0.7, 0.8, .coral), (-0.4, 0.5, 0.65, .indigo), (1, 1.5, 1.3, .paper),
            (2.6, 0.7, 0.9, .amber),
        ]
        for (x, width, drop, finish) in cloth {
            box(V(x, sag(x) - drop / 2, 0), V(width, drop, 0.02), finish)
            for s: Float in [-0.38, 0.38] { box(V(x + s * width, sag(x), 0.02), V(0.04, 0.14, 0.04), .cedar) }
        }
    }

    fileprivate func wing(_ side: Float) {
        let elbow = V(side * 0.55, 0.12, -0.02)
        let tip = V(side * 1.25, 0, 0.16)
        for flip: Float in [1, -1] {
            let s: Float = flip * side > 0 ? 1 : -1
            let a = front * (0.01 - 0.15 * s)
            let b = front * (0.01 + 0.15 * s)
            let c = elbow + front * (0.015 + 0.135 * s)
            let d = elbow + front * (0.015 - 0.135 * s)
            face(a, b, c, d, .paper, 2)
            face(d, c, tip, tip, .slate, 2)
        }
    }
}

// MARK: The kitchen

private enum Kitchen {
    static let top: Float = -1.66
    static let floor: Float = -17
    static let wall: Float = -35
    static let jamb: Float = 9.5
    static let lintel: Float = 21
    static let height: Float = 40
}

extension Workshop {
    // The table is a door, laid flat. Its panels, its knob and its bare hinge plates are all here.
    fileprivate func tabletop() {
        let top = Kitchen.top
        for i in 0..<8 { box(V(0, top - 0.45, -7.9 + Float(i) * 2.25), V(42, 0.9, 2.25), .cedar) }
        for x: Float in [-10.4, 10.4] {
            for z: Float in [-8, 7] { box(V(x, top + 0.04, z), V(17, 0.16, 0.3), .leather) }
            for dx: Float in [-8.4, 8.4] { box(V(x + dx, top + 0.04, -0.5), V(0.3, 0.16, 15.3), .leather) }
        }
        local(V(19.6, top, -4.6)) {
            drum(up * 0.08, 0.95, 0.16, .bronze)
            drum(up * 0.5, 0.3, 0.8, .brass, sides: 20)
            lathe([(0.3, 0.8), (0.8, 1.05), (0.95, 1.4), (0.75, 1.75), (0.05, 1.9)], .gilt, sides: 28)
        }
        // The census. The whole street wrote at once.
        local(V(5.6, top + 0.02, -5.4), turn(-0.22)) {
            box(.zero, V(5.4, 0.03, 4), .paper)
            var dice = Dice(3000)
            for row in 0..<15 {
                for column in 0..<3 {
                    let width = dice.value(0.7, 1.4)
                    let x = -1.7 + Float(column) * 1.75 - (1.4 - width) / 2
                    box(
                        V(x, 0.02, -1.72 + Float(row) * 0.245), V(width, 0.012, 0.06),
                        row % 5 == column ? .indigo : .ink)
                }
            }
        }
        rod(V(8.9, top + 0.2, -7.2), V(12.2, top + 0.2, -5.6), 0.32, .coral)
        rod(V(8.5, top + 0.2, -7.4), V(8.9, top + 0.2, -7.2), 0.18, .paper)
    }

    // A cup, put down in a hurry.
    fileprivate func cup() {
        local(V(-4.6, Kitchen.top, -7)) {
            lathe([(0.6, 0), (0.62, 0.1), (0.88, 0.9), (0.95, 1.35)], .paper, sides: 32)
            drum(up * 1.16, 0.88, 0.02, .leather)
            band(up * 1.35, 0.95, 0.07, .indigo, segments: 40)
            ring(V(1.08, 0.75, 0), 0.32, 0.1, 0.1, .paper, segments: 24, start: -1.7, sweep: 3.4)
        }
    }

    fileprivate func walls() {
        let (z, jamb, lintel, floor) = (Kitchen.wall, Kitchen.jamb, Kitchen.lintel, Kitchen.floor)
        for side: Float in [-1, 1] {
            box(V(side * (jamb + 0.7), (floor + lintel) / 2, z + 0.4), V(1.8, lintel - floor, 1.4), .jade)
            // The curtain that had been the night.
            for i in 0..<6 {
                let x = side * (jamb + 0.4 + Float(i) * 1.15)
                let fold = 0.35 * Float(i % 2)
                drum(V(x, 3.4, z + 2.1 + fold), 0.75, 38, .indigo, sides: 12)
                for k in 0..<9 {
                    let y = -11 + Float(k) * 3.7 + 1.3 * Float(i % 3)
                    star(V(x, y, z + 2.9 + fold), 0.1, 0.16, .gilt, sides: 4)
                }
            }
        }
        box(V(0, lintel + 0.7, z + 0.4), V(2 * jamb + 3.2, 1.8, 1.4), .jade)
        rod(V(-17, 22.7, z + 2.3), V(17, 22.7, z + 2.3), 0.35, .brass)
        // Bare hinges. The door is under your feet.
        for y: Float in [-9, 2, 14] {
            box(V(-jamb + 0.24, y, z + 0.9), V(0.1, 2.6, 0.9), .brass)
            rod(V(-jamb + 0.35, y - 1.5, z + 1.25), V(-jamb + 0.35, y + 1.5, z + 1.25), 0.26, .gilt)
        }
        for i in 0..<18 { box(V(-51 + Float(i) * 6, floor - 0.5, 6), V(5.9, 1, 84), .leather) }
        for i in 0..<9 { box(V(-48 + Float(i) * 12, Kitchen.height, 6), V(2.4, 2.6, 84), .cedar) }
        // Six earlier archives.
        box(V(31.4, 4.6, z + 3.4), V(33.5, 0.7, 6.4), .cedar)
        for x: Float in [17, 31, 45] { box(V(x, 3.2, z + 2), V(0.7, 2.8, 3.6), .leather) }
        for i in 0..<6 {
            local(V(17.4 + Float(i) * 5.55, 4.95, z + 3.6), turn(.pi - 0.62), 2.35) { cage(i + 1) }
        }
        // A chair, pushed back.
        local(V(-24, 0, 1), turn(.pi / 2 + 0.35)) {
            for x: Float in [-4, 4] { rod(V(x, floor, 0), V(x * 1.08, 7.4, 1.6), 0.7, .leather) }
            for y: Float in [1, 4, 6.6] { box(V(0, y, 1.1), V(8.4, 1.3, 0.35), .cedar) }
        }
        for i in 0..<4 {
            let x = -9 + 18 * Float(i % 2)
            let z = -6 + 12 * Float(i / 2)
            rod(V(x, floor, z), V(x, -2.5, z) + dial(tau * Float(i) / 4) * 0.4, 1, .leather)
        }
    }

    // Sprigged wallpaper, brightest around the doorway. One repeat covers nine meters.
    fileprivate func paper(_ width: Float, _ tall: Float, at: V, _ spin: Float = 0) {
        local(at, turn(spin)) {
            let x = right * width / 2
            let y = up * tall / 2
            raw(point(-x - y), point(x - y), point(x + y), point(-x + y), .zero, UV(width, tall) / 9)
        }
    }

    // A stretch of the morning painting, which covers 96 by 48 meters with its horizon at eye level.
    fileprivate func view(_ width: Float, _ low: Float, _ high: Float, scale: Float = 1) {
        let u = width / (192 * scale)
        let v = 48 * scale
        raw(
            V(-width / 2, low, 0), V(width / 2, low, 0), V(width / 2, high, 0), V(-width / 2, high, 0),
            UV(0.5 - u, 0.5 + low / v), UV(0.5 + u, 0.5 + high / v))
    }

    // The same stretch of sky the horizon paints, hung nearer. Whatever passes behind it is hidden.
    fileprivate func night(from near: Float, to far: Float, distance: Float) {
        func sample(_ x: Float, _ y: Float) -> UV {
            let r = simd_length(UV(x, distance))
            let h = y * 45 / r
            // Hung behind the player and mirrored, so left and right trade places.
            return UV(0.5 - atan2(x, distance) / .pi, h < 18 ? (h + 30) * 0.85 / 48 : 0.85 + (h - 18) * 0.15 / 48)
        }
        let rows: [Float] = [-8, 0, 8, 16, 17.2, 26, 38]
        for i in 0..<8 {
            let a = near + (far - near) * Float(i) / 8
            let b = near + (far - near) * Float(i + 1) / 8
            for (y, z) in zip(rows, rows.dropFirst()) {
                let start = UInt32(mesh.positions.count)
                for (x, h) in [(a, y), (b, y), (b, z), (a, z)] {
                    mesh.positions.append(V(x, h, 0))
                    mesh.uv.append(sample(x, h))
                }
                mesh.triangles += [0, 1, 2, 0, 2, 3].map { start + $0 }
            }
        }
    }
}

// MARK: Scene

@MainActor
final class Outside {
    let root = Entity()
    let spill = Entity()  // Light that falls inside the room, so it scales with the room.
    let chapter: Chapter
    private(set) var triangles = 0
    private(set) var draws = 0
    var glass = false  // Whether the player is holding the reading glass up.
    private let palette: Palette
    private let twin: Twin?
    private var echo: Echo
    private var time: Double = 0
    private var pacer: Entity?
    private var double: (object: Entity, glow: Entity, arm: Entity, glass: Entity, water: Entity)?
    private var gulls = [(body: Entity, wings: [Entity], depth: Float)]()
    private var steam = [Entity]()
    private var plume = (at: V.zero, size: Float(1), rise: Float(1))
    private var laundry: Entity?

    // The color of cloud with this room's light in it.
    private static let haze: [V] = [
        V(0.2, 0.62, 0.6), V(0.13, 0.57, 0.66), V(0.24, 0.48, 0.56), V(0.26, 0.36, 0.28), V(0.18, 0.58, 0.6),
        V(0.18, 0.58, 0.6),
    ]

    init(palette: Palette, chapter: Chapter) async throws {
        self.palette = palette
        self.chapter = chapter
        twin = Twin.of(chapter)
        echo = Echo(delay: twin?.delay ?? 0)
        root.name = "outside"
        if chapter == .escaped {
            try await kitchen()
        } else {
            if chapter == .scriptorium { try addStreet() }
            if chapter.rawValue >= Chapter.cistern.rawValue { try addMountain() }
            if let twin { try addTwin(twin) }
            let gap = Curtain.gap(chapter)
            if gap > 0 { try await addCurtain(gap) }
        }
        pose()
    }

    // `smooth` samples only the middle of each finish, for curves and for things too big to show worn edges.
    @discardableResult
    private func add(
        _ material: any Material, to parent: Entity? = nil, smooth: Float = 1, _ build: (Workshop) -> Void
    ) throws -> ModelEntity {
        let w = Workshop()
        build(w)
        let model = ModelEntity(mesh: try w.mesh.resource(smooth: smooth), materials: [material])
        (parent ?? root).addChild(model)
        triangles += w.mesh.triangles.count / 3
        draws += 1
        return model
    }

    private func hazed(_ amount: Float, _ low: Float, _ high: Float, light: Float = 1) -> any Material {
        palette.hazed(Self.haze[chapter.rawValue], amount: amount, low: low, high: high, light: light)
    }

    private func glow(_ tint: V, size: Float, opacity: Float, to parent: Entity) throws -> ModelEntity {
        let sprite = palette.sprite(palette.tinted(palette.halo, color: tint, opacity: 1))
        sprite.scale = V(repeating: size)
        sprite.components.set(OpacityComponent(opacity: opacity))
        parent.addChild(sprite)
        draws += 1
        return sprite
    }

    private func addStreet() throws {
        let block = Entity()
        block.position = bearing(Street.degrees, Street.distance, Street.top)
        block.orientation = turn(-Street.degrees * .pi / 180)
        root.addChild(block)
        let material = hazed(0.12, -15, -5)
        try add(material, to: block) { $0.street() }
        pacer = try add(material, to: block) { $0.pacers() }
    }

    private func addMountain() throws {
        // Mostly cloud at first. Each crossing leaves less doubt about what it is.
        let haze: Float = [1, 0.2, 0.16, 0.12, 0.08][chapter.rawValue]
        let mountain = try add(hazed(haze, -0.35, 0.45, light: 0.42), smooth: 0.06) { $0.kettle() }
        mountain.position = bearing(Kettle.degrees, Kettle.distance, Kettle.base)
        mountain.scale = V(repeating: Kettle.scale)
        mountain.orientation = turn(-Kettle.degrees * .pi / 180 + .pi)
        let spout = mountain.transform.matrix * SIMD4(1.6, 1.25, 0, 1)
        try addSteam(V(spout.x, spout.y, spout.z), size: 6, rise: 19, tint: Self.haze[chapter.rawValue])
    }

    private func addSteam(_ at: V, size: Float, rise: Float, tint: V) throws {
        plume = (at, size, rise)
        let pale = pow(pow(tint, V(repeating: 2.2)) * 0.4 + 0.6, V(repeating: 1 / 2.2))
        for _ in 0..<9 { steam.append(try glow(pale, size: size, opacity: 0.3, to: root)) }
    }

    private func addTwin(_ twin: Twin) throws {
        let group = Entity()
        group.position = twin.at
        group.scale = V(repeating: twin.scale)
        group.orientation = turn(.pi - twin.degrees * .pi / 180)  // It faces this window.
        root.addChild(group)
        let haze: Float = [0.4, 0.32, 0.22, 0.1, 0.35][chapter.rawValue]
        try add(hazed(haze, -9, -2), to: group) { $0.pavilion(lit: twin.lit) }
        guard twin.lit else { return }
        let near = hazed(haze * 0.5, -9, -2)
        try add(near, to: group) { $0.machine() }
        let object = try add(near, to: group) { $0.star(.zero, 0.2, 0.32, .flame) }
        let arm = try add(near, to: group) { $0.box(front * 0.5, V(0.12, 0.12, 1), .brass) }
        let glass = try add(near, to: group) {
            $0.ring(.zero, 0.2, 0.05, 0.05, .gilt, segments: 32)
            $0.rod(-up * 0.22, -up * 0.6, 0.06, .brass)
        }
        glass.position = V(0, 0.28, -0.75)
        let water = try add(near, to: group) { $0.drum(.zero, 3.6, 0.08, .sea, sides: 40) }
        water.position.y = -0.95
        let glow = try glow(V(1, 0.722, 0.302), size: 2.4, opacity: 0.75, to: group)
        double = (object, glow, arm, glass, water)
    }

    private func addCurtain(_ gap: Float) async throws {
        let group = Entity()
        group.position = V(0, 0, Curtain.distance)
        group.orientation = turn(.pi)
        root.addChild(group)
        let day = palette.tinted(try await Painting.morning.texture(), color: V(1, 1, 1))
        let cloth = palette.tinted(try await Painting.drapery.texture(), color: V(1, 1, 1), opacity: 1)
        try add(day, to: group) { $0.view(gap, -4.4, 34, scale: 0.8) }
        for side: Float in [-1, 1] {
            let sky = try add(palette.material(for: .sky, in: chapter), to: group) {
                $0.night(from: side * gap / 2, to: side * (gap / 2 + 16), distance: Curtain.distance - 0.7)
            }
            sky.position.z = 0.7
            let fold = try add(cloth, to: group) {
                $0.raw(
                    V(-2.25, -2.6, 0), V(2.25, -2.6, 0), V(2.25, 34, 0), V(-2.25, 34, 0), .zero, UV(repeating: 1))
            }
            fold.position = V(side * (gap / 2 + 2.05), 0, 0.9)
            fold.scale.x = side
        }
        if chapter.rawValue >= Chapter.confluence.rawValue { try addGulls(to: group, size: 1.5, depth: 0.4) }
        if chapter == .table {
            let line = try add(palette.sunlit(1.6), to: group, smooth: 0.1) { $0.washing() }
            line.position = V(0.3, 0.9, 0.2)
            line.scale = V(repeating: 0.85)
            laundry = line
        }
        try await addSpill(gap)
    }

    // Daylight on the floor and across the table. It's the only light in the room with no lamp.
    private func addSpill(_ gap: Float) async throws {
        let light = palette.tinted(try await Painting.daylight.texture(), color: V(0.863, 0.937, 1), opacity: 0.34)
        // The gap is dead behind, so the blade runs straight at the player and over the table.
        let half = 1.6 * (0.05 + gap * 0.035)
        let strips: [(y: Float, near: Float, far: Float, bright: Float, dim: Float)] = [
            (-1.438, 4.95, -0.35, 1, 0.7), (-0.553, -0.8, -3.2, 0.8, 0),
        ]
        for s in strips {
            try add(light, to: spill) {
                $0.raw(
                    V(-half, s.y, s.near), V(half, s.y, s.near), V(half, s.y, s.far), V(-half, s.y, s.far),
                    UV(0, s.bright), UV(1, s.dim))
            }
        }
    }

    private func addGulls(to parent: Entity, size: Float, depth: Float) throws {
        let feathers = palette.sunlit(1.5)
        for i in 0..<3 {
            let body = Entity()
            let trunk = try add(feathers, to: body) { $0.star(.zero, 0.09, 0.32, .paper) }
            trunk.orientation = turn(.pi / 2, right)
            let wings = try [Float(-1), 1].map { side in try add(feathers, to: body) { $0.wing(side) } }
            body.scale = V(repeating: size * (1 - 0.22 * Float(i)))
            parent.addChild(body)
            gulls.append((body, wings, depth - 0.1 * Float(i)))
        }
    }

    // MARK: Beyond the last door

    private func kitchen() async throws {
        let solid = palette.sunlit(1.75)
        try add(solid, smooth: 0.3) { $0.tabletop() }
        try add(solid, smooth: 0.06) { $0.cup() }
        try add(solid, smooth: 0.3) { $0.walls() }
        try await hangPaper()
        let pot = try add(solid, smooth: 0.06) { $0.kettle() }
        pot.position = V(-9.2, Kitchen.top, -6.4)
        pot.scale = V(repeating: 3)
        pot.orientation = turn(0.5)
        let spout = pot.transform.matrix * SIMD4(1.6, 1.2, 0, 1)
        try addSteam(V(spout.x, spout.y, spout.z), size: 1.5, rise: 7, tint: V(0.95, 0.95, 0.92))

        // Where you came from. The night is still going on in there.
        let home = Entity()
        home.position = V(0, Kitchen.top, 5.4)
        home.scale = V(repeating: 2.5)
        root.addChild(home)
        try add(solid, to: home) { $0.cage(7) }
        try add(palette.tinted(palette.sky, color: V(1, 1, 1)), to: home) { w in
            for i in 0..<48 {
                let a = radial(tau * Float(i) / 48)
                let b = radial(tau * Float(i + 1) / 48)
                w.raw(
                    a * 0.84 + up * 0.21, b * 0.84 + up * 0.21, b * 0.8 + up * 1.45, a * 0.8 + up * 1.45,
                    UV(Float(i) / 48, 0), UV(Float(i + 1) / 48, 1))
            }
        }
        let dome = ModelEntity(
            mesh: .generateSphere(radius: 0.8), materials: [palette.plain(V(0.027, 0.094, 0.173))])
        dome.position.y = 1.45
        dome.scale.y = 0.9
        home.addChild(dome)

        let day = palette.tinted(try await Painting.morning.texture(), color: V(1, 1, 1))
        try add(day) { $0.view(192, -34, 48, scale: 2) }.position.z = -76
        let line = try add(solid, smooth: 0.1) { $0.washing() }
        line.position = V(-3.6, -3.4, -58)
        line.scale = V(repeating: 1.9)
        laundry = line
        let sky = Entity()
        sky.position.z = -56
        root.addChild(sky)
        try addGulls(to: sky, size: 1.25, depth: 0)
    }

    private func hangPaper() async throws {
        let (z, jamb, lintel) = (Kitchen.wall, Kitchen.jamb, Kitchen.lintel)
        let tall = Kitchen.height - Kitchen.floor
        let middle = (Kitchen.height + Kitchen.floor) / 2
        let side = 52 - jamb
        let pattern = try await Painting.wallpaper.texture()
        func paper(_ light: Float, _ build: (Workshop) -> Void) throws {
            try add(palette.sunlit(light, pattern, warmth: 0), build)
        }
        try paper(0.8) {
            for s: Float in [-1, 1] { $0.paper(side, tall, at: V(s * (jamb + side / 2), middle, z)) }
            $0.paper(2 * jamb, Kitchen.height - lintel, at: V(0, (Kitchen.height + lintel) / 2, z))
        }
        try paper(0.92) {
            for s: Float in [-1, 1] { $0.paper(84, tall, at: V(52 * s, middle, z + 42), -s * .pi / 2) }
        }
        try paper(1) { $0.paper(104, tall, at: V(0, middle, z + 84), .pi) }
        try add(palette.plain(V(0.902, 0.863, 0.769))) {
            let y = Kitchen.height + 1
            $0.raw(
                V(-54, y, z - 2), V(54, y, z - 2), V(54, y, z + 86), V(-54, y, z + 86), .zero, UV(repeating: 1))
        }
    }

    // MARK: Motion

    // Follows the player's hands. The twin repeats them after its delay.
    func update(_ dt: Float, game: Archive, artifact: Entity?) {
        time += Double(dt)
        echo.record(
            Moment(
                time: time, at: artifact?.position ?? V(0, 0, -1.2), scale: artifact?.scale.x ?? 1, glass: glass,
                water: game.flooded))
        pose()
    }

    private func pose() {
        let t = Float(time)
        if let pacer {
            // Paces the width of the room, pausing at each end.
            let walk = simd_clamp(1.9 * sin(t * 0.42), -1, 1)
            pacer.position = V(0.12 * walk, abs(walk) < 1 ? 0.012 * abs(sin(t * 3.4)) : 0, 0)
        }
        poseTwin()
        for (i, gull) in gulls.enumerated() {
            let n = Float(i)
            let a = t * (0.23 + 0.04 * n) + n * 2.1
            gull.body.position = V(4.6 * sin(a), 5.2 + 1.7 * n + 0.8 * sin(a * 1.7), gull.depth)
            gull.body.orientation = turn(cos(a) > 0 ? -.pi / 2.6 : .pi / 2.6) * turn(0.25 * cos(a), front)
            let beat = 0.5 * sin(t * 5 + n) * max(0, sin(t * 0.6 + n)) + 0.12
            gull.wings[0].orientation = turn(-beat, front)
            gull.wings[1].orientation = turn(beat, front)
        }
        for (i, puff) in steam.enumerated() {
            let n = Float(i)
            let f = (t * 0.045 + n / Float(steam.count)).truncatingRemainder(dividingBy: 1)
            let sway = sin(f * 5 + n) * plume.size * 0.22
            puff.position = plume.at + V(sway + f * plume.size * 0.4, f * plume.rise, 0)
            puff.orientation = facing(from: puff.position, to: .zero)
            puff.scale = V(repeating: plume.size * (0.35 + 1.3 * f))
            puff.components.set(OpacityComponent(opacity: 0.6 * sin(.pi * min(1, f * 1.05))))
        }
        laundry?.orientation = turn(0.09 * sin(t * 1.1) + 0.04 * sin(t * 2.3), right)
    }

    private func poseTwin() {
        guard let double, let twin else { return }
        let moment = echo.replay
        let seen = moment?.at ?? V(-0.635, -0.1, -1.58)
        // Across the fold left and right agree with yours, as in a mirror. Wide gestures carry further.
        let p = V(-1.5 * seen.x, 0.15 + 1.4 * seen.y, min(-1, seen.z * 0.95))
        double.object.position = p
        double.object.scale = V(repeating: 0.6 + 0.6 * (moment?.scale ?? 1))
        double.glow.position = p
        double.glow.orientation = facing(from: p, to: V(0, 0, -simd_length(twin.at) / twin.scale))
        let shoulder = V(p.x < 0 ? -0.44 : 0.44, -0.28, 0)
        double.arm.position = shoulder
        double.arm.orientation = Rotation(from: front, to: simd_normalize(p - shoulder))
        double.arm.scale = V(1, 1, simd_distance(p, shoulder))
        double.glass.isEnabled = moment?.glass ?? false
        double.water.isEnabled = moment?.water ?? false
    }
}
