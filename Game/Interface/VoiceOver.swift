import RealityKit
import SwiftUI

// The same room for a player who listens to it. Every action a hand can take has a spoken twin,
// and nothing gets easier: the wheel still has to be felt, and the locks still have to be rung.
extension Stage {
    private enum Action {
        static let ring: LocalizedStringResource = "Ring it"
        static let whisper: LocalizedStringResource = "Listen for a voice"
    }

    private func speak(
        _ entity: Entity?, _ label: LocalizedStringResource, value: LocalizedStringResource? = nil,
        _ actions: AccessibilityComponent.SupportedActions = .activate, custom: [LocalizedStringResource] = []
    ) {
        guard let entity else { return }
        var access = AccessibilityComponent()
        access.isAccessibilityElement = playing || (settled && entity.name.hasPrefix("resident"))
        access.label = label
        access.value = value
        access.systemActions = actions
        access.customActions = custom
        entity.components.set(access)
    }

    func equip() {
        guard let machines else { return }
        for tool in Tool.allCases {
            machines.tools[tool]?.takesHands(.generateSphere(radius: tool.reach))
        }
    }

    func describe(resident id: Int) {
        let known = session.choir.knows(id)
        speak(
            lanterns?.entity(id), known ? "\(Resident.all[id].name)" : "A drifting light",
            value: known ? "\(Resident.all[id].trade)" : "Humming")
    }

    // Keeps every spoken label true to the room. Runs whenever the game changes.
    func describe() {
        let game = session.game
        let hidden = !playing
        for id in session.choir.present(in: game.chapter) { describe(resident: id) }
        guard let current, current.game.chapter == game.chapter else { return }
        let held = game.site == .hand
        speak(
            current.parts[.artifact], "\(game.chapter.artifact)",
            value: "\(game.measure.label), \(held ? "in your hand" : "seated")",
            [.activate, .increment, .decrement],
            custom: held ? [Action.ring] : [])
        for (part, site) in [(Part.cradle, Site.cradle), (.middle, .middle), (.receiver, .receiver)] {
            speak(current.parts[part], "\(session.title(of: site))", value: held ? "Set it here" : nil)
        }
        speak(current.parts[.prism], "Loose crystal", value: "Bring the \(game.chapter.archive.lowercased()) home")
        if !current.loose { current.parts[.prism]?.components.remove(AccessibilityComponent.self) }
        speak(current.parts[.passage], "Open arch", value: "Pull it over you")
        speak(current.parts[.journal], "Book of fragments", value: session.unread ? "New page" : nil)
        speak(current.parts[.carrier], "Carry crystal", value: "\(game.completed) of 4 archives saved")
        speak(
            current.parts[.model], game.canEscape ? "The little door" : "The little model",
            value: "You are \(game.bodyLabel)", [.activate, .increment, .decrement])
        let rings = game.expected.map { ["small", "middling", "large"][$0.rawValue] }.joined(separator: ", ")
        let phrase = machines?.phrase
        speak(phrase, "The lock is listening for", value: "\(rings). \(game.rung.count) heard", [])
        if game.tuned || hidden { phrase?.components.remove(AccessibilityComponent.self) }
        let tools = machines?.tools
        speak(
            tools?[.valve], "Intake wheel",
            value: game.flooded ? "Open. One full turn drains the room" : "\(session.valve.pins) of 3 pins set",
            [.increment, .decrement])
        speak(tools?[.glass], "Hourglass", value: game.inverted ? "Gravity points up" : "Gravity points down")
        speak(tools?[.seal], "Brass seal", value: "Pauses the passage")
        speak(tools?[.lens], "Reading glass", custom: [Action.whisper])
    }

    // MARK: Acting

    func activate(_ handle: Handle) {
        if case .resident(let id) = handle, settled {
            greet(id)
            describe(resident: id)
            return
        }
        guard playing, !session.busy else { return }
        let game = session.game
        switch handle {
        case .part(.artifact):
            if game.site == .hand {
                ring(current?.parts[.artifact]?.position ?? .zero)
            } else {
                session.act(.tap(game.site))
            }
        case .part(.cradle): session.act(.tap(.cradle))
        case .part(.middle): session.act(.tap(.middle))
        case .part(.receiver): session.act(.tap(.receiver))
        case .part(.prism): session.act(.serialize)
        case .part(.passage): session.act(.cross)
        case .part(.journal): session.openJournal()
        case .part(.carrier): session.inspectCrystal()
        case .part(.model): session.act(game.canEscape ? .cross : .shrink)
        case .tool(.glass): session.act(.gravity)
        case .tool(.seal): pause()
        case .tool(.lens): studyNext()
        default: break
        }
        describe()
    }

    // Scale for things you hold, and a sixth of a turn for the wheel. The skip comes with a clunk
    // and a word, and one swipe back catches it.
    func adjust(_ handle: Handle, _ direction: Int) {
        guard playing, !session.busy else { return }
        switch handle {
        case .part(.artifact), .part(.model): session.scale(direction)
        case .tool(.valve):
            let before = session.valve.pins
            var probe = session.valve
            let angle = Float(direction) * 2 * Valve.tooth
            let game = session.game
            let skips = !game.flooded && game.watertight && probe.turn(angle).contains(.skip)
            if !crank(angle) { session.say(idleWheel) }
            if skips { session.say("It skipped. Turn back.") }
            if session.valve.pins > before { session.say("Caught it. \(session.valve.pins) of 3.") }
        default: break
        }
        describe()
    }

    func perform(_ action: LocalizedStringResource) {
        guard playing, !session.busy else { return }
        switch action {
        case Action.ring: ring(current?.parts[.artifact]?.position ?? .zero)
        case Action.whisper: whisper()
        default: break
        }
        describe()
    }
}

extension Caption {
    var spoken: String {
        switch self {
        case .resident(let id): "\(Resident.all[id].name), \(Resident.all[id].trade). \(Resident.all[id].line)"
        case .whisper(let text): "A voice at your ear. \(text)"
        case .sight(let sight): sight.line
        }
    }
}
