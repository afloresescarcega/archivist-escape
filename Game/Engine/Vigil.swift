import Foundation
import simd

// What can be seen outside. Nothing in the game explains these sights. The archivist only
// writes down what is there, and the player is left to work out where "there" is.

// A point `distance` away, `degrees` to the right of straight ahead.
func bearing(_ degrees: Float, _ distance: Float, _ height: Float) -> V {
    let a = degrees * .pi / 180
    return V(distance * sin(a), height, -distance * cos(a))
}

// The other archive. It comes nearer with every crossing, and answers sooner.
struct Twin {
    let at: V
    let degrees: Float
    let scale: Float
    let delay: Double
    var lit = true

    private init(
        _ degrees: Float, _ distance: Float, _ height: Float, _ scale: Float, _ delay: Double, lit: Bool = true
    ) {
        at = bearing(degrees, distance, height)
        self.degrees = degrees
        self.scale = scale
        self.delay = delay
        self.lit = lit
    }

    static func of(_ chapter: Chapter) -> Twin? {
        switch chapter {
        case .scriptorium: Twin(-36, 36, 4.6, 0.55, 2.6)
        case .cistern: Twin(-30, 33, 4.2, 0.66, 1.9)
        case .meridian: Twin(-27.5, 30, 4, 0.8, 1.1)
        case .confluence: Twin(-26.5, 27, 3.8, 1, 0)
        case .table: Twin(-29, 27, 3.8, 1, 0, lit: false)
        case .escaped: nil
        }
    }
}

enum Street {
    static let degrees: Float = -27
    static let distance: Float = 23
    static let top: Float = 5.4
}

enum Kettle {
    static let degrees: Float = 28.5
    static let distance: Float = 36
    static let base: Float = -1.9
    static let scale: Float = 4.9
}

enum Curtain {
    static let distance: Float = 42

    // How far the night has been drawn back, in meters, directly behind the player.
    static func gap(_ chapter: Chapter) -> Float {
        switch chapter {
        case .meridian: 1.7
        case .confluence: 4.4
        case .table: 8
        default: 0
        }
    }
}

struct Sighting: Identifiable {
    enum Subject { case street, twin, kettle, curtain, shelf, morning }

    let id: String
    let chapter: Chapter
    let subject: Subject
    let at: V  // Where to look, in the player's space.
    let spread: Float  // How far off center still counts, in radians.
    let line: String

    // Where the handle meets the shoulder, clear of the lift basin's post.
    private static let handle = bearing(
        Kettle.degrees + 3.2, Kettle.distance, Kettle.base + 1.35 * Kettle.scale)
    // Behind the player: the hem of the night, then what shows as it opens.
    private static func behind(_ height: Float) -> V { V(0, height, Curtain.distance) }

    static let all: [Sighting] = [
        Sighting(
            id: "street", chapter: .scriptorium, subject: .street,
            at: bearing(Street.degrees, Street.distance, 2.6), spread: 0.055,
            line: "Forty windows lit. The same person paces behind every one, in step."),
        Sighting(
            id: "twin-far", chapter: .scriptorium, subject: .twin, at: Twin.of(.scriptorium)!.at, spread: 0.05,
            line: "Another archive, across the water. Its light moves when mine does, a little late."),
        Sighting(
            id: "mountain", chapter: .cistern, subject: .kettle, at: handle, spread: 0.11,
            line: "All our weather comes off that mountain. I have never noted before that it has a handle."),
        Sighting(
            id: "twin-flood", chapter: .cistern, subject: .twin, at: Twin.of(.cistern)!.at, spread: 0.055,
            line: "The other archive is closer than it was. When my water rises, so does theirs."),
        Sighting(
            id: "hem", chapter: .meridian, subject: .curtain, at: behind(-0.9), spread: 0.06,
            line: "There is daylight behind the night. The sky has a hem."),
        Sighting(
            id: "twin-glass", chapter: .meridian, subject: .twin, at: Twin.of(.meridian)!.at, spread: 0.06,
            line: "A table, a lamp, a brass machine. The machine is holding up a reading glass."),
        Sighting(
            id: "gulls", chapter: .confluence, subject: .curtain, at: behind(5.2), spread: 0.08,
            line: "Gulls, on the far side of the night. Each one is wider than a street. They’re only gulls."),
        Sighting(
            id: "twin-near", chapter: .confluence, subject: .twin, at: Twin.of(.confluence)!.at, spread: 0.075,
            line: "It isn’t late any more. When I look, it is already looking."),
        Sighting(
            id: "twin-dark", chapter: .table, subject: .twin, at: Twin.of(.table)!.at, spread: 0.075,
            line: "The other archive is dark. It left its little door open."),
        Sighting(
            id: "washing", chapter: .table, subject: .curtain, at: behind(1), spread: 0.09,
            line: "It’s morning out there. Somebody has washing on the line."),
        Sighting(
            id: "morning", chapter: .escaped, subject: .morning, at: V(-1.6, -1.2, -34), spread: 0.15,
            line: "Sea. Grass. A line of washing. Nothing has happened here."),
        Sighting(
            id: "kettle", chapter: .escaped, subject: .kettle, at: V(-9.2, 1.4, -6.4), spread: 0.2,
            line: "The kettle is still warm."),
        Sighting(
            id: "shelf", chapter: .escaped, subject: .shelf, at: V(27, 9.6, -31), spread: 0.3,
            line: "Six more archives, on the shelf. No lamps lit. Every little door is open."),
    ]

    static func `in`(_ chapter: Chapter) -> [Sighting] { all.filter { $0.chapter == chapter } }
}

// Keeps the archivist's log of the outside.
struct Vigil {
    static let dwell: Float = 1.1
    private(set) var seen = [String]()
    private var subject: String?
    private var held: Float = 0

    init(seen saved: [String] = []) { seen = Sighting.all.map(\.id).filter(saved.contains) }

    func knows(_ id: String) -> Bool { seen.contains(id) }
    func count(in chapter: Chapter) -> Int { Sighting.in(chapter).count { knows($0.id) } }

    // The sight centered in the glass, if there is one.
    static func under(_ chapter: Chapter, eye: V, direction: V) -> Sighting? {
        let aim = simd_normalize(direction)
        func off(_ s: Sighting) -> Float { acos(simd_clamp(simd_dot(simd_normalize(s.at - eye), aim), -1, 1)) }
        return Sighting.in(chapter).filter { off($0) <= $0.spread }.min { off($0) < off($1) }
    }

    // Holding the glass steady on something writes it down. Returns it once per look.
    mutating func study(_ chapter: Chapter, eye: V, direction: V, dt: Float) -> Sighting? {
        let sight = Self.under(chapter, eye: eye, direction: direction)
        if sight?.id != subject {
            subject = sight?.id
            held = 0
        }
        guard let sight else { return nil }
        let before = held
        held += dt
        guard before < Self.dwell, held >= Self.dwell else { return nil }
        if !knows(sight.id) { seen.append(sight.id) }
        return sight
    }

    mutating func lower() {
        subject = nil
        held = 0
    }

    // A nudge toward the windows, for a player who keeps listening.
    func whisper(_ chapter: Chapter) -> String {
        guard let next = Sighting.in(chapter).first(where: { !knows($0.id) }) else { return "" }
        switch next.subject {
        case .street:
            return "Take the reading glass to the window on your left. Count the people. Then count them again."
        case .twin:
            return chapter == .table
                ? "There was always a light across the water, on your left. Look for it now."
                : "Pick something up, and watch the light across the water on your left."
        case .kettle:
            return "You’ve never looked hard at that mountain on your right. Use the reading glass."
        case .curtain, .shelf, .morning:
            return "There’s daylight on the floor. It has to come from somewhere. Turn around."
        }
    }
}

// What the twin saw you do, played back after its delay.
struct Moment {
    var time: Double
    var at: V
    var scale: Float
    var glass: Bool
    var water: Bool
}

struct Echo {
    let delay: Double
    private var trail = [Moment]()

    init(delay: Double) { self.delay = delay }

    mutating func record(_ moment: Moment) {
        trail.append(moment)
        // Keep one moment older than the delay so there is always something to replay.
        let late = trail.dropFirst().prefix { $0.time <= moment.time - delay }.count
        trail.removeFirst(late)
    }

    var replay: Moment? { trail.first }
}
