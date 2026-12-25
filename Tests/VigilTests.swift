import Testing
import simd

@testable import ArchiveCore

private func look(_ vigil: inout Vigil, _ chapter: Chapter, _ at: V, seconds: Float) -> [String] {
    (0..<Int(seconds / 0.05)).compactMap { _ in vigil.study(chapter, eye: .zero, direction: at, dt: 0.05)?.id }
}

@Test(arguments: Chapter.allCases)
func everyPlaceHasSomethingOutsideIt(chapter: Chapter) {
    #expect(Sighting.in(chapter).count >= 2)
    #expect(Set(Sighting.all.map(\.id)).count == Sighting.all.count)
    var vigil = Vigil()
    #expect(!vigil.whisper(chapter).isEmpty)
    vigil = Vigil(seen: Sighting.in(chapter).map(\.id))
    #expect(vigil.whisper(chapter).isEmpty)
}

@Test func aSteadyLookLogsASightOnceAndAGlanceDoesNot() {
    for s in Sighting.all {
        var glance = Vigil()
        #expect(look(&glance, s.chapter, s.at, seconds: 0.8).isEmpty)
        var vigil = Vigil()
        #expect(look(&vigil, s.chapter, s.at, seconds: 5) == [s.id])
        #expect(vigil.seen == [s.id])
        // Looking away and back repeats the line without counting it twice.
        vigil.lower()
        #expect(look(&vigil, s.chapter, s.at, seconds: 5) == [s.id])
        #expect(vigil.count(in: s.chapter) == 1)
    }
}

@Test func sightsBelongToTheirRoom() throws {
    let street = try #require(Sighting.all.first { $0.id == "street" })
    var vigil = Vigil()
    #expect(!look(&vigil, .table, street.at, seconds: 3).contains("street"))
    #expect(look(&vigil, .scriptorium, [0, -1, 0], seconds: 3).isEmpty)
    #expect(Vigil(seen: ["street", "street", "elsewhere"]).seen == ["street"])
}

@Test func theTwinDrawsNearerAndAnswersSooner() throws {
    let rooms = try Chapter.allCases.filter(\.isRoom).map { try #require(Twin.of($0)) }
    for (far, near) in zip(rooms, rooms.dropFirst()) {
        #expect(simd_length(near.at) < simd_length(far.at) && near.delay < far.delay)
    }
    #expect(Twin.of(.table)?.lit == false)
}

@Test func anEchoRepeatsWhatHappenedItsDelayAgo() throws {
    func echo(_ delay: Double) throws -> Float {
        var echo = Echo(delay: delay)
        for i in 0...40 {
            echo.record(Moment(time: Double(i) / 10, at: [Float(i), 0, 0], scale: 1, glass: false, water: false))
        }
        return try #require(echo.replay).at.x
    }
    #expect(abs(try echo(1) - 30) <= 1)
    #expect(try echo(0) == 40)
}

// A clue nobody can see isn't a clue. The fixed architecture must leave each one in view.
@Test(arguments: Sighting.all.filter { $0.chapter != .escaped }.map(\.id))
func sightlinesFromTheSeat(id: String) throws {
    let s = try #require(Sighting.all.first { $0.id == id })
    let fixed: [Part] = [.hall, .installation, .desk, .model, .cradle, .middle, .receiver, .wards]
    let layers = Blueprint(Archive(chapter: s.chapter)).layers.filter {
        $0.parent == nil && fixed.contains($0.part)
    }
    let sideways = simd_normalize(simd_cross(up, s.at))
    // Sample the middle of the sight. Something thin may cross it, but not hide it.
    let clear = (0..<25).count { i in
        let r = 0.02 * (Float(i) / 25).squareRoot() * simd_length(s.at)
        let a = Float(i) * 2.39996
        let target = s.at + sideways * (r * cos(a)) + up * (r * sin(a))
        return !layers.contains { blocks($0, target, within: 0.9) }
    }
    #expect(clear > 15)
}

// Nothing solid stands between the player and a resident.
@Test(arguments: Resident.all.map(\.id))
func residentsAreInPlainView(id: Int) {
    let r = Resident.all[id]
    let sheer: [Part] = [
        .sky, .mist, .highMist, .shafts, .artifact, .accept, .reject, .clasp, .signal, .stream, .passage,
    ]
    for layer in Blueprint(Archive(chapter: r.chapter)).layers
    where layer.parent == nil && !sheer.contains(layer.part) {
        #expect(!blocks(layer, r.home, within: 1), "\(r.name) is behind the \(layer.part)")
    }
}

// Whether any triangle crosses the segment from the eye to `within` of the target.
private func blocks(_ layer: Layer, _ d: V, within: Float) -> Bool {
    let mesh = layer.mesh
    return stride(from: 0, to: mesh.triangles.count, by: 3).contains { i in
        let a = mesh.positions[Int(mesh.triangles[i])] + layer.position
        let e = mesh.positions[Int(mesh.triangles[i + 1])] + layer.position - a
        let f = mesh.positions[Int(mesh.triangles[i + 2])] + layer.position - a
        let h = simd_cross(d, f)
        let det = simd_dot(e, h)
        guard abs(det) > 1e-12 else { return false }
        let u = simd_dot(-a, h) / det
        let q = simd_cross(-a, e)
        let v = simd_dot(d, q) / det
        let t = simd_dot(f, q) / det
        return u >= 0 && v >= 0 && u + v <= 1 && t > 0.001 && t < within
    }
}
