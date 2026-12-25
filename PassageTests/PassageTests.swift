import XCTest

final class PassageTests: XCTestCase {
    @MainActor
    private func launch(_ arguments: String...) -> XCUIApplication {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launchArguments = ["-passage-test"] + arguments
        app.launch()
        XCTAssertTrue(app.buttons["begin"].waitForExistence(timeout: 30))
        return app
    }

    @MainActor
    func testCover() {
        let app = launch()
        app.buttons["Field guide"].tap()
        XCTAssertTrue(app.buttons["Close guide"].waitForExistence(timeout: 5))
        app.buttons["Close guide"].tap()
        XCTAssertTrue(app.buttons["begin"].isHittable)
    }

    // The app plays itself with made-up pinches. A test runner has no wrists and one steady hand,
    // but this goes through the same code as real hands, on the real scene.
    @MainActor
    private func rehearse(from room: Int, to title: String) {
        let app = launch("-room", String(room), "-rehearse")
        app.buttons["begin"].tap()
        let arrived = app.staticTexts[title].firstMatch
        XCTAssertTrue(arrived.waitForExistence(timeout: 120), "Never reached \(title)")
    }

    @MainActor func testScriptorium() { rehearse(from: 0, to: "THE CISTERN") }
    @MainActor func testCistern() { rehearse(from: 1, to: "THE MERIDIAN") }
    @MainActor func testMeridian() { rehearse(from: 2, to: "THE CONFLUENCE") }
    @MainActor func testConfluence() { rehearse(from: 3, to: "THE STARTING TABLE") }
    @MainActor func testTableAndFarewell() { rehearse(from: 4, to: "The last index") }

    // Aims at a point in the room, measured from the player's eyes. Only flat views can be tapped
    // directly, so this looks along a line through the plaque, which hangs at a known place.
    // The runner tilts the plaque's surface the wrong way, and `up` allows for that.
    @MainActor
    private func aim(_ target: SIMD3<Double>, in app: XCUIApplication) -> XCUICoordinate {
        let plaque = app.descendants(matching: .any)["plaque"].firstMatch
        let center = SIMD3(0, -0.4, -1.035)
        let tilt = atan2(0.4, 1.035)
        let up = SIMD3(0, cos(tilt), sin(tilt))
        let normal = SIMD3(0, -sin(tilt), cos(tilt))
        let hit = target * ((center * normal).sum() / (target * normal).sum()) - center
        let height = 0.5 * plaque.frame.height / plaque.frame.width
        return plaque.coordinate(withNormalizedOffset: .init(dx: hit.x / 0.5, dy: (hit * up).sum() / height))
    }

    // A pinch-drag. The runner also turns vertical movement upside down.
    @MainActor
    private func pull(_ target: SIMD3<Double>, by move: SIMD3<Double>, in app: XCUIApplication) {
        aim(target, in: app)
            .press(forDuration: 0.2, thenDragTo: aim(target + move * SIMD3(1, -1, 1), in: app))
    }

    @MainActor
    private func expect(_ app: XCUIApplication, says text: String) {
        let plaque = app.descendants(matching: .any)["plaque"].firstMatch
        let said = expectation(for: .init(format: "label CONTAINS %@", text), evaluatedWith: plaque)
        XCTAssertEqual(XCTWaiter.wait(for: [said], timeout: 10), .completed, "The plaque says \(plaque.label)")
    }

    @MainActor
    func testPinches() {
        let app = launch()
        app.buttons["begin"].tap()
        let plaque = app.descendants(matching: .any)["plaque"].firstMatch
        XCTAssertTrue(plaque.waitForExistence(timeout: 20))
        // A tap on the plaque asks for help, and answers in a caption.
        plaque.tap()
        XCTAssertTrue(app.descendants(matching: .any)["caption"].firstMatch.waitForExistence(timeout: 5))
        pull(Room.prism, by: SIMD3(0.7, 0.3, 0.3), in: app)
        expect(app, says: "Shake what you’re holding")
        // Pull a page from the book, then throw it away.
        pull(Room.book, by: SIMD3(0.1, -0.4, 0.2), in: app)
        let page = app.staticTexts["Ila Venn"].firstMatch
        XCTAssertTrue(page.waitForExistence(timeout: 5))
        page.coordinate(withNormalizedOffset: .zero)
            .press(forDuration: 0.1, thenDragTo: page.coordinate(withNormalizedOffset: .init(dx: 8, dy: 0)))
        XCTAssertTrue(page.waitForNonExistence(timeout: 5))
        expect(app, says: "Shake what you’re holding")
    }

    @MainActor
    func testPauseAndRestore() {
        let app = launch()
        app.buttons["begin"].tap()
        expect(app, says: "Take the prism")
        pull(Room.prism, by: SIMD3(0.7, 0.3, 0.3), in: app)
        expect(app, says: "Shake what you’re holding")
        pull(Room.seal, by: SIMD3(0, -0.4, 0), in: app)
        XCTAssertTrue(app.staticTexts["Passage paused"].waitForExistence(timeout: 5))
        app.switches["Reduce motion"].firstMatch.tap()
        app.buttons["Return to title"].firstMatch.tap()
        XCTAssertTrue(app.buttons["begin"].waitForExistence(timeout: 10))
        app.terminate()
        app.launchArguments.append("-restore")
        app.launch()
        let resume = app.buttons["begin"]
        XCTAssertTrue(resume.waitForExistence(timeout: 15))
        XCTAssertEqual(resume.label, "Continue")
        resume.tap()
        expect(app, says: "Shake what you’re holding")
        pull(Room.seal, by: SIMD3(0, -0.4, 0), in: app)
        XCTAssertEqual(app.switches["Reduce motion"].firstMatch.value as? String, "1")
        app.buttons["Reset chamber"].firstMatch.tap()
        app.buttons["Reset room"].firstMatch.tap()
        expect(app, says: "Take the prism")
    }
}

// Where things are in the Scriptorium.
private enum Room {
    static let prism = SIMD3(-0.635, -0.112, -1.58)
    static let book = SIMD3(-1.12, -0.03, -1.46)
    static let seal = SIMD3(0, -0.5, -0.62)
}
