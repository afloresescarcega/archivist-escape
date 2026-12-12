import SwiftUI

struct Folio: View {
    let session: Session
    let page: Sheet
    let leave: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 21) {
            switch page {
            case .record(let index): record(index)
            case .manifest: manifest
            case .hint:
                header("Operator assistance", session.game.chapter.title)
                prose(session.game.hint)
                Divider()
                Text(
                    "Hold a pinch to carry. Release at a green rim to place. Use two hands or the dial to change scale."
                )
                .font(.system(size: 20)).foregroundStyle(Color.tide)
            case .settings: settings
            case .reset:
                header("Local restoration", "Reset this chamber?")
                prose("Earlier archives and recovered fragments will be kept.")
                HStack {
                    CommandButton(title: "Keep playing", symbol: "arrow.uturn.backward") { session.sheet = nil }
                    CommandButton(title: "Reset room", symbol: "arrow.counterclockwise", primary: true) {
                        session.sheet = nil
                        session.act(.restart)
                    }
                }
            case .farewell:
                header("Passage complete   /   04 of 04", "The last index", close: false)
                prose(
                    "The city fits in your hand. A kettle coming to the boil. A wheel skipping a tooth. A thousand people holding the same note.\n\nYou send the usual roll call. This time, you leave the line open."
                )
                HStack {
                    CommandButton(title: "Read fragments", symbol: "book") { session.showLog(session.latest) }
                    CommandButton(title: "Return to title", symbol: "arrow.right", primary: true, action: leave)
                }
            }
        }
        .frame(width: 556, alignment: .leading)
        .padding(36)
        .enamel()
    }

    @ViewBuilder private func header(_ eyebrow: String, _ title: String, close: Bool = true) -> some View {
        HStack {
            Inscription(eyebrow, size: 15)
            Spacer()
            if close {
                RoundButton(title: "Close", symbol: "xmark") {
                    session.sheet = session.game.chapter == .escaped ? .farewell : nil
                }
            }
        }
        Text(title).font(.system(size: 40, weight: .regular, design: .serif))
    }

    private func prose(_ body: String) -> some View {
        Text(body).font(.system(size: 24, design: .serif)).lineSpacing(6).fixedSize(
            horizontal: false, vertical: true)
    }

    @ViewBuilder private var manifest: some View {
        header("Life support   /   Archivist 07", "Carry crystal")
        ForEach(Chapter.allCases.filter(\.isRoom), id: \.rawValue) { room in
            let saved = room.rawValue < session.game.completed
            HStack(alignment: .top, spacing: 18) {
                Image(systemName: saved ? "diamond.fill" : "diamond")
                    .foregroundStyle(saved ? Color.tide : Color.gold)
                VStack(alignment: .leading, spacing: 5) {
                    Inscription(room.archive, size: 16)
                    Text(saved ? room.operatorNote : "Awaiting transfer")
                        .font(.system(size: 21, design: .serif))
                        .foregroundStyle(Color.parchment.opacity(saved ? 1 : 0.6))
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
        }
    }

    @ViewBuilder private func record(_ index: Int) -> some View {
        let record = Fragment.all[index]
        header(String(format: "Fragment   %02d  /  %02d", index + 1, Fragment.all.count), record.owner)
        Text(record.source).font(.system(size: 18, weight: .medium)).foregroundStyle(Color.tide)
        prose("“\(record.text)”")
        Divider().overlay(Color.gold.opacity(0.42))
        HStack {
            RoundButton(title: "Previous fragment", symbol: "chevron.left") { session.showLog(index - 1) }.disabled(
                index == 0)
            Spacer()
            ForEach(0...session.latest, id: \.self) { n in
                Image(systemName: n == index ? "diamond.fill" : "diamond").foregroundStyle(Color.gold).font(
                    .footnote)
            }
            Spacer()
            RoundButton(title: "Next fragment", symbol: "chevron.right") { session.showLog(index + 1) }.disabled(
                index == session.latest)
        }
    }

    @ViewBuilder private var settings: some View {
        @Bindable var bindable = session
        header("Progress saved on device", "Passage paused")
        Toggle("Sound", isOn: $bindable.sound)
        Toggle("Reduce motion", isOn: $bindable.still)
        HStack {
            CommandButton(title: "Recenter", symbol: "scope") {
                session.recenter += 1
                session.sheet = nil
            }
            if !session.game.sealed {
                CommandButton(title: "Reset chamber", symbol: "arrow.counterclockwise") { session.sheet = .reset }
            }
        }
        Divider()
        HStack {
            CommandButton(title: "Return to title", symbol: "house", action: leave)
            Spacer()
            CommandButton(title: "Resume", symbol: "play.fill", primary: true) { session.sheet = nil }
        }
    }
}
