import Testing

@testable import ArchiveCore

private let rooms = Chapter.allCases.filter(\.isRoom)

@Test(arguments: rooms)
func everyResidentCanBeCoaxedOutBeforeTheRoomIsSealed(chapter: Chapter) {
    #expect(Resident.all.map(\.id) == Array(0..<24))
    let commands: [Command] =
        [.tap(.cradle), .tap(.middle), .tap(.receiver), .water, .gravity] + Measure.allCases.map { .resize($0) }
    var seen = Set<Archive>()
    var queue = [Archive(chapter: chapter)]
    while let state = queue.popLast() {
        guard seen.insert(state).inserted else { continue }
        for command in commands {
            var next = state
            next.play(command)
            queue.append(next)
        }
    }
    for r in Resident.of(chapter) {
        #expect(seen.contains { r.coax == .rung ? $0.site == .hand : r.coax.holds(in: $0) }, "\(r.name)")
    }
}

@Test func residentsAppearStayAndAreMetOnce() {
    var choir = Choir()
    var game = Archive(chapter: .cistern)
    func meets(_ id: Int) -> Bool { choir.meet(id, in: game.chapter) }
    choir.notice(game)
    #expect(choir.present(in: game.chapter) == [6, 10])
    #expect(!meets(7))
    for command in [Command.tap(.cradle), .resize(.small), .tap(.middle), .water] { game.play(command) }
    choir.notice(game)
    game.play(.water)
    choir.notice(game)
    #expect(meets(7))
    #expect(!meets(7))
    choir.notice(game, rung: true)
    #expect(choir.present(in: game.chapter).contains(11))
    choir.enter()
    #expect(choir.present(in: game.chapter) == [7])
    #expect(choir.present(in: .escaped) == [7])
}

@Test func theSongFollowsMeetingOrderScaleAndGravity() {
    func song(_ met: [Int], _ chapter: Chapter, _ commands: [Command] = []) -> [Beat] {
        var game = Archive(chapter: chapter)
        for command in [.tap(.cradle)] + commands { game.play(command) }
        return Choir(met: met).song(game)
    }
    #expect(song([3, 0, 5, 12], .scriptorium).map(\.id) == [3, 0, 5])
    #expect(song([14, 12, 17, 3], .meridian).map(\.id) == [17, 12, 14])
    #expect(song([14, 12, 17, 3], .meridian, [.gravity]).map(\.id) == [14, 12, 17])
    let small = song([3, 0, 5], .scriptorium, [.resize(.small)])
    let large = song([3, 0, 5], .scriptorium, [.resize(.large)])
    #expect(small[2].delay < large[2].delay && small[0].octave > large[0].octave)
    #expect(song([0, 1, 2, 3, 4, 5], .scriptorium).count == 10)
}

@Test func damagedSavesAndTheEndingAreHandled() {
    #expect(Choir(met: [1, 1, -4, 99, 2]).met == [1, 2])
    #expect(Choir().answer.isEmpty)
    #expect(Choir(met: Array(0..<24)).answer.contains("Twenty-four"))
}

@Test func beforeARoomIsSolvedItsSecretsKeep() {
    var choir = Choir()
    var game = Archive()
    game.play(.tap(.cradle))
    choir.notice(game)
    #expect(choir.present(in: game.chapter) == [0, 1, 4])
    #expect(choir.tally(game) == "0 / 6 voices")
}

@Test func everyPieceLoopsInStepWithTheOthers() {
    #expect(Piece.allCases.allSatisfy { $0.duration.truncatingRemainder(dividingBy: Piece.cycle) == 0 })
    #expect(Set(Chapter.allCases.map(\.piece)).count == Chapter.allCases.count)
    let title = Arrangement(Archive(), playing: false, reading: false)
    #expect(title.room == .title && title.next == .scriptorium)
}

@Test func waterGravityAndAWindingSpringAddTheirLayers() {
    func layers(_ game: Archive) -> [Piece] { Arrangement(game, playing: true, reading: false).layers }
    var water = Archive(chapter: .cistern)
    #expect(layers(water).isEmpty)
    for command in [Command.tap(.cradle), .resize(.small), .tap(.middle), .water] { water.play(command) }
    #expect(layers(water) == [.flood])
    var spring = Archive(chapter: .meridian)
    #expect(layers(spring) == [.inverted])
    for command in [Command.gravity, .tap(.cradle), .resize(.large), .tap(.middle)] { spring.play(command) }
    #expect(layers(spring).isEmpty)
    spring.play(.tap(.middle))
    #expect(layers(spring) == [.tension])
    spring.play(.lapse)
    #expect(layers(spring).isEmpty)
}

@Test func aSealedRoomReadiesTheNextOne() {
    var game = Archive()
    #expect(Arrangement(game, playing: true, reading: false).next == nil)
    for c in [.tap(.cradle)] + game.expected.flatMap({ [Command.resize($0), .ring] })
        + [.resize(.small), .tap(.receiver), .serialize]
    { game.play(c) }
    let leaving = Arrangement(game, playing: true, reading: true)
    #expect(leaving.layers == [.sealed] && leaving.hushed && leaving.next == .cistern)
    game.play(.cross)
    let arrived = Arrangement(game, playing: true, reading: false)
    #expect(arrived.room == .cistern && arrived.layers.isEmpty && arrived.next == nil)
}
