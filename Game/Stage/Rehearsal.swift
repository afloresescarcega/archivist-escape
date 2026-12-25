#if DEBUG
    import Foundation
    import RealityKit
    import simd

    // Plays the whole game with made-up hands, the way a person would. It never calls the game's
    // rules directly, so it proves that hands alone are enough. The tests run it on a Mac, and
    // the app runs it with the argument -rehearse.
    @MainActor
    final class Rehearsal {
        let stage: Stage
        private(set) var problems = [String]()
        private let frame: () async -> Void
        private let prepare: (() async -> Void)?
        private var pinches = [String: Pinch]()
        private var bearing: Float = 0

        // `frame` waits for the next one. `prepare` builds the next room, unless the app already does.
        init(stage: Stage, prepare: (() async -> Void)? = nil, frame: @escaping () async -> Void) {
            self.stage = stage
            self.prepare = prepare
            self.frame = frame
        }

        var session: Session { stage.session }
        var game: Archive { session.game }
        var held: V { stage.current?.parts[.artifact]?.position ?? .zero }

        private func check(_ fine: Bool, _ problem: String) {
            guard !fine else { return }
            problems.append("\(game.chapter): \(problem)")
            print("Rehearsal: \(problems.last!)")
        }

        func wait(_ seconds: Double) async {
            let end = stage.elapsed + seconds
            repeat { await frame() } while stage.elapsed < end
        }

        private func wait(upTo seconds: Double, until done: () -> Bool) async {
            let end = stage.elapsed + seconds
            while !done() && stage.elapsed < end { await frame() }
        }

        // MARK: One hand

        // A gaze pinch: the eyes choose the target, and the hand is somewhere near the lap.
        func close(
            _ name: String = "right", on handle: Handle, at: V, hand: V? = nil, wrist: Rotation? = turn(0)
        ) async {
            let rest = V(name == "right" ? 0.18 : -0.18, -0.35, -0.4)
            let pinch = Pinch(id: name, handle: handle, at: at, hand: hand ?? rest, wrist: wrist)
            pinches[name] = pinch
            stage.feel([pinch], ended: [])
            await frame()
        }

        func move(_ name: String = "right", by delta: V, over seconds: Double = 0.4) async {
            guard let from = pinches[name] else { return }
            let start = stage.elapsed
            var f: Float = 0
            while f < 1 {
                await frame()
                f = seconds > 0 ? min(1, Float((stage.elapsed - start) / seconds)) : 1
                var pinch = from
                pinch.at += delta * f
                pinch.hand = from.hand.map { $0 + delta * f }
                pinches[name] = pinch
                stage.feel([pinch], ended: [])
            }
            await frame()
        }

        func open(_ name: String = "right") async {
            guard let pinch = pinches.removeValue(forKey: name) else { return }
            stage.feel([], ended: [pinch])
            await frame()
        }

        // MARK: Things a player does

        func grab() async { await close(on: .part(.artifact), at: held) }

        // Carries the object somewhere and lets go once the hand is still.
        func carry(to p: V) async {
            await grab()
            await move(by: p - held)
            await wait(0.2)
            await open()
            await wait(0.4)
        }

        func set(on site: Site) async {
            await carry(to: Layout.socket(site) + up * 0.12)
            check(game.site == site, "the \(site) didn’t take the object")
        }

        func lift() async {
            await carry(to: V(-0.2, 0.05, -1.1))
            check(game.site == .hand, "the object didn’t lift")
        }

        func shake() async {
            await grab()
            for i in 0..<7 { await move(by: right * (i.isMultiple(of: 2) ? 0.16 : -0.16), over: 0.12) }
            await wait(0.4)
            await open()
            await wait(0.5)
        }

        func resize(_ size: Measure) async {
            await grab()
            await close("left", on: .part(.artifact), at: held)
            for _ in 0..<400 where game.measure != size {
                let direction: Float = size.rawValue > game.measure.rawValue ? -1 : 1
                await move("left", by: right * (0.02 * direction), over: 0)
            }
            await open("left")
            await open()
            await wait(0.4)
            check(game.measure == size, "couldn’t stretch to \(size)")
        }

        func pull(_ handle: Handle, at: V) async {
            await close(on: handle, at: at)
            await move(by: front * 0.16 - up * 0.24)
            await open()
            await wait(0.1)
        }

        // Circles a hand over a machine's face by `angle`.
        private func circle(_ tool: Tool, _ angle: Float) async {
            guard let face = stage.machines?.tools[tool]?.orientation else { return }
            let old = bearing
            bearing += angle
            await move(by: face.act((dial(bearing) - dial(old)) * 0.09), over: 0)
        }

        private func take(_ tool: Tool) async {
            guard let face = stage.machines?.tools[tool]?.orientation else { return }
            bearing = .pi / 2
            await close(on: .tool(tool), at: tool.place + face.act(dial(bearing) * 0.09))
        }

        // Cracks the valve by feel: turns until it skips, then turns back.
        func crackValve() async {
            await take(.valve)
            var direction: Float = 1
            for _ in 0..<2000 where !game.flooded {
                var probe = session.valve
                let skips = probe.turn(direction * 0.06).contains(.skip)
                await circle(.valve, direction * 0.06)
                if skips { direction = -direction }
            }
            await open()
            await wait(0.6)
            check(game.flooded, "the valve never opened")
        }

        func drain() async {
            await take(.valve)
            for _ in 0..<200 where game.flooded { await circle(.valve, 0.06) }
            await open()
            await wait(0.6)
            check(!game.flooded, "the room never drained")
        }

        func turnGlass() async {
            await take(.glass)
            let before = game.inverted
            for _ in 0..<60 where game.inverted == before { await circle(.glass, 0.06) }
            await open()
            await wait(0.6)
            check(game.inverted != before, "the hourglass didn’t turn over")
        }

        func sing() async {
            for size in game.expected {
                await resize(size)
                await shake()
            }
            check(game.tuned, "the lock heard \(game.rung)")
        }

        func tossPage() async {
            for i in 1...8 {
                stage.drag(page: V(0.03 * Float(i), 0.01 * Float(i), 0), released: false)
                await frame()
            }
            stage.drag(page: V(0.27, 0.09, 0), released: true)
            await wait(0.6)
        }

        func meetEveryone() async {
            for id in session.choir.present(in: game.chapter) where !session.choir.knows(id) {
                guard let at = stage.lanterns?.position(id) else { continue }
                await close(on: .resident(id), at: at)
                await wait(0.1)
                await open()
                await wait(0.3)
            }
            check(session.choir.count(in: game.chapter) == 6, "somebody couldn’t be met")
        }

        // Brings the crystal home, reads the page and leaves through the arch.
        func finish() async {
            check(game.solved, "the room isn’t solved")
            await meetEveryone()
            await close(on: .part(.prism), at: Layout.arch)
            await move(by: V(0.3, -0.02, 0.02), over: 0.8)
            await wait(0.2)
            await open()
            check(game.sealed, "the crystal didn’t dock")
            for _ in 0..<80 where session.sheet == nil {
                try? await Task.sleep(for: .milliseconds(50))
                await frame()
            }
            await wait(2)
            check(session.sheet == .record(session.latest), "no page appeared")
            await tossPage()
            check(session.sheet == nil, "the page wouldn’t go away")
            await cross(through: .part(.passage), at: Layout.arch)
        }

        func cross(through handle: Handle, at: V) async {
            let next = game.chapter.rawValue + 1
            await pull(handle, at: at)
            check(game.chapter.rawValue == next, "the arch wouldn’t close over us")
            await prepare?()
            await wait(upTo: 20) { stage.settled }
            check(stage.settled, "the next room never came")
            await wait(1)
        }

        // Taps, shakes, cranks and hauls through all four rooms and out the little door.
        func playThrough() async {
            while game.chapter != .escaped && problems.isEmpty { await play(game.chapter) }
            print("Rehearsal: finished with \(problems.count) problems")
        }

        func play(_ chapter: Chapter) async {
            switch chapter {
            case .scriptorium: await scriptorium()
            case .cistern: await cistern()
            case .meridian: await meridian()
            case .confluence: await confluence()
            case .table: await table()
            case .escaped: break
            }
        }

        // Ring the prism at the sizes the lock wants, then thread it small.
        private func scriptorium() async {
            await lift()
            await sing()
            await resize(.small)
            await set(on: .receiver)
            await finish()
        }

        // Plug the drain, crack the valve, then float the contact.
        private func cistern() async {
            await lift()
            await resize(.small)
            await set(on: .middle)
            await crackValve()
            await lift()
            await resize(.large)
            await set(on: .receiver)
            await finish()
        }

        // Wind the spring, then race it.
        private func meridian() async {
            await turnGlass()
            await lift()
            await sing()
            await resize(.large)
            await set(on: .middle)
            check(game.primed, "the spring didn’t wind")
            await lift()
            await resize(.small)
            await set(on: .receiver)
            await turnGlass()
            await finish()
        }

        // All of it at once.
        private func confluence() async {
            await lift()
            await sing()
            await resize(.small)
            await set(on: .middle)
            await crackValve()
            await lift()
            await set(on: .receiver)
            await turnGlass()
            check(game.primed, "the roof lock didn’t charge")
            await drain()
            await finish()
        }

        // Press yourself smaller, twice, and pull the little door over you.
        private func table() async {
            for step in 1...2 {
                await close("left", on: .air, at: V(-0.3, 0, -1), hand: V(-0.3, -0.2, -0.4))
                await close("right", on: .air, at: V(0.3, 0, -1), hand: V(0.3, -0.2, -0.4))
                await move("left", by: right * 0.26)
                await open("left")
                await open("right")
                await wait(1)
                check(game.bodyStep == step, "two hands didn’t shrink us")
            }
            await cross(through: .part(.model), at: Layout.table + V(0, 0.095, 0.315))
            check(game.chapter == .escaped, "we never got out")
        }
    }
#endif
