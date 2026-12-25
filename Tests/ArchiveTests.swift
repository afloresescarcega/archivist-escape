import Foundation
import Testing

@testable import ArchiveCore

private let lift = Command.tap(.cradle)
private let fit = Command.tap(.receiver)
private let center = Command.tap(.middle)
private let small = Command.resize(.small)
private let large = Command.resize(.large)
private func play(_ notes: [Measure]) -> [Command] { notes.flatMap { [.resize($0), .ring] } }
private let solutions: [[Command]] = [
    [lift] + play(Chapter.scriptorium.phrase) + [small, fit],
    [lift, small, center, .water, center, large, fit],
    [lift] + play(Chapter.meridian.phrase.reversed()) + [.gravity, large, center, center, small, fit, .gravity],
    [lift] + play(Chapter.confluence.phrase) + [small, center, .water, center, fit, .gravity, .water],
]

private func saved(_ game: Archive) throws -> Archive {
    try JSONDecoder().decode(Archive.self, from: JSONEncoder().encode(game))
}

@Test func fromFirstPinchToEscape() throws {
    var game = Archive()
    for (number, path) in solutions.enumerated() {
        #expect(game.completed == number)
        #expect(game.availableFragments == number * 2 + 1)
        game.read(number * 2)
        for command in path {
            #expect(!game.solved)
            #expect(game.play(.cross).cue == .blocked)
            #expect(game.play(.serialize).cue == .blocked)
            #expect(game.play(command).cue != .blocked)
        }
        #expect(game.solved)
        #expect(game.play(.serialize).cue == .transfer)
        game.read(number * 2 + 1)
        #expect(game.readFragments.count == 2 * (number + 1))
        #expect(game.play(.restart).cue == .blocked)
        #expect(game.play(.cross).cue == .passage)
        game = try saved(game)
    }
    #expect(game.chapter == .table)
    #expect(game.availableFragments == Fragment.all.count)
    for _ in 0..<2 {
        #expect(game.play(.cross).cue == .blocked)
        game.play(.shrink)
    }
    game.play(.grow)
    #expect(!game.canEscape)
    game.play(.shrink)
    game.play(.cross)
    #expect(game.chapter == .escaped)
    #expect(game.completed == 4)
}

@Test func inverseScaleAndTideAreCoupled() {
    var game = Archive(chapter: .confluence)
    for command in [lift] + play(game.expected) + [small, fit, .gravity] { game.play(command) }
    #expect(game.apparent == .large)
    #expect(game.measure == .small)
    #expect(!game.primed)
    #expect(game.play(.water).cue == .blocked)
    game.play(.gravity)
    for command in [fit, center, .water, center, fit, .gravity] { game.play(command) }
    #expect(game.primed && !game.solved)
    game.play(.gravity)
    #expect(!game.primed)
    game.play(.water)
    #expect(!game.solved)
}

@Test(arguments: Chapter.allCases.filter(\.isRoom))
func noSoftLocks(chapter: Chapter) {
    let actions: [Command] = [
        .water, .gravity, lift, center, fit, .tap(.hand), large, small, .resize(.trueSize), .ring, .lapse,
    ]
    var queue = [Archive(chapter: chapter)]
    var index = [queue[0]: 0]
    var links: [Int: Set<Int>] = [:]
    var i = 0
    while i < queue.count {
        for command in actions {
            var next = queue[i]
            if next.play(command).cue == .blocked {
                #expect(next == queue[i])
                continue
            }
            let destination = index[next] ?? queue.count
            if destination == queue.count {
                index[next] = destination
                queue.append(next)
            }
            links[destination, default: []].insert(i)
        }
        i += 1
    }
    var solvable = Set(queue.indices.filter { queue[$0].solved })
    var frontier = solvable
    while !frontier.isEmpty {
        frontier = Set(frontier.flatMap { links[$0, default: []] }).subtracting(solvable)
        solvable.formUnion(frontier)
    }
    print("\(chapter): \(solvable.count) of \(queue.count) reachable states lead to a solution")
    #expect(solvable.count == queue.count)
}

@Test func listeningLocksNeedTheirPhraseBackwardsWhenGravityIs() throws {
    var game = Archive()
    game.play(lift)
    game.play(small)
    #expect(game.play(fit).cue == .blocked)
    // A wrong note only costs what no longer fits, and a long shake is one note.
    for c in play([.large, .small, .large]) + [.ring] { game.play(c) }
    #expect(game.rung == [.large])
    #expect(try saved(game) == game)
    for c in play([.small, .trueSize]) { game.play(c) }
    #expect(game.tuned)
    for chapter in [Chapter.meridian, .confluence] {
        let notes = chapter.phrase
        #expect(notes != notes.reversed())
        var inverted = Archive(chapter: chapter)
        if !inverted.inverted { inverted.play(.gravity) }
        for c in [lift] + play(notes) { inverted.play(c) }
        #expect(!inverted.tuned)
        for c in play(notes.reversed()) { inverted.play(c) }
        #expect(inverted.tuned)
    }
}

@Test func woundSpringRunsDownOnlyOnceTheWeightIsOff() {
    var game = Archive(chapter: .meridian)
    for c in [lift] + play(game.expected) + [.gravity, large, center] { game.play(c) }
    #expect(game.primed && !game.draining)
    game.play(center)
    #expect(game.draining)
    game.play(.lapse)
    #expect(!game.primed)
    for c in [center, center, small, fit, .gravity] { game.play(c) }
    #expect(game.solved)
    #expect(game.play(.lapse).cue == .blocked)
    #expect(game.solved)
}

@Test func olderSavesLoadAndDamagedOnesDoNot() throws {
    // Written by the version before the locks learned to listen.
    let old =
        #"{"chapter":2,"site":"hand","measure":0,"flooded":false,"inverted":true,"primed":false,"sealed":false,"bodyStep":0,"readFragments":[3,1]}"#
    func load(_ json: String) throws -> Archive { try JSONDecoder().decode(Archive.self, from: Data(json.utf8)) }
    let game = try load(old)
    #expect(game.chapter == .meridian && game.site == .hand && !game.tuned && game.rung.isEmpty)
    #expect(game.readFragments == [1, 3])
    #expect(try load(old.replacingOccurrences(of: #""chapter":2"#, with: #""chapter":1"#)).tuned)
    #expect(try load(old.replacingOccurrences(of: "{", with: #"{"rung":[9],"#)).rung.isEmpty)
    #expect(try load(old.replacingOccurrences(of: "{", with: #"{"rung":[2,2],"#)).rung.isEmpty)
    #expect(throws: DecodingError.self) { try load(old.replacingOccurrences(of: #"Step":0"#, with: #"Step":7"#)) }
    #expect(throws: DecodingError.self) { try load(old.replacingOccurrences(of: #"ter":2"#, with: #"ter":6"#)) }
}

@Test(arguments: Chapter.allCases)
func aVoiceAlwaysHasSomethingToSay(chapter: Chapter) {
    let game = Archive(chapter: chapter)
    #expect(!game.murmur(0).isEmpty && !game.murmur(1).isEmpty && !game.objective.isEmpty)
}
