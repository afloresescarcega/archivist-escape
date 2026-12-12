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
        if sealed { return "Stored in the carry crystal. The passage is open." }
        if solved { return "Life support online. Serialize the surviving \(chapter.archive.lowercased())." }
        switch chapter {
        case .scriptorium:
            return site == .hand
                ? "Shrink with −, then drag the prism to the needle eye."
                : "Pinch and hold the left prism. Move your hand to carry it."
        case .cistern:
            if !flooded { return "Seal the drain so the chamber can flood." }
            return site == .receiver
                ? "The bell floats too low to reach the contact."
                : "Raise the lift basin’s contact with the tide bell."
        case .meridian:
            if !primed { return "Wind the floor spring with the plumb weight." }
            return site == .receiver
                ? "Strike the overhead bell through the fold." : "Pass the weight through the bell cage."
        case .confluence:
            if primed { return "Dry the charged contacts without reversing gravity." }
            if !flooded { return "The roof lock needs a rising tide." }
            return "Carry the lantern up to the roof lock on the tide."
        case .table:
            return [
                "The same kettle mark. All four rooms are on your table.",
                "Your crystal fits the little door. You’re still too tall.",
                "The door fits. Take their records through.",
            ][bodyStep]
        case .escaped: return "Four archives carried. No living signal."
        }
    }

    var hint: String {
        if sealed { return "Pinch the open arch or choose Cross passage." }
        if solved { return "Serialize this archive to open the passage." }
        switch chapter {
        case .scriptorium:
            return
                "Lift the prism. Use minus to select ¼×. Drag it to the right ring and release when the rim turns green."
        case .cistern:
            return flooded
                ? "Lift the bell back out. At 4× it displaces enough water in the basin on the right."
                : "Lift the bell, shrink it to ¼× and set it in the center drain. Then flood the chamber."
        case .meridian:
            if inverted {
                return "Turn gravity down. A weight can only press on the floor when it falls toward it."
            }
            return primed
                ? "Lift the weight and shrink it to ¼×. Set it in the right cage. Reverse gravity to flip its scale to 4×."
                : "Set a 4× weight on the center plate. The spring will stay wound when you lift it."
        case .confluence:
            if primed { return "Drain the chamber while gravity still points up." }
            if inverted { return "Restore downward gravity so the lantern can enter the floor sockets." }
            return flooded
                ? "Move the ¼× lantern into the right lock. Invert gravity while the water is still high."
                : "Use the ¼× lantern to plug the center drain and flood the room, as in the cistern."
        case .table: return "The scale dial is linked to your body. Shrink twice to fit through the model’s door."
        case .escaped: return "The records are yours to keep."
        }
    }
}
