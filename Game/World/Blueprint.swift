import Foundation
import simd

enum Part: String {
    case sky, hall, wreckage, papers, installation, desk, model, stream, outer, inner, prism, passage
    case cradle, middle, receiver, artifact, journal, mist, signal, warm, cool
    case carrier, cargo, receipt, accept, reject, clasp
    case landing, beyond, shafts, wards, highMist, ferries, embers, wheelLeft, wheelRight

    var travelsWithPlayer: Bool {
        switch self {
        case .sky, .beyond, .mist, .highMist, .wards, .ferries, .embers, .journal, .carrier, .cargo: true
        default: false
        }
    }
}

struct Layer {
    var part: Part
    var mesh: MeshData
    var position: V
    var parent: Part?
}

struct Blueprint {
    var layers = [Layer]()

    init(_ game: Archive) {
        let chapter = game.chapter
        add(.sky) { $0.horizon() }
        add(.highMist) { $0.fogBank(radius: 35, height: 7.8, thickness: 17.1, repeats: 3) }
        add(.wards) { $0.neighborhoods(chapter) }
        add(.mist) {
            $0.fogBank(radius: 11.9, height: -0.21, thickness: 4.2, repeats: 3)
            if chapter == .escaped { $0.fogBank(radius: 11.4, height: -4.4, thickness: 8.7, repeats: 3) }
        }
        add(.ferries) { $0.ferries() }
        add(.embers) { $0.liftedWindows(chapter) }
        if chapter == .escaped {
            add(.beyond) { $0.firmament() }
            add(.landing) { $0.landing() }
            add(.cargo, Layout.carrier) { w in
                w.local(.zero, Layout.carrierTilt, Layout.cargoScale) { w.vessel(4) }
            }
            return
        }
        add(.hall) { $0.rotunda() }
        add(.shafts) { $0.shafts(chapter) }
        add(.wreckage) { $0.wreckage(chapter) }
        add(.papers) { $0.flotsam(chapter) }
        let previous = min(4, chapter.rawValue)
        add(.desk) { $0.table(previous) }
        add(.carrier, Layout.carrier) { $0.carrier(previous) }
        add(.cargo, Layout.carrier) { w in
            w.local(.zero, Layout.carrierTilt, Layout.cargoScale) { w.vessel(4) }
        }
        if chapter.isRoom {
            add(.clasp) { $0.clasp() }
            add(.accept) { $0.dockingGuide(.mint) }
            add(.reject) { $0.dockingGuide(.coral) }
            add(.receipt) { $0.receipt(previous) }
            add(.installation) {
                $0.gate()
                $0.theme(chapter)
            }
            add(.outer, Layout.arch) { $0.orbit(true) }
            add(.inner, Layout.arch) { $0.orbit(false) }
            add(.prism, Layout.arch) { $0.vessel(game.completed) }
            add(.stream, Layout.arch) { $0.dataStream() }
            add(.passage, Layout.arch) { $0.passage() }
            add(.cradle) { $0.mount(.cradle, chapter: chapter) }
            if chapter != .scriptorium { add(.middle) { $0.mount(.middle, chapter: chapter) } }
            add(.receiver) { $0.mount(.receiver, chapter: chapter) }
            add(.artifact, Layout.position(game)) { $0.artifact(chapter) }
            if chapter.usesWater {
                for (part, sign) in [(Part.wheelLeft, Float(1)), (.wheelRight, Float(-1))] {
                    let angle = sign * (chapter == .cistern ? 0.87 : 1.27)
                    let pivot = turn(angle).act(V(sign * 0.29, -0.07, -3.08))
                    add(part, pivot) { $0.waterwheel() }
                }
            }
            add(.signal, Layout.socket(.middle)) {
                $0.band(up * 0.062, 0.153, 0.012, .mint)
                $0.light(up * 0.085, 0.38, warm: false)
            }
        } else {
            add(.model) { $0.miniature() }
        }
        add(.journal, Layout.journal) { $0.record() }
    }

    private mutating func add(_ part: Part, _ at: V = .zero, build: (Workshop) -> Void) {
        let w = Workshop()
        build(w)
        layers.append(Layer(part: part, mesh: w.mesh, position: at))
        for warm in [true, false] {
            let glow = Workshop()
            for lamp in w.lamps where lamp.warm == warm {
                let p = lamp.position
                let aim = simd_normalize(-p - at)
                let axis = simd_normalize(simd_cross(up, aim))
                let y = simd_cross(aim, axis) * (lamp.width / 2)
                let x = axis * (lamp.width / 2)
                let c = p + aim * (lamp.width * 0.14)
                glow.raw(c - x - y, c + x - y, c + x + y, c - x + y, .zero, UV(repeating: 1))
            }
            if !glow.mesh.positions.isEmpty {
                layers.append(Layer(part: warm ? .warm : .cool, mesh: glow.mesh, position: .zero, parent: part))
            }
        }
    }
}
