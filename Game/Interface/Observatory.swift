import RealityKit
import SwiftUI

struct Observatory: View {
    let session: Session
    @Environment(\.openWindow) private var openWindow
    @Environment(\.dismissImmersiveSpace) private var dismiss
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.accessibilityVoiceOverEnabled) private var voiceOver
    @PhysicalMetric(from: .meters) private var meter = 1
    @State private var stage: Stage
    @State private var tracker = Tracker()
    @State private var subscriptions = [EventSubscription]()
    @State private var space: RealityViewContent?
    @State private var leaving = false

    init(session: Session) {
        self.session = session
        _stage = State(initialValue: Stage(session: session))
    }

    private var reduced: Bool { reduceMotion || session.still }

    var body: some View {
        RealityView { content, attachments in
            content.add(stage.anchor)
            stage.anchor.addChild(Self.backdrop())
            hang(attachments)
            subscribe(to: content)
            space = content
        } update: { _, attachments in
            hang(attachments)
            stage.reduced = reduced
            stage.describe()
        } attachments: {
            Attachment(id: Stage.Panel.plaque) {
                if stage.playing {
                    Plaque(session: session)
                        .hoverEffect(.highlight)
                        .onTapGesture { stage.whisper() }
                        .accessibilityElement(children: .combine)
                        .accessibilityIdentifier("plaque")
                        .accessibilityAction(named: "Listen for a voice") { stage.whisper() }
                }
            }
            Attachment(id: Stage.Panel.folio) {
                if let sheet = session.sheet {
                    Folio(session: session, page: sheet, leave: leave)
                        .gesture(tossing)
                        .accessibilityAction(.escape) { session.dismiss() }
                        .accessibilityAction(named: "Toss this page away") { session.dismiss() }
                }
            }
            Attachment(id: Stage.Panel.status) {
                if stage.failed || (!stage.settled && !session.crossing) { status }
            }
            Attachment(id: Stage.Panel.caption) {
                if let caption = stage.caption { CaptionCard(session: session, caption: caption) }
            }
            Attachment(id: Stage.Panel.cradle) { Nameplate(session: session, site: .cradle) }
            Attachment(id: Stage.Panel.middle) { Nameplate(session: session, site: .middle) }
            Attachment(id: Stage.Panel.receiver) { Nameplate(session: session, site: .receiver) }
        }
        .gesture(handling)
        .onChange(of: session.notice) { _, notice in announce(notice) }
        .onChange(of: stage.caption) { _, caption in announce(caption?.spoken ?? "") }
        .task(id: session.game.chapter) {
            stage.reduced = reduced
            await stage.prepare(in: Bundle.main.resourceURL)
        }
        .task { await session.connectSound(to: stage.anchor) }
        .task(id: session.recenter) { await tracker.align(stage.anchor) }
        .task { await tracker.reach() }
        .task { await rehearse() }
        .onDisappear {
            for subscription in subscriptions { subscription.cancel() }
            tracker.stop()
            stage.close()
            if session.immersed && !leaving { openWindow(id: "library") }
            session.leave()
        }
    }

    private var status: some View {
        VStack(spacing: 16) {
            if stage.failed {
                Text("This chamber couldn’t be opened. Your progress is saved.")
                CommandButton(title: "Return to title", symbol: "house", action: leave)
            } else {
                ProgressView()
                Inscription("Reconstructing  /  " + session.game.chapter.title)
            }
        }
        .padding(32)
        .enamel()
    }

    // MARK: Scene

    private func hang(_ attachments: RealityViewAttachments) {
        for panel in Stage.Panel.allCases {
            guard let entity = attachments.entity(for: panel), stage.faces[panel]?.entity !== entity else {
                continue
            }
            entity.name = panel.rawValue
            entity.isEnabled = false
            stage.anchor.addChild(entity)
            let corner: Double? =
                switch panel {
                case .plaque: 24
                case .caption: 26
                case .folio, .status: 32
                default: nil
                }
            stage.faces[panel] = .init(entity: entity, corner: corner.map { Float($0 / meter) }) { [weak entity] in
                entity?.attachment.bounds.extents ?? .zero
            }
        }
    }

    private func subscribe(to content: RealityViewContent) {
        subscriptions = [
            content.subscribe(to: SceneEvents.Update.self) { [stage, tracker] event in
                stage.senses = tracker.sense(from: stage.anchor)
                stage.frame(event.deltaTime)
            },
            content.subscribe(to: AccessibilityEvents.Activate.self) { [stage] in stage.activate(Handle($0.entity))
            },
            content.subscribe(to: AccessibilityEvents.Increment.self) { [stage] in
                stage.adjust(Handle($0.entity), 1)
            },
            content.subscribe(to: AccessibilityEvents.Decrement.self) { [stage] in
                stage.adjust(Handle($0.entity), -1)
            },
            content.subscribe(to: AccessibilityEvents.CustomAction.self) { [stage] in stage.perform($0.key) },
        ]
    }

    // Catches pinches that aren't aimed at anything, for the water and for a second hand.
    private static func backdrop() -> Entity {
        let walls = Entity()
        walls.name = "backdrop"
        let r: Float = 6
        let shapes = [right, up, front].flatMap { axis in
            [-r, r].map { side in
                ShapeResource.generateBox(size: (V.one - axis) * (2 * r) + axis * 0.1)
                    .offsetBy(translation: axis * side)
            }
        }
        walls.components.set(CollisionComponent(shapes: shapes, mode: .trigger, filter: .init(group: [], mask: [])))
        walls.components.set(InputTargetComponent())
        return walls
    }

    // MARK: Hands

    private var handling: some Gesture {
        SpatialEventGesture()
            .onChanged { events in
                var ended = [Pinch]()
                var active = [Pinch]()
                for event in events {
                    guard let pinch = pinch(event) else { continue }
                    if event.phase == .active { active.append(pinch) } else { ended.append(pinch) }
                }
                stage.feel(active, ended: ended)
            }
            .onEnded { events in
                stage.feel([], ended: events.compactMap(pinch))
                stage.letGo()
            }
    }

    private func pinch(_ event: SpatialEventCollection.Event) -> Pinch? {
        guard let space else { return nil }
        let pose = event.inputDevicePose?.pose3D
        let at = space.convert(event.location3D, from: .local, to: stage.anchor)
        // Only the start of a pinch chooses what it holds.
        let known = stage.hands.pinches[event.id]?.handle
        return Pinch(
            id: event.id, handle: known ?? Handle(event.targetedEntity ?? stage.struck(at)), at: at,
            hand: pose.map { space.convert($0.position, from: .local, to: stage.anchor) },
            wrist: pose.map { space.convert($0.rotation, from: .local, to: stage.anchor) },
            direct: event.kind == .directPinch || event.kind == .touch)
    }

    // The page follows the hand, so measure against the room rather than the page.
    private var tossing: some Gesture {
        DragGesture(minimumDistance: 12, coordinateSpace: .immersiveSpace)
            .onChanged { stage.drag(page: offset($0), released: false) }
            .onEnded { stage.drag(page: offset($0), released: true) }
    }

    private func offset(_ drag: DragGesture.Value) -> V {
        let by = drag.translation3D
        let meters = V(Float(by.x / meter), Float(-by.y / meter), Float(by.z / meter))
        return stage.anchor.orientation.inverse.act(meters)
    }

    private func announce(_ text: String) {
        if voiceOver && !text.isEmpty { AccessibilityNotification.Announcement(text).post() }
    }

    private func leave() {
        guard !leaving else { return }
        leaving = true
        openWindow(id: "library")
        Task { await dismiss() }
    }

    private func rehearse() async {
        #if DEBUG
            guard ProcessInfo.processInfo.arguments.contains("-rehearse") else { return }
            while !stage.playing { try? await Task.sleep(for: .milliseconds(100)) }
            let player = Rehearsal(stage: stage) { try? await Task.sleep(for: .milliseconds(11)) }
            await player.playThrough()
        #endif
    }
}
