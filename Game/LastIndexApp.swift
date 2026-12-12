import SwiftUI

@main
struct LastIndexApp: App {
    @State private var session = Session()
    @Environment(\.scenePhase) private var phase

    var body: some Scene {
        WindowGroup(id: "library") {
            Cover(session: session)
        }
        .windowStyle(.plain)
        .windowResizability(.contentSize)
        .defaultSize(width: 1100, height: 650)
        .onChange(of: phase, initial: true) { _, phase in session.music(phase == .active) }

        ImmersiveSpace(id: "pelagos") {
            Observatory(session: session)
        }
        .immersionStyle(selection: .constant(.full), in: .full)
    }
}
