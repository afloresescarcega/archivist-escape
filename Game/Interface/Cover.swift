import SwiftUI

struct Cover: View {
    let session: Session
    @Environment(\.openImmersiveSpace) private var open
    @Environment(\.dismissWindow) private var dismissWindow
    @State private var guide = false
    @State private var entering = false
    @State private var error = false
    @State private var confirm = false
    private var resume: Bool { session.started && session.game.chapter != .escaped }

    var body: some View {
        ZStack {
            Color.abyss
            Image("Observatory")
                .resizable()
                .scaledToFill()
                .accessibilityHidden(true)
            LinearGradient(
                stops: [
                    .init(color: Color.abyss.opacity(0.69), location: 0),
                    .init(color: Color.black.opacity(0.42), location: 0.36),
                    .init(color: .clear, location: 0.72),
                ], startPoint: .leading, endPoint: .trailing)
            VStack(alignment: .leading, spacing: 0) {
                HStack(spacing: 15) {
                    Seal().frame(width: 42, height: 42)
                    Inscription("Pelagos   /   Civic Archive", size: 14)
                    Spacer()
                    RoundButton(
                        title: session.sound ? "Mute sound" : "Enable sound",
                        symbol: session.sound ? "speaker.wave.2.fill" : "speaker.slash.fill"
                    ) {
                        session.sound.toggle()
                    }
                }
                Spacer()
                title
                Text(
                    resume
                        ? "\(session.game.completed) of 4 archives secured.\n\(session.game.chapter.title) awaits."
                        : "You are Archivist 07, the last machine on the life-support grid. Save the city’s memory before the void takes it."
                )
                .font(.system(size: 21, weight: .regular))
                .lineSpacing(5)
                .foregroundStyle(Color.parchment.opacity(0.9))
                .frame(width: 424, alignment: .leading)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.top, 23)
                Spacer()
                HStack(spacing: 15) {
                    CommandButton(
                        title: entering
                            ? "Opening…" : resume ? "Continue" : session.started ? "Begin again" : "Begin passage",
                        symbol: "arrow.right", primary: true
                    ) { enter() }
                    .accessibilityIdentifier("begin")
                    CommandButton(title: "Field guide", symbol: "book") { guide = true }
                }.disabled(entering)
                HStack(spacing: 9) {
                    Image(systemName: error ? "exclamationmark.triangle" : "visionpro")
                    Text(
                        error
                            ? "Close any other immersive experience, then try again."
                            : "Full immersion  ·  Play seated or standing")
                    if resume {
                        Button("Start over") { confirm = true }
                            .font(.system(size: 16, weight: .medium))
                            .buttonStyle(.borderless)
                    }
                }
                .font(.system(size: 16))
                .foregroundStyle(Color.parchment.opacity(0.79))
                .frame(height: 48)
                .padding(.top, 10)
            }
            .padding(.horizontal, 62)
            .padding(.top, 46)
            .padding(.bottom, 29)
            .frame(width: 1100, height: 650)
            .allowsHitTesting(!guide)
            if guide {
                Color.black.opacity(0.57)
                FieldGuide { guide = false }
            }
        }
        .frame(width: 1100, height: 650)
        .clipShape(RoundedRectangle(cornerRadius: 44, style: .continuous))
        .overlay { RoundedRectangle(cornerRadius: 44, style: .continuous).strokeBorder(.white.opacity(0.18)) }
        .foregroundStyle(Color.parchment)
        .alert("Replace this passage?", isPresented: $confirm) {
            Button("Cancel", role: .cancel) {}
            Button("Start over", role: .destructive) { enter(restart: true) }
        } message: {
            Text("Your saved chamber, recovered fragments and the voices you’ve met will be cleared.")
        }
    }

    private var title: some View {
        VStack(alignment: .leading, spacing: -17) {
            Text("The Last").font(.system(size: 83, weight: .regular, design: .serif)).tracking(-3)
            Text("Index").font(.system(size: 116, weight: .regular, design: .serif)).tracking(-4)
                .foregroundStyle(Color.gold)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("The Last Index")
    }

    private func enter(restart: Bool = false) {
        guard !entering, !session.immersed else { return }
        entering = true
        error = false
        Task {
            defer { entering = false }
            switch await open(id: "pelagos") {
            case .opened:
                session.begin(newGame: restart || !resume)
                session.immersed = true
                dismissWindow(id: "library")
            case .userCancelled: break
            default: error = true
            }
        }
    }
}

struct FieldGuide: View {
    let close: () -> Void
    var body: some View {
        VStack(alignment: .leading, spacing: 15) {
            HStack {
                Inscription("Operator handbook")
                Spacer()
                RoundButton(title: "Close guide", symbol: "xmark", action: close)
            }
            Text("Working the index").font(.system(size: 40, design: .serif))
            row(
                "hand.pinch", "Use your hands",
                "There are no buttons in the rooms. Pinch and hold to take hold of things. Carry them, turn them, or pull them toward you: the book, the open arch, the brass seal that pauses."
            )
            row(
                "arrow.up.left.and.arrow.down.right", "Change scale",
                "Hold an object with one hand, pinch with the other and stretch.")
            row(
                "bell", "Listen to the locks",
                "Some locks show a row of rings. Shake or tap the object you’re holding at each size, in the order the bead runs."
            )
            row(
                "magnifyingglass", "Look outside",
                "Take the reading glass from under the book and hold it up to a window. Keep it steady on anything that seems wrong."
            )
            row(
                "ear", "Ask for help",
                "Cup a hand to your ear, or pinch the plaque on the table. Do it again to hear more. Lights in the room are residents. Reach out and touch one, or pinch it."
            )
            row("doc.plaintext", "Finish with a page", "Pinch it and toss it away. Progress saves automatically.")
        }
        .frame(width: 640)
        .padding(.horizontal, 39).padding(.vertical, 28)
        .enamel()
    }
    private func row(_ symbol: String, _ title: String, _ body: String) -> some View {
        HStack(alignment: .top, spacing: 20) {
            Image(systemName: symbol).foregroundStyle(Color.gold).font(.title2).frame(width: 30)
            VStack(alignment: .leading, spacing: 4) {
                Text(title).font(.headline)
                Text(body).font(.system(size: 18)).foregroundStyle(Color.parchment.opacity(0.85)).lineSpacing(2)
            }
        }
    }
}
