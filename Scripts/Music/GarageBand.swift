// Opens each MIDI file in GarageBand and exports what GarageBand plays as a 24-bit WAV.
// Usage: GarageBand <file.mid> ...
// The export lands in ~/Music/GarageBand under the MIDI file's name. The terminal needs
// Accessibility access, and the screen has to be unlocked.
import AppKit
import ApplicationServices

let bundle = "com.apple.garageband10"
let music = FileManager.default.homeDirectoryForCurrentUser.appending(path: "Music/GarageBand")

func value(_ element: AXUIElement, _ name: String) -> CFTypeRef? {
    var result: CFTypeRef?
    AXUIElementCopyAttributeValue(element, name as CFString, &result)
    return result
}
func text(_ element: AXUIElement, _ name: String) -> String { value(element, name) as? String ?? "" }
func children(_ element: AXUIElement) -> [AXUIElement] { value(element, "AXChildren") as? [AXUIElement] ?? [] }

func search(_ element: AXUIElement, depth: Int = 12, _ match: (AXUIElement) -> Bool) -> [AXUIElement] {
    if match(element) { return [element] }
    return depth == 0 ? [] : children(element).flatMap { search($0, depth: depth - 1, match) }
}
func labeled(_ element: AXUIElement, _ role: String, _ label: String) -> Bool {
    text(element, "AXRole") == role && [text(element, "AXTitle"), text(element, "AXDescription")].contains(label)
}
func fail(_ message: String) -> Never {
    FileHandle.standardError.write(Data((message + "\n").utf8))
    exit(1)
}
@discardableResult
func wait<T>(_ seconds: Double, for what: String, _ body: () -> T?) -> T {
    let end = Date.now + seconds
    while Date.now < end {
        if let found = body() { return found }
        usleep(200_000)
    }
    fail("Timed out waiting for \(what)")
}
func app() -> AXUIElement? {
    NSRunningApplication.runningApplications(withBundleIdentifier: bundle).first.map {
        AXUIElementCreateApplication($0.processIdentifier)
    }
}
func windows() -> [AXUIElement] { app().flatMap { value($0, "AXWindows") as? [AXUIElement] } ?? [] }
func editor() -> AXUIElement? { windows().first { text($0, "AXTitle").hasSuffix("- Tracks") } }
func dialog() -> AXUIElement? { windows().first { text($0, "AXTitle") == "Export Song to Disk" } }

func export(_ midi: URL) {
    let name = midi.deletingPathExtension().lastPathComponent
    let target = music.appending(path: name + ".wav")
    if FileManager.default.fileExists(atPath: target.path) { fail("\(target.path) already exists") }
    let before = editor().map { text($0, "AXTitle") }

    let open = Process()
    open.executableURL = URL(fileURLWithPath: "/usr/bin/open")
    open.arguments = ["-b", bundle, midi.path]
    try! open.run()
    open.waitUntilExit()
    let window = wait(60, for: "GarageBand to open \(name)") {
        editor().flatMap { text($0, "AXTitle") != before ? $0 : nil }
    }
    let headers = wait(60, for: "tracks") { () -> [String]? in
        let rows = search(window) { labeled($0, "AXGroup", "Tracks header") }.flatMap(children)
        return rows.isEmpty ? nil : rows.map { text($0, "AXDescription") }
    }
    let tempo = search(window) { labeled($0, "AXSlider", "Tempo") }.first.flatMap { value($0, "AXValue") }
    print(name, "| tempo", tempo ?? "?", "|", headers.joined(separator: ", "))

    let menu = value(app()!, "AXMenuBar") as! AXUIElement
    guard let item = search(menu, { labeled($0, "AXMenuItem", "Export Song to Disk…") }).first else { fail("No export menu") }
    AXUIElementPerformAction(item, "AXPress" as CFString)
    let sheet = wait(20, for: "the export dialog", dialog)
    let wave = wait(10, for: "the format") { search(sheet) { labeled($0, "AXRadioButton", "WAVE") }.first }
    AXUIElementPerformAction(wave, "AXPress" as CFString)
    let field = search(sheet) { text($0, "AXRole") == "AXTextField" && text($0, "AXSubrole") != "AXSearchField" }
        .first { text($0, "AXValue").contains("Untitled") }
    guard let field, let button = search(sheet, { labeled($0, "AXButton", "Export") }).first else { fail("No export field") }
    AXUIElementSetAttributeValue(field, "AXValue" as CFString, name as CFString)
    guard text(field, "AXValue") == name else { fail("Could not name the export") }
    AXUIElementPerformAction(button, "AXPress" as CFString)

    var size = -1
    wait(300, for: "the export") { () -> Bool? in
        usleep(700_000)
        let now = (try? FileManager.default.attributesOfItem(atPath: target.path)[.size] as? Int) ?? 0
        defer { size = now }
        return now > 100_000 && now == size && dialog() == nil && windows().count == 1 ? true : nil
    }
}

guard AXIsProcessTrusted() else { fail("Give this terminal Accessibility access in System Settings.") }
for path in CommandLine.arguments.dropFirst() { export(URL(fileURLWithPath: path)) }
