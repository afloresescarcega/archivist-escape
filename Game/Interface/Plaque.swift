import SwiftUI

// A line of engraved text. Nothing on it can be pressed: the room is the interface.
struct Plaque: View {
    let session: Session
    private var game: Archive { session.game }

    private var message: String {
        if session.transferring { return "Hold still. The crystal is writing." }
        return session.notice.isEmpty ? game.objective : session.notice
    }

    var body: some View {
        VStack(spacing: 7) {
            HStack {
                Inscription(game.chapter.title, size: 13)
                Spacer()
                Diamonds(count: game.completed)
            }
            Text(message)
                .font(.system(size: 23, weight: .medium, design: .serif))
                .lineSpacing(2)
                .multilineTextAlignment(.center)
                .foregroundStyle(session.notice.isEmpty ? Color.parchment : Color.gold)
                .frame(maxWidth: .infinity)
                .fixedSize(horizontal: false, vertical: true)
                .accessibilityIdentifier("objective")
            let tally = session.choir.tally(game)
            if !tally.isEmpty {
                Text(tally).font(.system(size: 17, weight: .medium)).foregroundStyle(Color.tide)
            }
        }
        .padding(.horizontal, 30).padding(.vertical, 20)
        .frame(width: 520)
        .enamel(24)
        .contentShape(.hoverEffect, .rect(cornerRadius: 24))
        .contentShape(.rect(cornerRadius: 24))
    }
}

struct Diamonds: View {
    let count: Int

    var body: some View {
        HStack(spacing: 5) {
            ForEach(0..<4) { index in
                Image(systemName: index < count ? "diamond.fill" : "diamond")
                    .font(.system(size: 12))
                    .foregroundStyle(index < count ? Color.tide : Color.gold)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(count) of 4 archives saved")
    }
}

extension Session {
    func title(of site: Site) -> String {
        if game.site == site { return game.chapter.artifact }
        switch site {
        case .cradle: return game.site == .hand ? "Put back" : "Cradle"
        case .middle: return game.chapter.middle
        case .receiver: return game.chapter.receiver
        case .hand: return game.chapter.artifact
        }
    }
}

// Names a mount. It isn't a button.
struct Nameplate: View {
    let session: Session
    let site: Site

    var body: some View {
        Text(session.title(of: site))
            .font(.system(size: 19, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.8)
            .foregroundStyle(session.game.site == site ? Color.gold : Color.tide)
            .padding(.horizontal, 16)
            .frame(height: 32)
            .background(Color.abyss.opacity(0.85), in: .rect(cornerRadius: 6))
            .frame(width: 197, height: 44)
            .allowsHitTesting(false)
            .accessibilityHidden(true)
    }
}

// What a resident says, what a voice whispers, or a line in the archivist's own log.
struct CaptionCard: View {
    let session: Session
    let caption: Caption

    var body: some View {
        VStack(alignment: .leading, spacing: 9) {
            switch caption {
            case .resident(let id):
                let who = Resident.all[id]
                heading(
                    who.name, who.trade,
                    tally: "\(session.choir.count(in: who.chapter)) / \(Resident.of(who.chapter).count)")
                line("“\(who.line)”")
            case .whisper(let text):
                heading("A voice at your ear", "Keep listening for more")
                line("“\(text)”")
            case .sight(let sight):
                HStack {
                    Inscription("Archivist 07   /   Log")
                    Spacer()
                    count("\(session.vigil.seen.count) / \(Sighting.all.count)")
                }
                line(sight.line)
            }
        }
        .padding(26)
        .frame(width: 470, alignment: .leading)
        .enamel(26)
        .allowsHitTesting(false)
        .accessibilityElement(children: .combine)
        .accessibilityIdentifier("caption")
    }

    @ViewBuilder private func heading(_ name: String, _ trade: String, tally: String? = nil) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            HStack(alignment: .firstTextBaseline) {
                Text(name).font(.system(size: 25, weight: .medium, design: .serif)).foregroundStyle(Color.gold)
                Spacer()
                if let tally { count(tally) }
            }
            Text(trade).font(.system(size: 17, weight: .medium)).foregroundStyle(Color.tide)
        }
    }

    private func count(_ text: String) -> some View {
        Text(text).font(.system(size: 16)).foregroundStyle(Color.gold.opacity(0.8))
    }

    private func line(_ text: String) -> some View {
        Text(text).font(.system(size: 23, design: .serif)).lineSpacing(4).fixedSize(
            horizontal: false, vertical: true)
    }
}
