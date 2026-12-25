import Foundation

// Which music fits the moment. Every piece shares one tempo, key and chord cycle, so
// the game can blend any of them. Scripts/Music/score.py composes them.
enum Piece: String, CaseIterable {
    case title, scriptorium, cistern, meridian, confluence, table, beyond
    case flood, inverted, tension, sealed

    static let cycle = 48.0  // Seconds until the chords come around again.

    var isLayer: Bool { [.flood, .inverted, .tension, .sealed].contains(self) }

    // How long each piece runs before it loops. Always a whole number of cycles.
    var duration: Double { self == .title || self == .table || isLayer ? Self.cycle : 2 * Self.cycle }
}

extension Chapter {
    var piece: Piece { [.scriptorium, .cistern, .meridian, .confluence, .table, .beyond][rawValue] }
}

struct Arrangement: Equatable {
    var room: Piece
    var layers: [Piece] = []
    var hushed = false  // Someone is reading.
    var next: Piece?  // Worth loading now, because the arch is about to open.

    init(_ game: Archive, playing: Bool, reading: Bool) {
        guard playing else {
            room = .title
            next = game.chapter.piece
            return
        }
        room = game.chapter.piece
        if game.flooded { layers.append(.flood) }
        if game.inverted { layers.append(.inverted) }
        if game.draining { layers.append(.tension) }
        if game.sealed { layers.append(.sealed) }
        hushed = reading
        if game.sealed || game.canEscape { next = Chapter(rawValue: game.chapter.rawValue + 1)?.piece }
    }
}
