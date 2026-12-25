import Foundation
import RealityKit
import os
import simd

#if DEBUG
    private let handworkLog = Logger(subsystem: "LastIndex", category: "hands")
#endif

// What a pinch can close on.
enum Handle: Equatable {
    case part(Part)
    case tool(Tool)
    case resident(Int)
    case plaque
    case air
}

extension Handle {
    @MainActor
    init(_ entity: Entity?) {
        self = .air
        var next = entity
        while let e = next {
            if let part = Part(rawValue: e.name) {
                self = .part(part)
            } else if let tool = Tool(rawValue: e.name) {
                self = .tool(tool)
            } else if e.name == Stage.Panel.plaque.rawValue {
                self = .plaque
            } else if e.name.hasPrefix("resident-"), let id = Int(e.name.dropFirst(9)) {
                self = .resident(id)
            } else {
                next = e.parent
                continue
            }
            return
        }
    }
}

// One pinch, however it was made. Positions are in the player's space.
struct Pinch {
    let id: AnyHashable
    var handle: Handle  // What it began on.
    var at: V  // On the target at first. Then it follows the hand.
    var hand: V?  // Where the fingers really are.
    var wrist: Rotation?
    var direct = false  // The hand closed on the target itself, rather than looking at it.

    fileprivate mutating func follow(_ now: Pinch) {
        at = now.at
        hand = now.hand ?? hand
        wrist = now.wrist ?? wrist
    }
}

// What the player's hands are doing.
struct Handwork {
    // Doublings of the distance between two hands per scale step. The first step comes at
    // about 1.2 times the starting distance, the second at 1.8.
    static let stretch: Float = 0.56

    struct Drag {
        let id: AnyHashable
        var start: V
    }

    struct Stretch {
        let id: AnyHashable
        let span: Float
        var start: Measure?
        var at: V  // Where the object was held when the second hand joined.
    }

    struct Turning {
        let tool: Tool
        var twist = Twist()
        var rim: Rim?
        var last: V
        var wrist: Rotation?
        var roll: Float = 0
        var turned: Float = 0
        var told = false
    }

    enum Hauled { case passage, model, journal, carrier, seal }

    enum Hold {
        case twist(Turning)
        case haul(Hauled, from: V, pulled: Float)
        case crystal(Ray, hand: V?, distance: Float, home: Bool)
        case lens
    }

    fileprivate(set) var pinches = [AnyHashable: Pinch]()
    fileprivate(set) var drag: Drag?
    fileprivate(set) var second: Stretch?
    fileprivate(set) var hold: (id: AnyHashable, what: Hold)?
    fileprivate(set) var squeeze: (a: AnyHashable, b: AnyHashable, span: Float)?
    fileprivate(set) var ear = Ear()
    fileprivate(set) var page = V.zero  // How far the open page has been dragged.
    fileprivate var trail: Grip?
    fileprivate var fling: (velocity: V, age: Float)?

    // The machine being worked.
    var tool: Tool? {
        if case .twist(let turning) = hold?.what { turning.tool } else { nil }
    }

    // Where the reading glass is held up. The hand closes on the handle, so the glass sits just above.
    var lens: V? {
        guard case .lens = hold?.what, let pinch = hold.flatMap({ pinches[$0.id] }) else { return nil }
        return (pinch.hand ?? pinch.at) + up * 0.15
    }

    // A light under a pinch that's still closed.
    var beckoned: Int? {
        for pinch in pinches.values { if case .resident(let id) = pinch.handle { return id } }
        return nil
    }

    // Two pinches can start on the same spot, so only the hands themselves say how far apart they are.
    fileprivate func span(_ a: AnyHashable, _ b: AnyHashable) -> Float? {
        guard let a = pinches[a], let b = pinches[b] else { return nil }
        if let p = a.hand, let q = b.hand { return max(0.05, simd_distance(p, q)) }
        return 0.2 + simd_distance(a.at, b.at)
    }
}

extension Stage {
    // What a pinch landed on, for when the system reports only where. The spot is on the surface of
    // something, and the smallest thing there is the one that was meant.
    func struck(_ point: V) -> Entity? {
        var best: (entity: Entity, size: Float)?
        func search(_ entity: Entity) {
            guard entity.isEnabled else { return }
            if entity.components.has(InputTargetComponent.self),
                let shapes = entity.components[CollisionComponent.self]?.shapes
            {
                let p = entity.convert(position: point, from: anchor)
                let scale = entity.scale(relativeTo: anchor).max()
                for box in shapes.map({ $0.bounds })
                where box.distanceSquared(toPoint: p).squareRoot() * scale < 0.01 {
                    let size = simd_length(box.extents) * scale
                    if size < best?.size ?? .infinity { best = (entity, size) }
                }
            }
            for child in entity.children { search(child) }
        }
        search(anchor)
        return best?.entity
    }

    // Takes in every pinch the system reports. A pinch that vanishes has let go.
    func feel(_ pinches: [Pinch], ended: [Pinch]) {
        for pinch in pinches {
            guard var known = hands.pinches[pinch.id] else {
                hands.pinches[pinch.id] = pinch
                begin(pinch)
                continue
            }
            // The eyes may wander once the fingers close. What it began on is what it meant.
            known.follow(pinch)
            hands.pinches[pinch.id] = known
        }
        for pinch in ended {
            // A quick tug can finish between two frames.
            if hands.hold?.id == pinch.id {
                hands.pinches[pinch.id]?.follow(pinch)
                continueHold(0)
            }
            release(pinch.id)
        }
    }

    func letGo() { for id in Array(hands.pinches.keys) { release(id) } }

    // Drops everything where it was, as when a page opens or the player leaves.
    func cancelHands() {
        current?.releaseGrip(session.game, suspend: false, animated: animated)
        dropHold()
        hands.drag = nil
        hands.second = nil
        hands.squeeze = nil
    }

    // MARK: Taking hold

    private func begin(_ pinch: Pinch) {
        #if DEBUG
            handworkLog.debug("begin \(String(describing: pinch), privacy: .public)")
        #endif
        guard playing, !session.busy, let current else { return }
        // One hand can keep hold of the object while the other works a machine.
        if hands.hold == nil, grasp(pinch, onlyMachines: hands.drag != nil) { return }
        // A second hand stretches or compresses the object in the first hand.
        if let drag = hands.drag {
            guard hands.second == nil, let span = hands.span(drag.id, pinch.id), let held = hands.pinches[drag.id]
            else { return }
            hands.second = .init(id: pinch.id, span: span, at: held.at)
            return
        }
        if pinch.handle == .part(.artifact), current.parts[.artifact]?.isEnabled == true {
            hands.drag = .init(id: pinch.id, start: pinch.at)
            carry(released: false)
            return
        }
        // At the table your own body is what you're holding. Two hands press it smaller.
        if session.game.chapter == .table, let other = hands.pinches.keys.first(where: { $0 != pinch.id }),
            let span = hands.span(other, pinch.id)
        {
            dropHold()
            hands.squeeze = (other, pinch.id, span)
        }
    }

    private func grasp(_ pinch: Pinch, onlyMachines: Bool) -> Bool {
        switch pinch.handle {
        case .tool(.lens):
            // Light enough for the other hand while you carry something.
            hands.hold = (pinch.id, .lens)
        case .tool(let tool) where tool != .seal:
            guard let machines else { return false }
            var turning = Handwork.Turning(tool: tool, last: pinch.at, wrist: pinch.wrist)
            if !pinch.direct { turning.rim = Rim(grabbing: machines.face(tool, pinch.at)) }
            hands.hold = (pinch.id, .twist(turning))
        case .part(.prism) where !onlyMachines:
            guard current?.loose == true else { return false }
            let from = pinch.at - senses.head
            let ray = Ray(origin: senses.head, direction: simd_normalize(from))
            hands.hold = (pinch.id, .crystal(ray, hand: pinch.hand, distance: simd_length(from), home: false))
        default:
            let targets: [(Handle, Handwork.Hauled)] = [
                (.tool(.seal), .seal), (.part(.passage), .passage), (.part(.model), .model),
                (.part(.journal), .journal), (.part(.carrier), .carrier),
            ]
            guard !onlyMachines, let target = targets.first(where: { $0.0 == pinch.handle })?.1 else {
                return false
            }
            // At the table, two hands closing at once mean something else.
            if session.game.chapter == .table && hands.pinches.count > 1 { return false }
            hands.hold = (pinch.id, .haul(target, from: pinch.hand ?? pinch.at, pulled: 0))
        }
        return true
    }

    // MARK: Working

    // Runs once a frame, so a hand that has gone still is felt as still.
    func work(_ dt: Float) {
        if session.busy || session.sheet != nil, hands.drag != nil || hands.hold != nil || hands.squeeze != nil {
            cancelHands()
        }
        continueDrag()
        continueHold(dt)
        continueSqueeze()
        glide(dt)
        let listening = session.sheet == nil && !session.busy
        func hand(_ hand: Senses.Hand?) -> V? { hand.map { senses.inHead($0.palm) } }
        let heard = hands.ear.listen(
            left: listening && hands.pinches.isEmpty ? hand(senses.left) : V(0, -1, 0),
            right: listening && hands.pinches.isEmpty ? hand(senses.right) : V(0, -1, 0), dt: dt)
        if heard { whisper() }
    }

    private func continueHold(_ dt: Float) {
        guard let (id, what) = hands.hold, let pinch = hands.pinches[id] else { return }
        switch what {
        case .lens: break
        case .twist(let turning): twist(id, turning, pinch)
        case .haul(let target, let from, _):
            let pulled = haul(from: from, to: pinch.hand ?? pinch.at)
            hands.hold = (id, .haul(target, from: from, pulled: pulled))
            if let part = target.part { current?.strain(part, pulled) }
            guard pulled >= 1 else { return }
            dropHold()
            hauled(target)
        case .crystal(let ray, let hand, var distance, _):
            // It hangs on the line from the eye through the hand, and comes closer as you hold it.
            let berth = Layout.carrier - senses.head
            distance = approach(distance, simd_length(berth), 5, dt)
            var aim = pinch.at - senses.head
            if let hand, let now = pinch.hand {
                let moved = (now - hand) * (1.25 / max(0.3, simd_distance(hand, ray.origin)))
                aim = ray.direction + moved - ray.direction * simd_dot(moved, ray.direction)
            }
            aim = simd_normalize(aim)
            let home = acos(simd_clamp(simd_dot(aim, simd_normalize(berth)), -1, 1)) < 0.2
            current?.haulCrystal(home ? Layout.carrier : senses.head + aim * distance, animated: animated)
            hands.hold = (id, .crystal(ray, hand: hand, distance: distance, home: home))
        }
    }

    private func twist(_ id: AnyHashable, _ before: Handwork.Turning, _ pinch: Pinch) {
        guard let machines else { return }
        var turning = before
        let tool = turning.tool
        var offset = machines.face(tool, pinch.at)
        if var rim = turning.rim {
            offset = rim.move(offset - machines.face(tool, turning.last))
            turning.rim = rim
        }
        turning.last = pinch.at
        if let old = turning.wrist, let new = pinch.wrist {
            turning.roll += rolled(from: old, to: new, about: machines.tools[tool]!.orientation.act(front))
        }
        turning.wrist = pinch.wrist
        let turned = turning.twist.move(offset, roll: pinch.wrist == nil ? nil : turning.roll)
        turning.turned += turned
        hands.hold = (id, .twist(turning))
        guard tool == .valve else {
            machines.lean = turning.turned
            guard abs(turning.turned) >= overturned else { return }
            dropHold()
            session.act(.gravity)
            return
        }
        if crank(turned) || turning.told { return }
        guard abs(turning.turned) > 1 else { return }
        turning.told = true
        hands.hold = (id, .twist(turning))
        session.say(idleWheel)
    }

    var idleWheel: String {
        session.game.inverted
            ? "The wheel spins freely. The water has nowhere to stand."
            : "The wheel spins freely. Whatever comes in runs out through the drain."
    }

    // Turns the intake wheel. Returns whether it has anything to bite on.
    @discardableResult
    func crank(_ angle: Float) -> Bool {
        let game = session.game
        let ready = game.flooded || game.watertight
        let events =
            game.flooded
            ? session.valve.release(angle) : ready ? session.valve.turn(angle) : session.valve.spin(angle)
        let at = Tool.valve.place
        for event in events {
            switch event {
            case .tick: session.click(at: at)
            case .skip:
                session.thunk(at: at, 98)
                machines?.jolt(0.24)
            case .engage: session.thunk(at: at, 440 + 110 * Double(session.valve.pins))
            case .slip:
                session.thunk(at: at, 146.83)
                session.say("A pin slipped back.")
            case .open: session.act(.water)
            }
        }
        return ready
    }

    private func hauled(_ target: Handwork.Hauled) {
        switch target {
        case .seal: pause()
        case .journal: session.openJournal()
        case .carrier: session.inspectCrystal()
        case .passage: session.act(.cross)
        case .model: session.act(session.game.canEscape ? .cross : .shrink)
        }
    }

    private func continueSqueeze() {
        guard let (a, b, span) = hands.squeeze, let now = hands.span(a, b) else { return }
        let ratio = now / span
        guard ratio <= 0.6 || ratio >= 1.65 else { return }
        hands.squeeze = (a, b, now)
        session.scale(ratio < 1 ? -1 : 1)
    }

    // MARK: Carrying

    private func carry(released: Bool) {
        guard let drag = hands.drag, let pinch = hands.pinches[drag.id] else { return }
        current?.carry(
            pinch.at - drag.start, state: session.game, released: released, animated: animated, now: elapsed
        ) { [session] command in
            session.act(command)
            return session.game
        }
    }

    private func continueDrag() {
        guard let drag = hands.drag, let pinch = hands.pinches[drag.id] else { return }
        if var second = hands.second {
            // The object stays put while two hands stretch it, so it can't drift onto a mount.
            hands.drag?.start += pinch.at - second.at
            second.at = pinch.at
            hands.second = second
        }
        carry(released: false)
        guard let second = hands.second, let span = hands.span(drag.id, second.id) else { return }
        resize(by: span / second.span)
    }

    private func resize(by magnification: Float) {
        let game = session.game
        guard game.site == .hand, !(game.chapter == .confluence && game.primed) else { return }
        let start = hands.second?.start ?? game.measure
        hands.second?.start = start
        let steps = Int((log2(max(0.1, magnification)) / Handwork.stretch).rounded())
        if let size = Measure(rawValue: min(2, max(0, start.rawValue + steps))), size != game.measure {
            session.act(.resize(size))
        }
    }

    // MARK: Letting go

    private func release(_ id: AnyHashable) {
        guard let pinch = hands.pinches[id] else { return }
        #if DEBUG
            handworkLog.debug("end \(String(describing: pinch), privacy: .public)")
        #endif
        defer { hands.pinches[id] = nil }
        if let squeeze = hands.squeeze, squeeze.a == id || squeeze.b == id {
            hands.squeeze = nil
        } else if hands.hold?.id == id {
            releaseHold()
        } else if hands.second?.id == id {
            hands.second = nil
        } else if hands.drag?.id == id {
            if hands.second == nil {
                carry(released: true)
            } else {
                // Letting go mid-stretch leaves the object floating at its new size.
                current?.releaseGrip(session.game, suspend: true, animated: animated)
            }
            hands.drag = nil
            hands.second = nil
        } else {
            tap(pinch)
        }
    }

    private func tap(_ pinch: Pinch) {
        if case .resident(let id) = pinch.handle, settled {
            greet(id)
            return
        }
        guard playing, !session.busy else { return }
        if pinch.handle == .plaque {
            whisper()
        } else if pinch.handle == .air, let tide = current?.tide {
            // Pinching open water sends a ripple out from that spot.
            let aim = simd_normalize(pinch.at - senses.head)
            if let at = tide.meet(senses.head, aim) { tide.hit(Impact(point: at, voice: .fingertip, energy: 0.7)) }
        }
    }

    private func releaseHold() {
        guard let what = hands.hold?.what else { return }
        switch what {
        case .crystal(_, _, _, home: true):
            // Seal it before letting go, so the transfer starts from the hand.
            hands.hold = nil
            session.act(.serialize)
            present()
            current?.haulCrystal(nil, animated: true)
        case .haul(_, _, let pulled) where pulled < 0.15:
            dropHold()
            session.say("It gives a little. Keep hold and pull.")
        default: dropHold()
        }
    }

    // Lets go without finishing. Everything returns to where it was.
    private func dropHold() {
        guard let what = hands.hold?.what else { return }
        hands.hold = nil
        switch what {
        case .twist: machines?.lean = 0
        case .haul(let target, _, _): if let part = target.part { current?.strain(part, 0) }
        case .crystal: current?.haulCrystal(nil, animated: animated)
        case .lens: break
        }
    }

    // MARK: Pages

    var tossable: Bool { session.sheet != nil && session.sheet != .farewell && hands.fling == nil }

    // Moves the open page with the hand that has hold of it.
    func drag(page offset: V, released: Bool) {
        guard tossable else { return }
        var trail = hands.trail ?? Grip(origin: .zero, source: .hand)
        _ = trail.track(offset, at: elapsed)
        hands.trail = trail
        hands.page = offset
        guard released else { return }
        hands.trail = nil
        let velocity = trail.velocity(at: elapsed)
        let thrown = simd_length(velocity) > 0.7
        guard thrown || simd_length(offset) > 0.24 else {
            hands.page = .zero
            return
        }
        hands.fling = (thrown ? velocity : simd_normalize(offset) * 1.6, 0)
    }

    // Carries a thrown page out of sight, then closes it.
    private func glide(_ dt: Float) {
        guard var fling = hands.fling else {
            if session.sheet == nil { hands.page = .zero }
            return
        }
        fling.age += dt
        hands.page += fling.velocity * dt
        hands.fling = fling
        if fling.age < 0.35 && !reduced && session.sheet != nil { return }
        hands.fling = nil
        hands.page = .zero
        if session.sheet != nil { session.dismiss() }
    }
}

extension Handwork.Hauled {
    fileprivate var part: Part? {
        switch self {
        case .passage: .passage
        case .model: .model
        case .journal: .journal
        case .carrier: .carrier
        case .seal: nil
        }
    }
}
