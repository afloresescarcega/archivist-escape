import Foundation
import simd

// The choir: residents of Pelagos who linger in the rooms as lights. The puzzle's own
// verbs coax them out, and ringing the artifact makes the ones you have met sing back.
enum Coax {
    case always, small, large, flooded, upright, inverted, storm, rung

    func holds(in game: Archive) -> Bool {
        switch self {
        case .always: true
        case .small: game.site == .hand && game.measure == .small
        case .large: game.site == .hand && game.measure == .large
        case .flooded: game.flooded
        case .upright: !game.inverted
        case .inverted: game.inverted
        case .storm: game.flooded && game.inverted
        case .rung: false  // Only a ring brings these out.
        }
    }

    var whisper: String {
        switch self {
        case .always: "Someone is already here."
        case .small: "Someone is waiting for a smaller thing in your hand."
        case .large: "Someone is waiting for a larger thing in your hand."
        case .flooded: "Someone is waiting for high water."
        case .upright: "Someone is waiting for the floor to be the floor."
        case .inverted: "Someone is waiting for the ceiling."
        case .storm: "Someone is waiting for the sea to hang overhead."
        case .rung: "Someone would come if you rang. Tap or shake what you’re holding."
        }
    }
}

struct Resident: Identifiable {
    let id: Int
    let chapter: Chapter
    let name: String
    let trade: String
    let coax: Coax
    let home: V
    let line: String

    // Homes ring the player, so meeting everyone means looking around.
    private static let roll: [(Chapter, [(String, String, Coax, V, String)])] = [
        (
            .scriptorium,
            [
                (
                    "Oren Quill", "Sign painter", .always, V(0.62, 0.3, -1.75),
                    "I painted every street name twice. Once for the street, once for whoever got lost."
                ),
                (
                    "Bettany Marsh", "School bell", .always, V(-1.9, 0.42, -0.9),
                    "I rang it early on Fridays. Nobody ever told."
                ),
                (
                    "Ansel Roe", "Locksmith", .small, V(1.75, 0.1, -0.95),
                    "You went small. I like a person who tries the keyhole."
                ),
                (
                    "Dov Pell", "Stage carpenter", .large, V(-1.25, 0.85, -1.9),
                    "Look at the size of it! I built a moon that big once. It squeaked."
                ),
                (
                    "Marguerite Osei", "Seamstress", .always, V(1.1, 0.7, 1.7),
                    "You turned around. Most people only look at the desk."
                ),
                (
                    "Little Finn", "Aged six", .rung, V(-0.7, 0.05, 1.6),
                    "Do it again! Do the ringing again!"
                ),
            ]
        ),
        (
            .cistern,
            [
                (
                    "Kesh Sol", "Intake crew", .always, V(-0.72, 0.68, -1.85),
                    "The wheel skips a tooth when I’m on it. My sister says she can always tell."
                ),
                (
                    "Ruth Amadi", "Swimming teacher", .flooded, V(1.7, -0.12, -1.1),
                    "There it is. Float first. Everything else comes after."
                ),
                (
                    "Ivo Tarn", "Eel seller", .flooded, V(-1.75, -0.12, -0.5),
                    "Finally, some water. I was starting to look foolish."
                ),
                (
                    "Pia Lund", "Tuba, second chair", .large, V(1.45, 0.8, -1.75),
                    "Now that’s a low note. I felt that in a coat I don’t have."
                ),
                (
                    "Sam Okoro", "Plumber", .always, V(-1.0, 0.6, 1.75),
                    "Everyone thanks the water. Nobody thanks the pipe."
                ),
                (
                    "Vesna Crowe", "Bell founder", .rung, V(0.9, 0.12, 1.55),
                    "That’s one of mine. I left a thumbprint inside the rim."
                ),
            ]
        ),
        (
            .meridian,
            [
                (
                    "Halima Noor", "Switchboard", .always, V(0.7, 0.85, -1.8),
                    "Hold the line, please. I’ve been saying that for eleven days."
                ),
                (
                    "Jonah Vale", "Roofer", .upright, V(-1.75, -0.05, -1.0),
                    "Down is down again. You don’t know how long I’ve been holding this gutter."
                ),
                (
                    "Edda Finch", "Trapeze", .inverted, V(1.55, 0.95, -1.1),
                    "Up here, falling is just a slow way of leaving."
                ),
                (
                    "Corin Ash", "Watch repair", .small, V(-1.35, 0.7, -1.75),
                    "Small enough for my bench. Mind the spring, it bites."
                ),
                (
                    "Teo Marsh", "Alto", .always, V(1.35, 0.35, 1.6),
                    "I held my note after the relay went quiet. It seemed rude to stop."
                ),
                (
                    "Ida Brandt", "Choir desk", .rung, V(-1.1, 0.15, 1.6),
                    "Any note will do, I said. That was a very good one."
                ),
            ]
        ),
        (
            .confluence,
            [
                (
                    "Bram Ostrander", "Ferry pilot", .always, V(-0.72, 0.95, -1.8),
                    "She’ll fit in your palm now. She still pulls to the left."
                ),
                (
                    "Lucia Venn", "Kettle owner", .flooded, V(1.75, -0.1, -1.0),
                    "I saw the water rise and I thought: tea."
                ),
                (
                    "Nour Haddad", "Kite maker", .inverted, V(-1.55, 0.9, -1.15),
                    "No string! Look, no string at all!"
                ),
                (
                    "Gus Pereira", "Lighthouse", .storm, V(1.3, 0.85, -1.8),
                    "Sea on the ceiling. I knew it. I wrote that in the log in spring."
                ),
                (
                    "Wren Adeyemi", "Lamplighter", .large, V(1.2, 0.5, 1.65),
                    "You turned it up. Somebody across the water will see that."
                ),
                (
                    "Abel Thorne", "Last on the list", .rung, V(-1.0, 0.1, 1.6),
                    "I heard you from the pier. Is there room for one more?"
                ),
            ]
        ),
    ]

    static let all: [Resident] = roll.flatMap { chapter, entries in
        entries.enumerated().map { i, e in
            Resident(
                id: chapter.rawValue * 6 + i, chapter: chapter, name: e.0, trade: e.1, coax: e.2, home: e.3,
                line: e.4)
        }
    }

    static func of(_ chapter: Chapter) -> [Resident] { all.filter { $0.chapter == chapter } }

    // D major pentatonic, the key of the score. Any order the player finds is a tune.
    static func pitch(_ id: Int) -> Double { [293.66, 329.63, 369.99, 440, 493.88, 587.33][id % 6] }

    // Where a resident waits, for someone facing the table.
    var whereabouts: String {
        let angle = atan2(home.x, -home.z) * 180 / .pi
        let side = angle < 0 ? "left" : "right"
        if abs(angle) < 30 { return "ahead, to the \(side)" }
        return abs(angle) < 115 ? "to your \(side)" : "behind you, to the \(side)"
    }
}

struct Beat: Equatable {
    let id: Int
    let delay: Double
    let octave: Double
}

struct Choir {
    // Kept in the order the player met them. That order is their song.
    private(set) var met = [Int]()
    private var out = Set<Int>()

    init(met saved: [Int] = []) {
        for id in saved where Resident.all.indices.contains(id) && !met.contains(id) { met.append(id) }
    }

    func knows(_ id: Int) -> Bool { met.contains(id) }
    func count(in chapter: Chapter) -> Int { met.count { Resident.all[$0].chapter == chapter } }
    var complete: Bool { met.count == Resident.all.count }

    mutating func enter() { out = [] }

    // Residents who have shown themselves stay until the player leaves the room. Once life
    // support is on, everyone comes out, so nobody can be missed for good.
    mutating func notice(_ game: Archive, rung: Bool = false) {
        for r in Resident.of(game.chapter)
        where game.solved || game.sealed || r.coax.holds(in: game) || (rung && r.coax == .rung) {
            out.insert(r.id)
        }
    }

    // The lights in view. Past the last room, everyone you met has come along.
    func present(in chapter: Chapter) -> [Int] {
        guard chapter.isRoom else { return met }
        return Resident.of(chapter).map(\.id).filter { out.contains($0) || knows($0) }
    }

    mutating func meet(_ id: Int, in chapter: Chapter) -> Bool {
        guard !knows(id), present(in: chapter).contains(id) else { return false }
        met.append(id)
        return true
    }

    // Scale sets the octave and tempo. Upside down, the song runs backwards.
    func song(_ game: Archive) -> [Beat] {
        let room = game.chapter.isRoom
        var singers = room ? met.filter { Resident.all[$0].chapter == game.chapter } : met
        if game.inverted { singers.reverse() }
        let beat = [0.19, 0.3, 0.46][game.measure.rawValue]
        let octave = [2, 1, 0.5][game.measure.rawValue]
        var beats = singers.enumerated().map { i, id in Beat(id: id, delay: 0.35 + Double(i) * beat, octave: octave)
        }
        // A full room resolves on a chord.
        if room && singers.count == 6 {
            beats += singers.filter { [0, 2, 3, 5].contains($0 % 6) }
                .map { Beat(id: $0, delay: 0.35 + 6.6 * beat, octave: octave) }
        }
        return beats
    }

    func whisper(_ game: Archive) -> String {
        guard game.chapter.isRoom else { return "" }
        let missing = Resident.of(game.chapter).filter { !knows($0.id) }
        guard let first = missing.first else { return "Everyone here has been heard. Ring, and they’ll sing." }
        if let waiting = missing.first(where: { out.contains($0.id) }) {
            return "\(Coax.always.whisper) Face the table, then look \(waiting.whereabouts)."
        }
        return first.coax.whisper
    }

    // The plaque's running count. Once everyone is out, it also says where to look.
    func tally(_ game: Archive) -> String {
        guard game.chapter.isRoom else { return "" }
        let everyone = Resident.of(game.chapter)
        let missing = everyone.filter { !knows($0.id) }
        let count = "\(everyone.count - missing.count) / \(everyone.count) voices"
        guard let next = missing.first, game.solved || game.sealed else { return count }
        return "\(count). Look \(next.whereabouts)."
    }

    var answer: String {
        switch met.count {
        case 0: ""
        case 1: "One voice answers."
        case Resident.all.count: "Twenty-four voices answer. Not one of them is yours."
        default: "\(met.count) voices answer."
        }
    }
}
