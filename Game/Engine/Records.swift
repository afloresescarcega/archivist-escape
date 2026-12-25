struct Fragment {
    let owner: String
    let source: String
    let text: String

    static let all = [
        Fragment(
            owner: "Ila Venn", source: "Census clerk  /  21 days before",
            text:
                "We took the kitchen door off its hinges. It’s the only table long enough for the whole street to write at once. Somebody’s brought a kettle. We’ll have the names by morning."
        ),
        Fragment(
            owner: "Toma Sai", source: "Night shift  /  18 days before",
            text:
                "Three thousand names came through as one person. Turns out the register uses street numbers. When the east bank folded over the west, we all got the same address."
        ),
        Fragment(
            owner: "Neri Sol", source: "Waterworks union  /  11 days before",
            text:
                "The roof gardens are taking seawater. Seventy of us are turning the old intake by hand. I can tell when my brother takes his turn. The wheel skips a tooth."
        ),
        Fragment(
            owner: "Ila Venn", source: "Kitchen radio  /  9 days before",
            text:
                "We gave the archive our pump allotment. So did every street upstream. None of us could see the main reservoir. We thought the others still had water."
        ),
        Fragment(
            owner: "Choir desk", source: "Public exchange  /  4 days before",
            text:
                "Please keep humming while you wait. The relay needs a continuous sound to find the other end of a folded line. Any note will do."
        ),
        Fragment(
            owner: "Toma Sai", source: "Return channel  /  2 days before",
            text:
                "We cheered when the long line answered. Then I heard the click of my own false tooth. We’ve spent three days keeping a loop of ourselves alive."
        ),
        Fragment(
            owner: "Neri Sol", source: "Ferry collective  /  6 hours before",
            text:
                "The ferries came back smaller than our hands. We’ve put the benches and the children’s coats back inside. Whatever fit through that crossing, it wasn’t us."
        ),
        Fragment(
            owner: "Assembly minutes", source: "Last quorum  /  8 minutes before",
            text:
                "Motion carried, 86 districts present. Give the remaining current to the index. Leave the operator running. For the record, every district has already tried to get the others out."
        ),
        Fragment(
            owner: "Ila Venn", source: "Under the table  /  undated",
            text:
                "I left a nick in the brass where the kettle sat. If you find it again, you’ve come all the way round. We built you a little door between the rooms. Take our names with you."
        ),
    ]
}

extension Chapter {
    var operatorNote: String {
        switch self {
        case .scriptorium: "One address, three thousand residents. I kept every name."
        case .cistern: "I joined the street maps at the seams. Every pipe leads here."
        case .meridian: "I cut the echo from the recording. Someone is still humming."
        case .confluence: "I found my own name on the last ferry list. They paid my fare."
        case .table, .escaped: ""
        }
    }
}

extension Archive {
    var objective: String {
        if sealed { return "The arch is open. Take hold of it and pull it over you." }
        if solved {
            return
                "Life support online. The crystal in the arch is loose. Bring the \(chapter.archive.lowercased()) home."
        }
        switch chapter {
        case .scriptorium:
            if tuned { return "The needle eye is open, and narrow." }
            return site == .hand
                ? "The needle eye is listening. Shake what you’re holding." : "Take the prism in your hand."
        case .cistern:
            if !flooded {
                return watertight
                    ? "The wheel skips a tooth. Catch it as it skips." : "This room was built to float."
            }
            return site == .receiver
                ? "The bell floats too low to reach the contact." : "Raise the contact in the lift basin."
        case .meridian:
            if site == .receiver {
                return primed
                    ? "The bell is overhead. The weight isn’t falling that way."
                    : "The bell has no spring behind it."
            }
            if primed {
                return draining
                    ? "The spring is running down." : "The spring is wound. It runs when the weight comes off."
            }
            return tuned ? "The bell needs a wound spring." : "The bell cage is listening."
        case .confluence:
            if primed { return "The lock is charged and wet. It won’t stay charged." }
            if !tuned { return "The roof lock is listening." }
            return flooded
                ? "The lantern wants to be up there while the tide is." : "The roof lock needs a rising tide."
        case .table:
            return [
                "The same kettle mark. All four rooms are on your table.",
                "Your crystal fits the little door. You’re still too tall.",
                "The door fits. Pull it over you.",
            ][bodyStep]
        case .escaped: return "Four archives carried. It’s morning."
        }
    }

    // What a voice at your ear says. Keep listening and it says more.
    func murmur(_ depth: Int) -> String { depth == 0 ? nudge : hint }

    private var nudge: String {
        if sealed || solved { return hint }
        if !tuned && site == .hand {
            return inverted
                ? "Watch which way the bead runs along the rings. Up here, everything is said backwards."
                : "Big things speak low. Little things speak high. Watch the bead run along the rings."
        }
        switch chapter {
        case .scriptorium:
            return tuned ? "Threads go through needles. Ropes don’t." : "Pick it up. You can’t hurt it."
        case .cistern:
            if watertight { return "You’ll feel it in your fingers. The wheel jumps, and that’s your moment." }
            return flooded
                ? "A big bell sits deep and lifts everything else." : "A bath doesn’t fill with the plug out."
        case .meridian:
            if primed { return "Hear it ticking? Know what you’ll do before you lift the weight." }
            return inverted
                ? "Nothing presses on a floor it’s falling away from." : "That plate wants something heavier."
        case .confluence:
            if primed { return "Quick, let the water go." }
            return flooded ? "Ride it up before you turn the world over." : "You’ve filled a room before."
        case .table, .escaped: return hint
        }
    }

    private var hint: String {
        if sealed { return "Grip the open arch and draw your hand toward you." }
        if solved { return "Grip the crystal in the arch and carry it to the brass cradle on your right." }
        if !tuned && site == .hand {
            let names = expected.map { ["small", "middling", "large"][$0.rawValue] }
            return
                "Shake it once at each size: \(names.joined(separator: ", then ")). Stretch it between two hands to change it."
        }
        switch chapter {
        case .scriptorium:
            return tuned
                ? "Squeeze the prism to its smallest, then let go of it over the ring on the right."
                : "Lift the prism from the left."
        case .cistern:
            if watertight {
                return "Crank the wheel. When it skips, turn back at once. Do that three times running."
            }
            return flooded
                ? "Lift the bell back out, stretch it as large as it goes and set it in the basin on the right."
                : "Squeeze the bell to its smallest and set it in the center drain. Then try the wheel."
        case .meridian:
            if inverted {
                return "Turn the hourglass over. A weight can only press on the floor when it falls toward it."
            }
            if !tuned { return "Take the weight in your hand. The cage wants to hear it." }
            return primed
                ? "Lift the weight, squeeze it small, cage it on the right and turn the glass over. All before the ticking stops."
                : "Stretch the weight as large as it goes and set it on the center plate."
        case .confluence:
            if primed { return "Give the wheel one full turn to drain the room." }
            if inverted {
                return "Turn the hourglass back. The lantern can’t go into the floor sockets from the ceiling."
            }
            if !tuned && site != .middle {
                return "Take the lantern in your hand. The roof lock wants to hear it."
            }
            if flooded {
                return
                    "Set the small lantern in the lock on the right. Turn the glass over while the water’s still high."
            }
            return watertight
                ? "Crank the wheel, and turn back each time it skips."
                : "Plug the center drain with the small lantern and work the wheel."
        case .table:
            return canEscape
                ? "Pull the little door over you."
                : "Take hold of the little model and pull. Or press your two hands together."
        case .escaped: return "The records are yours to keep."
        }
    }
}
