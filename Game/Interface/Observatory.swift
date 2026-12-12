import ARKit
import RealityKit
import SwiftUI

@MainActor @Observable
private final class Stage {
    let anchor: Entity = {
        let origin = Entity()
        origin.position = V(0, 1.62, 0)
        return origin
    }()
    @ObservationIgnored private let tracking = ARKitSession()
    @ObservationIgnored private let provider = WorldTrackingProvider()
    @ObservationIgnored private var handSession: ARKitSession?
    @ObservationIgnored private var hands: HandTrackingProvider?

    func senseWater(in chapter: Chapter?) async {
        handSession?.stop()
        hands = nil
        handSession = nil
        guard chapter?.usesWater == true, HandTrackingProvider.isSupported else { return }
        let tracking = ARKitSession()
        let permission = await tracking.requestAuthorization(for: [.handTracking])
        guard !Task.isCancelled, permission[.handTracking] == .allowed else { return }
        let fingers = HandTrackingProvider()
        do {
            try await tracking.run([fingers])
            guard !Task.isCancelled else {
                tracking.stop()
                return
            }
            handSession = tracking
            hands = fingers
        } catch {
            tracking.stop()
        }
    }

    func update(_ dt: TimeInterval, session: Session) {
        if let crossing {
            let before = crossing.time
            crossing.update(dt)
            session.travel(from: before, to: crossing.time)
            if crossing.time.done, let room = crossing.destination {
                self.crossing = nil
                current = room
                session.arrive()
            }
            return
        }
        guard let room = current else { return }
        if !stationary { room.animate(dt) }
        guard let tide = room.tide, tide.active else { return }
        let now = CACurrentMediaTime()
        func localPosition(_ pose: simd_float4x4) -> V {
            let point = pose.columns.3
            return anchor.convert(position: V(point.x, point.y, point.z), from: nil)
        }
        var head = V.zero
        if provider.state == .running, let device = provider.queryDeviceAnchor(atTimestamp: now), device.isTracked {
            head = localPosition(device.originFromAnchorTransform)
        }
        func fingertip(_ hand: HandAnchor?) -> V? {
            guard let hand, hand.isTracked, let joints = hand.handSkeleton else { return nil }
            let index = joints.joint(.indexFingerTip)
            guard index.isTracked else { return nil }
            return localPosition(hand.originFromAnchorTransform * index.anchorFromJointTransform)
        }
        let sample = hands?.state == .running ? hands?.handAnchors(at: now) : nil
        let object =
            room.game.site == .hand
            ? room.parts[.artifact].map {
                $0.position - up * (0.115 * $0.scale.y)
            } : nil
        tide.tick(
            min(Float(dt), 0.05), game: room.game, head: head, left: fingertip(sample?.leftHand),
            right: fingertip(sample?.rightHand), object: object)
    }

    // Sample only at entry and on explicit recenter. Do not tilt the floor with the viewer.
    func align() async {
        guard WorldTrackingProvider.isSupported else { return }
        if provider.state == .initialized {
            do { try await tracking.run([provider]) } catch { return }
        }
        for _ in 0..<30 {
            guard !Task.isCancelled else { return }
            if provider.state == .running,
                let device = provider.queryDeviceAnchor(atTimestamp: CACurrentMediaTime()), device.isTracked,
                device.originFromAnchorTransform.columns.3.y > 0.25
            {
                let pose = device.originFromAnchorTransform
                let head = pose.columns.3
                anchor.position = V(head.x, head.y, head.z)
                anchor.orientation = turn(atan2(pose.columns.2.x, pose.columns.2.z))
                return
            }
            try? await Task.sleep(for: .milliseconds(20))
        }
    }

    func stop() {
        subscription?.cancel()
        handSession?.stop()
        hands = nil
        tracking.stop()
    }

    var current: Gallery?
    var failed = false
    @ObservationIgnored var subscription: EventSubscription?
    @ObservationIgnored private var palette: Palette?
    @ObservationIgnored private var corridor: PassageScene?
    @ObservationIgnored private var crossing: Crossing?
    @ObservationIgnored var stationary = false

    func prepare(_ game: Archive, session: Session, reduced: Bool) async {
        do {
            if palette == nil, let directory = Bundle.main.resourceURL {
                palette = try await Palette(in: directory)
            }
            guard let palette else {
                failed = true
                return
            }
            try Task.checkCancellation()
            if session.crossing, let current {
                if !reduced && corridor == nil {
                    corridor = try? PassageScene(palette: palette)
                    if let corridor { anchor.addChild(corridor.root) }
                }
                crossing = Crossing(from: current, to: game.chapter, using: reduced ? nil : corridor)
            }
            let room = try await Gallery(game, palette: palette)
            try Task.checkCancellation()
            room.tide?.onImpact = { [weak session] event in session?.splash(event) }
            if let crossing {
                crossing.prepare(room)
                anchor.addChild(room.root)
            } else {
                current?.root.removeFromParent()
                anchor.addChild(room.root)
                current = room
                if session.crossing { session.arrive() }
            }
        } catch is CancellationError {
            return
        } catch {
            crossing = nil
            corridor?.root.isEnabled = false
            current?.root.reveal(1)
            failed = true
            print("Unable to assemble chamber: \(error)")
        }
    }

    func present(_ attachments: RealityViewAttachments, session: Session, reduced: Bool) {
        let game = session.game
        let ready = current?.game.chapter == game.chapter
        let playing = ready && session.sheet == nil && !failed && !session.crossing
        current?.tide?.atRest = reduced
        if ready, current?.game != game || reduced != stationary {
            current?.sync(game, animated: !reduced)
        }
        stationary = reduced
        func attach(_ id: String, _ point: V, _ width: Float, _ enabled: Bool) {
            guard let e = attachments.entity(for: id) else { return }
            if e.parent !== anchor { anchor.addChild(e) }
            e.isEnabled = enabled
            guard enabled else { return }
            let measured = e.attachment.bounds.extents.x
            e.scale = V(repeating: width / (measured > 0 ? measured : width))
            e.look(at: .zero, from: point, relativeTo: anchor, forward: .positiveZ)
        }
        attach("console", V(0, -0.434, -1.035), 0.815, playing)
        attach("folio", V(0, 0, -0.955), 0.73, session.sheet != nil && !failed)
        attach("status", V(0, 0, -1.18), 0.58, (!ready && !session.crossing) || failed)
        let choosing = playing && game.chapter.isRoom && !game.sealed
        for site in [Site.cradle, .middle, .receiver] {
            let p = Layout.socket(site)
            let position = V(p.x, -0.367, p.z + 0.267)
            let available = site != .middle || game.chapter != .scriptorium
            attach(site.rawValue, position, site == .middle ? 0.33 : 0.272, choosing && available)
        }
        current?.parts[.artifact]?.isEnabled = playing && !game.sealed
    }
}

struct Observatory: View {
    let session: Session
    @Environment(\.openWindow) private var openWindow
    @Environment(\.dismissImmersiveSpace) private var dismiss
    @Environment(\.accessibilityReduceMotion) private var reduced
    @State private var stage = Stage()
    @GestureState private var pinching = false
    @GestureState private var scaling = false
    @State private var magnifyStart: Int?
    @State private var leaving = false

    private var stationary: Bool { reduced || session.still }

    var body: some View {
        RealityView { content, _ in
            content.add(stage.anchor)
            let model = session
            stage.subscription = content.subscribe(to: SceneEvents.Update.self) { [weak world = stage] event in
                guard model.sheet == nil else { return }
                world?.update(event.deltaTime, session: model)
            }
        } update: { _, attachments in
            stage.present(attachments, session: session, reduced: stationary)
        } attachments: {
            Attachment(id: "console") {
                if stage.current?.game.chapter == session.game.chapter && session.sheet == nil && !session.crossing
                {
                    Console(session: session)
                }
            }
            Attachment(id: "folio") {
                if let sheet = session.sheet { Folio(session: session, page: sheet, leave: leave) }
            }
            Attachment(id: "status") {
                if stage.failed || (stage.current?.game.chapter != session.game.chapter && !session.crossing) {
                    VStack(spacing: 16) {
                        if stage.failed {
                            Text("This chamber couldn’t be opened. Your progress is saved.")
                            CommandButton(title: "Return to title", symbol: "house", action: leave)
                        } else {
                            ProgressView()
                            Inscription("Reconstructing  /  " + session.game.chapter.title)
                        }
                    }.padding(32).enamel()
                }
            }
            Attachment(id: Site.cradle.rawValue) { SiteButton(session: session, site: .cradle) }
            Attachment(id: Site.middle.rawValue) { SiteButton(session: session, site: .middle) }
            Attachment(id: Site.receiver.rawValue) { SiteButton(session: session, site: .receiver) }
        }
        .gesture(handling)
        .simultaneousGesture(sizing)
        .onChange(of: pinching) { _, active in
            if !active { cancelGrip() }
        }
        .onChange(of: scaling) { _, active in
            if !active { magnifyStart = nil }
        }
        .onChange(of: session.sheet) { _, sheet in
            if sheet != nil { cancelGrip() }
        }
        .task(id: session.game.chapter) {
            await stage.prepare(session.game, session: session, reduced: stationary)
        }
        .task(id: session.crossing ? nil : session.game.chapter) {
            await stage.senseWater(in: session.crossing ? nil : session.game.chapter)
        }
        .task { await session.connectSound(to: stage.anchor) }
        .task(id: session.recenter) { await stage.align() }
        .onDisappear {
            stage.stop()
            if session.immersed && !leaving { openWindow(id: "library") }
            session.leave()
        }
    }

    private func tap(_ entity: Entity) {
        guard session.sheet == nil, !session.busy, let part = Part(rawValue: entity.name) else { return }
        switch part {
        case .cradle: session.act(.tap(.cradle))
        case .middle: session.act(.tap(.middle))
        case .receiver: session.act(.tap(.receiver))
        case .journal: session.openJournal()
        case .carrier: session.inspectCrystal()
        case .passage: session.act(.cross)
        case .model: session.act(session.game.canEscape ? .cross : .shrink)
        default: break
        }
    }

    private var handling: some Gesture {
        DragGesture(minimumDistance: 0)
            .targetedToAnyEntity()
            .updating($pinching) { event, active, _ in
                active = event.entity.name == Part.artifact.rawValue
            }
            .onChanged { drag($0, released: false) }
            .onEnded { drag($0, released: true) }
    }

    private func drag(_ event: EntityTargetValue<DragGesture.Value>, released: Bool) {
        guard let room = stage.current, session.sheet == nil, !session.busy else { return }
        guard event.entity === room.parts[.artifact] else {
            if released && hypot(event.translation.width, event.translation.height) < 30 { tap(event.entity) }
            return
        }
        let delta = event.convert(event.translation3D, from: .local, to: room.architecture)
        room.carry(delta, state: session.game, released: released, animated: !stationary) { action in
            session.act(action)
            return session.game
        }
    }

    private func cancelGrip() {
        stage.current?.releaseGrip(session.game, suspend: false, animated: !stationary)
    }

    private var sizing: some Gesture {
        MagnifyGesture(minimumScaleDelta: 0.06)
            .targetedToAnyEntity()
            .updating($scaling) { _, active, _ in active = true }
            .onChanged { event in
                guard event.entity === stage.current?.parts[.artifact], session.sheet == nil, !session.busy else {
                    return
                }
                if session.game.chapter == .confluence && session.game.primed { return }
                if session.game.site != .hand { session.act(.tap(session.game.site)) }
                guard session.game.site == .hand else { return }
                let start = magnifyStart ?? session.game.measure.rawValue
                magnifyStart = start
                let steps = Int((log2(max(0.1, event.magnification)) / 0.85).rounded())
                if let size = Measure(rawValue: max(0, min(2, start + steps))), size != session.game.measure {
                    session.act(.resize(size))
                }
            }
            .onEnded { _ in magnifyStart = nil }
    }

    private func leave() {
        guard !leaving else { return }
        leaving = true
        openWindow(id: "library")
        Task { await dismiss() }
    }
}
