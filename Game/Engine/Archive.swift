import Foundation

enum Chapter: Int, CaseIterable, Codable {
    case scriptorium, cistern, meridian, confluence, table, escaped

    var title: String {
        switch self {
        case .scriptorium: "The Scriptorium"
        case .cistern: "The Cistern"
        case .meridian: "The Meridian"
        case .confluence: "The Confluence"
        case .table: "The Starting Table"
        case .escaped: "Beyond the Index"
        }
    }

    var artifact: String {
        switch self {
        case .scriptorium: "Index prism"
        case .cistern: "Tide bell"
        case .meridian: "Plumb weight"
        case .confluence: "Ferry lantern"
        case .table, .escaped: "Archivist"
        }
    }

    var archive: String {
        switch self {
        case .scriptorium: "Names"
        case .cistern: "Watersheds"
        case .meridian: "Voices"
        case .confluence: "Passage"
        case .table, .escaped: "Pelagos"
        }
    }

    var middle: String { self == .meridian ? "Pressure plate" : "Drain" }
    var receiver: String {
        switch self {
        case .scriptorium: "Needle eye"
        case .cistern: "Lift basin"
        case .meridian: "Bell cage"
        case .confluence: "Roof lock"
        case .table, .escaped: "Exit"
        }
    }

    var usesWater: Bool { self == .cistern || self == .confluence }
    var usesGravity: Bool { self == .meridian || self == .confluence }
    var isRoom: Bool { rawValue < Self.table.rawValue }
}

enum Measure: Int, Codable, CaseIterable {
    case small, trueSize, large

    var reflected: Measure {
        switch self {
        case .small: .large
        case .trueSize: .trueSize
        case .large: .small
        }
    }

    var label: String { ["¼×", "1×", "4×"][rawValue] }
    var factor: Float { [0.47, 1, 1.65][rawValue] }
}

enum Site: String, Codable { case cradle, hand, middle, receiver }

enum Command: Equatable {
    case tap(Site)
    case resize(Measure)
    case water, gravity, serialize, cross, shrink, grow, restart
}

enum Cue: String, CaseIterable {
    case lift, tick, socket, water, gravity, transfer, passage, blocked, unfold, slipstream, arrival
}

struct Response: Equatable {
    let cue: Cue
    let text: String

    init(_ cue: Cue, _ text: String = "") {
        self.cue = cue
        self.text = text
    }
}

struct Archive: Codable, Equatable {
    private(set) var chapter: Chapter
    private(set) var site = Site.cradle
    private(set) var measure = Measure.trueSize
    private(set) var flooded = false
    private(set) var inverted = false
    private(set) var primed = false
    private(set) var sealed = false
    private(set) var bodyStep = 0
    private(set) var readFragments: Set<Int> = []

    init(chapter: Chapter = .scriptorium) {
        self.chapter = chapter
        inverted = chapter == .meridian
    }

    var completed: Int { min(4, chapter.rawValue + (sealed ? 1 : 0)) }
    var availableFragments: Int { min(9, 2 * chapter.rawValue + (sealed ? 2 : 1)) }
    var bodyLabel: String { ["1×", "¼×", "¹⁄₁₆×"][bodyStep] }
    var canEscape: Bool { chapter == .table && bodyStep == 2 }

    // Only a seated object crosses the fold. Its scale on the hand side is conserved.
    var apparent: Measure { site == .receiver && inverted ? measure.reflected : measure }

    var solved: Bool {
        guard site == .receiver else { return false }
        switch chapter {
        case .scriptorium: return measure == .small
        case .cistern: return flooded && apparent == .large
        case .meridian: return primed && inverted && apparent == .large
        case .confluence: return primed && inverted && !flooded && apparent == .large
        case .table, .escaped: return false
        }
    }

    mutating func read(_ index: Int) {
        if (0..<availableFragments).contains(index) { readFragments.insert(index) }
    }

    @discardableResult
    mutating func play(_ command: Command) -> Response {
        if command == .restart, !sealed, chapter != .escaped {
            begin(chapter)
            return Response(.passage, "Local conditions restored.")
        }
        if command == .cross { return cross() }
        if chapter == .table { return changeBody(command) }
        guard chapter.isRoom, !sealed else { return Response(.blocked, "The passage is open.") }
        switch command {
        case .tap(let target): return touch(target)
        case .resize(let size):
            guard site == .hand else {
                return Response(.blocked, "Lift the \(chapter.artifact.lowercased()) first.")
            }
            measure = size
            return Response(.tick)
        case .gravity: return reverse()
        case .water: return valve()
        case .serialize:
            guard solved else { return Response(.blocked, objective) }
            sealed = true
            return Response(.transfer, "\(chapter.archive) written to the carry crystal.")
        default: return Response(.blocked)
        }
    }

    private mutating func begin(_ next: Chapter) {
        let history = readFragments
        self = Archive(chapter: next)
        readFragments = history
    }

    private mutating func cross() -> Response {
        guard sealed || canEscape, let next = Chapter(rawValue: chapter.rawValue + 1) else {
            return Response(.blocked, chapter == .table ? "The exit is smaller than you." : objective)
        }
        begin(next)
        return Response(.passage)
    }

    private mutating func changeBody(_ command: Command) -> Response {
        switch command {
        case .shrink where bodyStep < 2: bodyStep += 1
        case .grow where bodyStep > 0: bodyStep -= 1
        default: return Response(.blocked, objective)
        }
        return Response(.passage)
    }

    private mutating func touch(_ target: Site) -> Response {
        if site == target && target != .hand {
            if chapter == .confluence && primed {
                return Response(.blocked, "The charged roof lock holds the lantern.")
            }
            site = .hand
            return Response(.lift)
        }
        guard site == .hand else { return Response(.blocked, "Lift the \(chapter.artifact.lowercased()) first.") }
        switch target {
        case .hand, .cradle:
            site = .cradle
            return Response(.socket)
        case .middle:
            return fitMiddle()
        case .receiver:
            return fitReceiver()
        }
    }

    private mutating func fitMiddle() -> Response {
        guard chapter != .scriptorium else { return Response(.blocked) }
        if chapter == .meridian {
            guard !inverted else { return Response(.blocked, "The weight falls up. The plate is on the floor.") }
            site = .middle
            if measure == .large {
                primed = true
                return Response(.socket, "Spring wound. The weight can come off.")
            }
            return Response(.socket, "The plate needs more mass.")
        }
        guard !inverted else { return Response(.blocked, "The drain is on the floor.") }
        guard measure == .small else { return Response(.blocked, "Too wide for the drain.") }
        site = .middle
        return Response(.socket, "Drain sealed. The intake can open.")
    }

    private mutating func fitReceiver() -> Response {
        switch chapter {
        case .scriptorium where measure != .small:
            return Response(.blocked, "The prism catches on the rim. Try a smaller scale.")
        case .meridian, .confluence:
            guard !inverted else { return Response(.blocked, "The cage opens only under downward gravity.") }
            guard measure == .small else {
                return Response(.blocked, "Only a quarter-scale object fits through the grille.")
            }
        default: break
        }
        site = .receiver
        return Response(.socket)
    }

    private mutating func valve() -> Response {
        guard chapter.usesWater else { return Response(.blocked) }
        if flooded {
            flooded = false
            return Response(.water)
        }
        guard !inverted, site == .middle, measure == .small else {
            return Response(.blocked, "Water escapes through the open floor drain.")
        }
        flooded = true
        return Response(.water, "Pressure holds the seal. You can lift the \(chapter.artifact.lowercased()).")
    }

    private mutating func reverse() -> Response {
        guard chapter.usesGravity else { return Response(.blocked) }
        inverted.toggle()
        if chapter == .confluence {
            // The roof turbine only latches on the rising tide with the lantern in place.
            primed = inverted && flooded && site == .receiver && apparent == .large
            if primed { return Response(.gravity, "Roof lock charged. Water is shorting its contacts.") }
        }
        return Response(.gravity)
    }
}
