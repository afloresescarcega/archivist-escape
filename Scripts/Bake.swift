// Offline diffuse and shadow baker. Run Scripts/bake.sh from a Mac.
import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers
import simd

private let side = Illumination.dimension
private let disk = side / 2
private let swatches: [V] = [
    [12, 26, 31], [26, 55, 60], [32, 99, 97], [59, 133, 123],
    [113, 72, 43], [198, 143, 76], [242, 195, 119], [220, 197, 151],
    [123, 52, 39], [46, 59, 82], [55, 146, 158], [84, 56, 49],
    [255, 158, 44], [255, 233, 166], [109, 250, 222], [250, 104, 83],
]

// Two-sided shadow casters. A flat, threaded tree avoids allocating a traversal stack per ray.
private struct Triangle {
    let a: V
    let ab: V
    let ac: V
    let center: V
    let low: V
    let high: V

    init(_ a: V, _ b: V, _ c: V) {
        self.a = a
        ab = b - a
        ac = c - a
        low = simd_min(a, simd_min(b, c))
        high = simd_max(a, simd_max(b, c))
        center = (low + high) * 0.5
    }

    func hits(_ start: V, _ ray: V, _ limit: Float) -> Bool {
        let p = simd_cross(ray, ac)
        let inv = 1 / simd_dot(ab, p)
        let delta = start - a
        let u = simd_dot(delta, p) * inv
        guard u >= 0, u <= 1 else { return false }
        let q = simd_cross(delta, ab)
        let v = simd_dot(ray, q) * inv
        guard v >= 0, u + v <= 1 else { return false }
        let t = simd_dot(ac, q) * inv
        return t > 0.0003 && t < limit
    }
}

private struct Occlusion {
    struct Node {
        let low: V
        let high: V
        var skip = 0
        var leaves = 0..<0
    }
    private var nodes = [Node]()
    private var mesh: [Triangle]

    init(_ mesh: [Triangle]) {
        self.mesh = mesh
        split(mesh.indices)
    }

    private mutating func split(_ range: Range<Int>) {
        var lo = mesh[range.lowerBound].low
        var hi = mesh[range.lowerBound].high
        for i in range {
            lo = simd_min(lo, mesh[i].low)
            hi = simd_max(hi, mesh[i].high)
        }
        let key = nodes.count
        nodes.append(Node(low: lo - 0.0001, high: hi + 0.0001))
        if range.count <= 6 {
            nodes[key].leaves = range
        } else {
            let extent = hi - lo
            let axis = extent.x >= extent.y && extent.x >= extent.z ? 0 : (extent.y > extent.z ? 1 : 2)
            let mid = (lo[axis] + hi[axis]) / 2
            var pivot = mesh[range].partition { $0.center[axis] > mid }
            if pivot == range.lowerBound || pivot == range.upperBound { pivot = range.lowerBound + range.count / 2 }
            split(range.lowerBound..<pivot)
            split(pivot..<range.upperBound)
        }
        nodes[key].skip = nodes.count
    }

    func blocked(_ start: V, _ ray: V, _ limit: Float) -> Bool {
        let inv = 1 / (ray + 0.00000001)
        var index = 0
        while index < nodes.count {
            let node = nodes[index]
            let a = (node.low - start) * inv
            let b = (node.high - start) * inv
            if max(simd_reduce_max(simd_min(a, b)), 0) > min(simd_reduce_min(simd_max(a, b)), limit) {
                index = node.skip
                continue
            }
            for j in node.leaves where mesh[j].hits(start, ray, limit) { return true }
            index += 1
        }
        return false
    }
}

private struct Chart {
    let a: V, b: V, c: V, d: V
    let normal: V
    let finish: Int
    let base: Float
    let plane: Bool
    var x = 0, y = 0
    var width = 1, height = 1

    init(_ layer: Layer, _ i: Int) {
        let mesh = layer.mesh
        a = mesh.positions[i]
        b = mesh.positions[i + 1]
        c = mesh.positions[i + 2]
        d = mesh.positions[i + 3]
        normal = simd_normalize(simd_cross(c - a, d - b))
        finish = 15 - Int(mesh.uv[i].y * 16)
        base = Float(Int(mesh.uv[i].x * 8)) / 7
        plane = false
        let distance = simd_length((a + b + c + d) * 0.25)
        let facing = simd_dot(normal, -a)
        guard facing > -0.36 || layer.part == .model else { return }
        let density = layer.part == .model ? 480 : min(188, 222 / max(1, distance))
        let w = max(simd_distance(a, b), simd_distance(c, d))
        let h = max(simd_distance(a, d), simd_distance(b, c))
        // Fine wire and the hidden caps of stacked drums need only a few samples.
        let thin = max(w, h) > 0.001 && min(w, h) / max(w, h) < 0.08
        let cap = c == d
        let extent = cap ? 5 : thin ? 13 : 52
        width = min(extent, max(1, Int(w * density + 0.5)))
        height = min(extent, max(1, Int(h * density + 0.5)))
    }

    init(center: V, radius: Float, offset: Int) {
        a = center + V(-radius, 0, -radius)
        b = center + V(radius, 0, -radius)
        c = center + V(radius, 0, radius)
        d = center + V(-radius, 0, radius)
        normal = up
        finish = Finish.slate.rawValue
        base = 0.73
        plane = true
        x = offset + 1
        y = 1
        width = disk - 2
        height = disk - 2
    }

    func uv(_ u: Float, _ v: Float) -> [UInt16] {
        let s = 2 * x + 1 + Int(round(2 * u * Float(width - 1)))
        let t = 2 * y + 1 + Int(round(2 * v * Float(height - 1)))
        return [UInt16(s), UInt16(side * 2 - t)]
    }
}

private struct Sheet {
    var charts = [
        Chart(center: V(0, -1.46, 0), radius: 5.96, offset: 0),
        Chart(center: Layout.table, radius: 1.25, offset: disk),
    ]
    var faces = [[Int]]()
    var shadowCasters = [Triangle]()

    init(_ layers: [Layer]) {
        for layer in layers {
            var indices = [Int]()
            let p = layer.mesh.positions
            precondition(layer.position == .zero && p.count % 4 == 0)
            for i in stride(from: 0, to: p.count, by: 4) {
                let chart = Chart(layer, i)
                if chart.finish < 12 && chart.normal.x.isFinite {
                    let area = simd_length(simd_cross(chart.c - chart.a, chart.d - chart.b))
                    if area > 0.00016 {
                        shadowCasters.append(Triangle(chart.a, chart.b, chart.c))
                        if chart.c != chart.d { shadowCasters.append(Triangle(chart.a, chart.c, chart.d)) }
                    }
                }
                if chart.c == chart.d && chart.normal.y > 0.99 && chart.finish == Finish.slate.rawValue
                    && simd_distance(chart.c, V(0, -1.46, 0)) < 0.0001
                {
                    indices.append(0)
                } else if chart.c == chart.d && chart.normal.y > 0.99 && chart.finish == Finish.slate.rawValue
                    && simd_distance(chart.c, Layout.table) < 0.0001
                {
                    indices.append(1)
                } else {
                    indices.append(charts.count)
                    charts.append(chart)
                }
            }
            faces.append(indices)
        }
        precondition(faces.joined().contains(0) && faces.joined().contains(1))
        pack()
    }

    // Pack equal-height strips, preserving the face order in the UV file.
    private mutating func pack() {
        let indices = (2..<charts.count).sorted { charts[$0].height > charts[$1].height }
        for percent in stride(from: 100, through: 10, by: -5) {
            var x = 0
            var y = disk
            var row = 0
            for i in indices {
                let w = max(1, charts[i].width * percent / 100)
                let h = max(1, charts[i].height * percent / 100)
                if x + w + 2 > side {
                    x = 0
                    y += row
                    row = 0
                }
                charts[i].x = x + 1
                charts[i].y = y + 1
                row = max(row, h + 2)
                x += w + 2
            }
            if y + row <= side {
                for i in indices {
                    charts[i].width = max(1, charts[i].width * percent / 100)
                    charts[i].height = max(1, charts[i].height * percent / 100)
                }
                print("\(indices.count) charts at \(percent)% density, \(shadowCasters.count) casters")
                return
            }
        }
        preconditionFailure("Atlas overflow")
    }

    func coordinates(_ layers: [Layer]) throws -> Data {
        var words = [UInt16]()
        for (ids, layer) in zip(faces, layers) {
            words.append(UInt16(truncatingIfNeeded: ids.count * 4))
            words.append(UInt16((ids.count * 4) >> 16))
            for (i, id) in ids.enumerated() {
                let c = charts[id]
                if c.plane {
                    for vertex in layer.mesh.positions[(4 * i)..<(4 * i + 4)] {
                        let p = (vertex - c.a) / (c.c.x - c.a.x)
                        words += c.uv(p.x, p.z)
                    }
                } else {
                    words += c.uv(0, 0) + c.uv(1, 0) + c.uv(1, 1) + c.uv(0, 1)
                }
            }
        }
        let data = words.withUnsafeBytes { Data($0) }
        return try (data as NSData).compressed(using: .lzfse) as Data
    }
}

private struct Light {
    let position: V
    let color: V
    let range: Float
    let radius: Float

    init(_ position: V, _ color: V, range: Float, radius: Float = 0.09) {
        self.position = position
        self.color = color
        self.range = range
        self.radius = radius
    }
}

private struct Studio {
    let sun: Illumination
    let world: Occlusion
    let lights: [Light]
    let chapter: Chapter

    init(_ chapter: Chapter, _ sheet: Sheet) {
        self.chapter = chapter
        sun = Illumination(chapter)
        world = Occlusion(sheet.shadowCasters)
        let gold = V(1, 0.44, 0.11)
        let tide = V(0.05, 0.91, 0.81)
        var sources = [Light]()
        for i in 0..<12 {
            let angle = tau * (Float(i) + 0.5) / 12
            let p = turn(angle).act(V(0, 0.42, -4.92))
            sources.append(Light(p, gold * 3.2, range: 2.68, radius: 0.28))
        }
        for sign: Float in [-1, 1] {
            sources.append(Light(Layout.table + V(sign * 1.01, 0.52, -0.34), gold * 6.1, range: 1.54))
            if chapter.isRoom {
                sources.append(Light(Layout.arch + V(1.55 * sign, -0.30, 0.13), gold * 4.9, range: 2.16))
                if chapter == .scriptorium {
                    sources.append(Light(turn(sign * 0.87).act(V(0, -0.22, -3.67)), gold * 5.3, range: 2.26))
                } else {
                    let position = turn(sign * 0.87).act(V(0, 0.1, -2.67))
                    sources.append(Light(position, sun.tint * 3.6, range: 2.1, radius: 0.16))
                }
            }
        }
        if chapter.isRoom {
            sources.append(
                Light(Layout.arch + front * 0.37, (1.15 * sun.tint + V(0.77, 1.1, 1.45)) * 1.42, range: 2.52))
            sources.append(
                Light(Layout.socket(.cradle) + V(-0.19, -0.10, 0.16), gold * 2.9, range: 0.51, radius: 0.04))
            sources.append(
                Light(Layout.socket(.receiver) + V(0.19, -0.10, 0.16), tide * 2.5, range: 0.51, radius: 0.04))
            sources.append(
                Light(Layout.table + V(-0.17, 0.81, 1.47), V(0.83, 0.72, 0.50), range: 2.32, radius: 0.22))
            sources.append(Light(Layout.socket(.receiver) + up * 0.087, tide * 4.3, range: 0.78))
            if chapter != .scriptorium {
                sources.append(Light(Layout.socket(.middle) + up * 0.086, tide * 2.7, range: 0.57))
            }
        } else {
            sources.append(Light(Layout.table + V(0, 0.19, 0.315), tide * 3.7, range: 0.73))
        }
        for index in 0..<min(4, chapter.rawValue) {
            sources.append(
                Light(
                    Layout.table + Layout.bezel(index) + V(0, 0.056, 0.008), tide * 2.18, range: 0.19, radius: 0.016
                ))
        }
        lights = sources
    }

    func lighting(_ point: V, _ n: V, metal: Bool, flat: Bool, seed: Int) -> V {
        let p = point + n * (flat ? 0.001 : 0.00045)
        let eye = simd_normalize(-p)
        let reflection = simd_reflect(-eye, n)
        let across = simd_normalize(simd_cross(abs(n.y) > 0.9 ? right : up, n))
        let other = simd_cross(n, across)
        var random = Dice(seed)
        var covered: Float = 0
        var sky: Float = 0
        let rays = flat ? 26 : 12
        let angle = random.value(0, tau)
        for j in 0..<rays {
            let f = (Float(j) + 0.5) / Float(rays)
            let phi = angle + Float(j) * 2.39996
            let offset = (across * cos(phi) + other * sin(phi)) * sqrt(f)
            let distance: Float = flat ? 0.073 + 0.27 * f : 0.029 + 0.17 * f
            if world.blocked(p, n * sqrt(1 - f) + offset, distance) { covered += 1 }
            if j % 2 == 0 && simd_dot(n, sun.direction) > -0.03 {
                let path = sun.direction + offset * 0.047
                if !world.blocked(p, path, 14) { sky += 2 }
            }
        }
        let ao = 1 - 0.86 * covered / Float(rays)
        let ambient = V(0.37, 0.46, 0.58) + (n.y * 0.12 + 0.08)
        var value = ambient * ao
        // A colored bounce under the rotunda keeps the lathed bronze readable in silhouette.
        let bounce = max(0, 1 - abs(p.y + 0.46) * 2.64) * max(0, 1 - simd_distance(p, Layout.table) / 1.78)
        value += (sun.tint * 0.65 + V(0.29, 0.48, 0.55)) * (bounce * ao)
        let beam = max(0, simd_dot(n, sun.direction)) + 0.06
        let skylight = (sky / Float(rays)) * beam
        value += sun.tint * (skylight * 2.68 + 0.14 * ao)
        if metal {
            value += sun.tint * (sky / Float(rays)) * pow(max(0, simd_dot(reflection, sun.direction)), 18) * 4
        }

        for lamp in lights {
            let delta = lamp.position - p
            let distance2 = simd_length_squared(delta)
            guard distance2 < lamp.range * lamp.range else { continue }
            let distance = sqrt(distance2)
            let ray = delta / max(distance, 0.0001)
            let cosine = max(0, simd_dot(n, ray))
            let shine = metal ? pow(max(0, simd_dot(reflection, ray)), 16) * 1.45 : 0
            let falloff = max(0, 1 - distance / lamp.range)
            let weight = falloff * falloff * (0.15 + cosine + shine)
            guard weight > 0.006 else { continue }
            var visible: Float = 0
            let samples = flat ? 10 : 4
            for j in 0..<samples {
                let theta = angle + Float(j) * tau / Float(samples)
                let span = V(cos(theta), sin(theta), random.value(-0.6, 0.6)) * lamp.radius * 0.71
                let end = delta + span
                let limit = max(0, 1 - lamp.radius / max(distance, 0.01))
                if !world.blocked(p, end, limit) { visible += 1 }
            }
            let strength = 0.18 * ao + 0.82 * visible / Float(samples)
            value += lamp.color * (weight * strength)
        }
        return simd_max(value, V(repeating: 0.025))
    }

    func color(_ c: Chart, _ u: Float, _ v: Float, _ p: V, _ light: V, _ grain: Float) -> V {
        let metal = (4...6).contains(c.finish)
        var pigment = swatches[c.finish]
        let grainLine = sin(51 * u + sin(12 * v) + sin(3 * v + 1.7 * u))
        var finish = 0.99 + 0.049 * grain + 0.027 * grainLine
        if c.plane {
            let isDesk = c.x > 1
            let x = p.x * (isDesk ? 3.5 : 1)
            let y = p.z * (isDesk ? 3.5 : 1)
            let marble = sin(4 * x + 2.7 * y + sin(3.3 * y + sin(7.1 * x)) + 0.24 * sin(14 * x + 4 * y))
            let vein = pow(abs(marble), 116)
            let cloud = sin(3.2 * x - 2 * y) * sin(y * 3.7 + sin(x * 2.3))
            finish = 0.95 + 0.04 * grain + 0.056 * marble + 0.083 * cloud + 0.10 * vein
            pigment = isDesk ? V(37, 58, 64) : V(35, 68, 81)
        } else if metal {
            finish += 0.16 * sin(v * 5.5) + 0.24 * pow(abs(sin(4.2 * u + v * 0.97)), 15)
            finish *= 0.62 + 0.53 * c.base
        } else {
            finish *= 0.82 + 0.27 * c.base
        }
        if c.finish >= 12 { return pigment * finish * (0.69 + 0.4 * c.base) }
        let bounce: Float = metal ? 0.16 : (c.plane ? 0.28 : 0.12)
        let material = simd_mix(pigment, V(repeating: 78), V(repeating: bounce))
        let gleam = simd_max(V.zero, light - 0.95) * (metal ? 36 : (c.plane ? 18 : 6))
        return (material * V(sqrt(light.x), sqrt(light.y), sqrt(light.z)) + gleam) * finish
    }

    func paint(_ chart: Chart, _ tile: Range<Int>, _ pixels: UnsafeMutableBufferPointer<UInt32>) {
        let w = chart.width
        let h = chart.height
        func point(_ u: Float, _ v: Float) -> V {
            let lower = chart.a + (chart.b - chart.a) * u
            let upper = chart.d + (chart.c - chart.d) * u
            return lower + (upper - lower) * v
        }
        let metal = (4...6).contains(chart.finish)
        let stride = chart.plane ? 3 : 1
        var previous = [V]()
        var next = [V]()
        func scan(_ row: Int) -> [V] {
            let v = (Float(row) + 0.5) / Float(h)
            return (0...((w - 1 + stride - 1) / stride)).map { col in
                let x = min(w - 1, col * stride)
                let u = (Float(x) + 0.5) / Float(w)
                if chart.finish >= 12 || !chart.normal.x.isFinite { return V(repeating: 1) }
                if chart.plane && simd_length_squared(UV(u - 0.5, v - 0.5)) > 0.26 { return V.zero }
                return lighting(
                    point(u, v), chart.normal, metal: metal, flat: chart.plane,
                    seed: (chart.x + x) * 7651 + row + chart.y)
            }
        }
        for j in tile {
            if j % stride == 0 {
                previous = next.isEmpty ? scan(j) : next
                next = stride == 1 || j + stride >= h ? [] : scan(j + stride)
            }
            let v = (Float(j) + 0.5) / Float(h)
            let row = (chart.y + j) * side + chart.x
            var rand = Dice(row)
            func sample(_ i: Int) -> V {
                let base = previous[i]
                return next.isEmpty ? base : base + (next[i] - base) * (Float(j % stride) / Float(stride))
            }
            for i in 0..<w {
                let u = (Float(i) + 0.5) / Float(w)
                if chart.plane && simd_length_squared(UV(u - 0.5, v - 0.5)) > 0.256 { continue }
                let k = i / stride
                var light = sample(k)
                if i % stride != 0 {
                    light += (sample(k + 1) - light) * (Float(i % stride) / Float(stride))
                }
                let value = color(chart, u, v, point(u, v), light, rand.value(-1, 1))
                let rgb = SIMD3<UInt32>(clamping: SIMD3<Int>(value))
                let pixel = min(255, rgb.x) | (min(255, rgb.y) << 8) | (min(255, rgb.z) << 16) | 0xff00_0000
                pixels[row + i] = pixel
                if i == 0 { pixels[row - 1] = pixel }
                if i == w - 1 { pixels[row + w] = pixel }
            }
            if j == 0 || j == h - 1 {
                for i in -1...w {
                    if j == 0 { pixels[row + i - side] = pixels[row + i] }
                    if j == h - 1 { pixels[row + i + side] = pixels[row + i] }
                }
            }
        }
    }
}

@main
struct Bake {
    static func main() throws {
        let directory = URL(fileURLWithPath: "Game/Resources")
        for chapter in Chapter.allCases where chapter != .escaped {
            if CommandLine.arguments.count > 1 && !CommandLine.arguments.contains(String(chapter.rawValue)) {
                continue
            }
            let start = Date()
            let layers = Blueprint(Archive(chapter: chapter)).layers.filter { $0.part.receivesLightmap }
            let sheet = Sheet(layers)
            let studio = Studio(chapter, sheet)
            let name = Illumination.name(chapter)
            let data = try sheet.coordinates(layers)
            var rebound = layers
            let verified = try Illumination.applyUVs(data, to: &rebound)
            precondition(verified)
            var pixels = [UInt32](repeating: 0xff1e_190e, count: side * side)
            let tiles = sheet.charts.flatMap { chart -> [(Chart, Range<Int>)] in
                stride(from: 0, to: chart.height, by: 24).map { (chart, $0..<min(chart.height, $0 + 24)) }
            }
            pixels.withUnsafeMutableBufferPointer { storage in
                // Disjoint chart interiors and borders. Split large disks only along sample rows.
                nonisolated(unsafe) let output = storage
                DispatchQueue.concurrentPerform(iterations: tiles.count) { i in
                    let tile = tiles[i]
                    studio.paint(tile.0, tile.1, output)
                }
            }
            let bytes = pixels.withUnsafeBytes { Data($0) }
            let image = CGImage(
                width: side, height: side, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: side * 4,
                space: CGColorSpace(name: CGColorSpace.sRGB)!,
                bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.noneSkipLast.rawValue),
                provider: CGDataProvider(data: bytes as CFData)!, decode: nil, shouldInterpolate: true,
                intent: .defaultIntent)!
            let url = directory.appendingPathComponent(name)
            let destination = CGImageDestinationCreateWithURL(
                url.appendingPathExtension("png") as CFURL,
                UTType.png.identifier as CFString, 1, nil)!
            CGImageDestinationAddImage(destination, image, nil)
            precondition(CGImageDestinationFinalize(destination))
            try data.write(to: url.appendingPathExtension("uvmap"))
            print("\(chapter) in \(Int(-start.timeIntervalSinceNow))s")
        }
    }
}
