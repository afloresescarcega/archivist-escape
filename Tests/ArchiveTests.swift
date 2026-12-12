import Foundation
import Testing

@testable import ArchiveCore

private let lift = Command.tap(.cradle)
private let fit = Command.tap(.receiver)
private let center = Command.tap(.middle)
private let small = Command.resize(.small)
private let large = Command.resize(.large)
private let solutions: [[Command]] = [
    [lift, small, fit],
    [lift, small, center, .water, center, large, fit],
    [.gravity, lift, large, center, center, small, fit, .gravity],
    [lift, small, center, .water, center, fit, .gravity, .water],
]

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
        game = try JSONDecoder().decode(Archive.self, from: JSONEncoder().encode(game))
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
    for command in [lift, small, fit, .gravity] { game.play(command) }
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

@Test func noSoftLocks() throws {
    let actions: [Command] = [.water, .gravity, lift, center, fit, .tap(.hand), large, small, .resize(.trueSize)]
    for chapter in Chapter.allCases where chapter.isRoom {
        var queue = [Archive(chapter: chapter)]
        var links: [Int: Set<Int>] = [:]
        var index = 0
        while index < queue.count {
            let state = queue[index]
            for command in actions {
                var next = state
                if next.play(command).cue == .blocked {
                    #expect(next == state)
                    continue
                }
                if !queue.contains(next) { queue.append(next) }
                let destination = try #require(queue.firstIndex(of: next))
                links[destination, default: []].insert(index)
            }
            index += 1
        }
        var solvable = Set(queue.indices.filter { queue[$0].solved })
        var frontier = solvable
        while !frontier.isEmpty {
            frontier = Set(frontier.flatMap { links[$0, default: []] }).subtracting(solvable)
            solvable.formUnion(frontier)
        }
        print("\(chapter) — \(solvable.count) of \(queue.count) reachable states lead to a solution")
        #expect(solvable.count == queue.count)
    }
}
