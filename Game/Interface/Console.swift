import SwiftUI

struct Console: View {
    let session: Session
    private var game: Archive { session.game }

    var body: some View {
        VStack(spacing: 7) {
            HStack(spacing: 12) {
                Inscription(
                    game.chapter.isRoom ? String(format: "%02d  /  04", game.chapter.rawValue + 1) : "Origin",
                    size: 15)
                Text(game.chapter.title).font(.system(size: 25, weight: .medium, design: .serif))
                Spacer()
                Button(action: session.inspectCrystal) {
                    HStack(spacing: 7) {
                        ForEach(0..<4) { index in
                            Image(systemName: index < game.completed ? "diamond.fill" : "diamond")
                                .font(.system(size: 15))
                                .foregroundStyle(index < game.completed ? Color.tide : Color.gold)
                        }
                    }
                    .padding(.horizontal, 13)
                    .frame(height: 40)
                    .background(Color.white.opacity(0.08), in: .capsule)
                }
                .buttonStyle(.plain)
                .disabled(session.busy)
                .accessibilityLabel("Carry crystal")
                .accessibilityValue("\(game.completed) of 4 archives saved")
                .help("Carry crystal")
                Text(game.sealed ? "STORED" : game.chapter.isRoom ? game.chapter.archive.uppercased() : "PELAGOS")
                    .font(.system(size: 14, weight: .medium, design: .monospaced)).tracking(1.5)
                    .foregroundStyle(Color.tide)
            }
            Text(session.notice.isEmpty ? game.objective : session.notice)
                .frame(maxWidth: .infinity, minHeight: 42, alignment: .leading)
                .font(.system(size: 21, weight: .medium))
                .lineLimit(2).minimumScaleFactor(0.84)
                .foregroundStyle(session.notice.isEmpty ? Color.parchment : Color.gold)
            Divider().overlay(Color.gold.opacity(0.36))
            HStack(spacing: 10) {
                RoundButton(title: "Pause", symbol: "pause.fill") { session.sheet = .settings }
                RoundButton(title: "Fragments", symbol: session.unread ? "book.closed.fill" : "book") {
                    session.openJournal()
                }
                .overlay(alignment: .topTrailing) {
                    if session.unread { Circle().fill(Color.tide).frame(width: 11, height: 11).padding(4) }
                }
                Spacer(minLength: 2)
                controls
                Spacer(minLength: 2)
                RoundButton(title: "Clue", symbol: "questionmark") { session.sheet = .hint }
            }
            .frame(height: 62)
            .disabled(session.busy)
        }
        .padding(.horizontal, 27).padding(.vertical, 19)
        .frame(width: 754)
        .enamel()
    }

    @ViewBuilder private var controls: some View {
        if session.transferring {
            ProgressView().controlSize(.small)
            Inscription("Serializing  /  \(game.chapter.archive)")
        } else if game.sealed {
            CommandButton(title: "Cross passage", symbol: "arrow.up.forward", primary: true) { session.act(.cross) }
        } else if game.solved {
            CommandButton(
                title: "Serialize \(game.chapter.archive.lowercased())", symbol: "square.and.arrow.down",
                primary: true
            ) {
                session.act(.serialize)
            }
        } else if game.chapter == .table {
            Inscription("Self")
            scaleButtons
            if game.canEscape {
                CommandButton(title: "Escape", symbol: "arrow.up.forward", primary: true) { session.act(.cross) }
            }
        } else {
            if game.site == .hand {
                scaleButtons
            } else if game.chapter == .scriptorium {
                CommandButton(title: "Lift prism", symbol: "hand.tap", primary: true) {
                    session.act(.tap(game.site))
                }
            }
            if game.chapter.usesWater {
                CommandButton(title: game.flooded ? "Drain" : "Flood", symbol: "water.waves") {
                    session.act(.water)
                }
            }
            if game.chapter.usesGravity {
                CommandButton(
                    title: game.inverted ? "Gravity down" : "Gravity up",
                    symbol: game.inverted ? "arrow.down" : "arrow.up"
                ) { session.act(.gravity) }
            }
        }
    }

    private var scaleButtons: some View {
        Group {
            RoundButton(title: "Shrink", symbol: "minus") { session.scale(-1) }
                .disabled(game.chapter == .table ? game.bodyStep == 2 : game.measure == .small)
            Text(game.chapter == .table ? game.bodyLabel : game.measure.label)
                .font(.system(size: 23, weight: .semibold, design: .rounded))
                .foregroundStyle(Color.gold)
                .frame(width: 53)
            RoundButton(title: "Enlarge", symbol: "plus") { session.scale(1) }
                .disabled(game.chapter == .table ? game.bodyStep == 0 : game.measure == .large)
        }
    }
}

struct SiteButton: View {
    let session: Session
    let site: Site
    private var game: Archive { session.game }
    private var title: String {
        if game.site == site { return game.chapter.artifact }
        switch site {
        case .cradle: return game.site == .hand ? "Put back" : "Cradle"
        case .middle: return game.chapter.middle
        case .receiver: return game.chapter.receiver
        case .hand: return game.chapter.artifact
        }
    }

    var body: some View {
        if !session.crossing, session.sheet == nil, game.chapter.isRoom, !game.sealed,
            site != .middle || game.chapter != .scriptorium
        {
            control
        }
    }

    private var control: some View {
        Button {
            session.act(.tap(site))
        } label: {
            HStack(spacing: 9) {
                Image(systemName: game.site == site ? "hand.tap" : "circle.dotted")
                Text(title)
            }
            .font(.system(size: 19, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.8)
            .foregroundStyle(game.site == site ? Color.gold : Color.tide)
            .frame(width: 181, height: 41)
            .background(Color.abyss.opacity(0.95), in: .capsule)
            .overlay { Capsule().strokeBorder(Color.gold.opacity(0.46), lineWidth: 1) }
        }
        .buttonStyle(.plain)
        .accessibilityLabel(title)
        .accessibilityIdentifier(site.rawValue)
        .disabled(game.site != site && game.site != .hand)
    }
}
