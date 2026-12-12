import XCTest

final class PassageTests: XCTestCase {
    @MainActor
    func testCover() {
        let app = XCUIApplication()
        app.launchArguments = ["-passage-test"]
        app.launch()
        let enter = app.buttons["begin"]
        XCTAssertTrue(enter.waitForExistence(timeout: 30))
        app.buttons["Field guide"].tap()
        XCTAssertTrue(app.buttons["Close guide"].waitForExistence(timeout: 5))
        app.buttons["Close guide"].tap()
        XCTAssertTrue(enter.isHittable)
    }

    @MainActor
    func testJournalAndRestore() {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launchArguments = ["-passage-test"]
        app.launch()
        for id in [
            "begin", "Fragments", "Close", "Clue", "Close", "Lift prism", "Shrink", "Pause", "Return to title",
        ] {
            let button = app.buttons[id].firstMatch
            XCTAssertTrue(button.waitForExistence(timeout: 15))
            button.tap()
        }
        XCTAssertTrue(app.buttons["begin"].waitForExistence(timeout: 10))
        app.terminate()
        app.launchArguments.append("-restore")
        app.launch()
        let resume = app.buttons["begin"]
        XCTAssertTrue(resume.waitForExistence(timeout: 15))
        XCTAssertEqual(resume.label, "Continue")
        resume.tap()
        XCTAssertTrue(app.staticTexts["¼×"].waitForExistence(timeout: 15))
        XCTAssertEqual(app.buttons["cradle"].label, "Put back")
        app.buttons["Pause"].tap()
        app.buttons["Reset chamber"].tap()
        app.buttons["Reset room"].tap()
        XCTAssertTrue(app.buttons["Lift prism"].waitForExistence(timeout: 5))
    }

    @MainActor
    func testReducedCrossing() {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launchArguments = ["-passage-test"]
        app.launch()
        func tap(_ id: String) {
            let button = app.buttons[id].firstMatch
            XCTAssertTrue(button.waitForExistence(timeout: 15))
            button.tap()
        }
        tap("begin")
        tap("Pause")
        let reduce = app.switches["Reduce motion"].firstMatch
        XCTAssertTrue(reduce.waitForExistence(timeout: 5))
        reduce.tap()
        for id in ["Resume", "Lift prism", "Shrink", "receiver", "Serialize names", "Close", "Cross passage"] {
            tap(id)
        }
        XCTAssertTrue(app.buttons["Flood"].firstMatch.waitForExistence(timeout: 4))
        tap("cradle")
        XCTAssertTrue(app.buttons["Shrink"].firstMatch.waitForExistence(timeout: 5))
    }

    @MainActor
    func testEscape() {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launchArguments = ["-passage-test"]
        app.launch()
        func tap(_ id: String) {
            let control = app.buttons[id].firstMatch
            guard control.waitForExistence(timeout: 15) else {
                print(app.debugDescription.prefix(6000))
                XCTFail("Missing button " + id)
                return
            }
            control.tap()
        }
        tap("begin")
        tap("Carry crystal")
        XCTAssertTrue(app.staticTexts["Awaiting transfer"].firstMatch.waitForExistence(timeout: 5))
        tap("Close")
        XCTAssertTrue(app.descendants(matching: .any)["Carry Index prism"].firstMatch.waitForExistence(timeout: 5))
        tap("Lift prism")
        tap("Shrink")
        tap("receiver")
        tap("Serialize names")
        tap("Close")
        tap("Cross passage")
        // The sealed room has no cradle. Its successor must only expose one when input is live.
        XCTAssertTrue(app.buttons["cradle"].firstMatch.waitForExistence(timeout: 15))
        XCTAssertTrue(app.buttons["Flood"].firstMatch.waitForExistence(timeout: 3))
        for id in [
            "cradle", "Shrink", "middle", "Flood", "middle", "Enlarge", "Enlarge", "receiver",
            "Serialize watersheds", "Close", "Cross passage",
        ] { tap(id) }
        tap("Gravity down")
        XCTAssertTrue(app.buttons["Gravity up"].waitForExistence(timeout: 4))
        tap("cradle")
        tap("Enlarge")
        XCTAssertTrue(app.staticTexts["4×"].waitForExistence(timeout: 4))
        tap("middle")
        XCTAssertEqual(app.buttons["middle"].label, "Plumb weight")
        tap("middle")
        tap("Shrink")
        XCTAssertTrue(app.staticTexts["1×"].waitForExistence(timeout: 3))
        tap("Shrink")
        XCTAssertTrue(app.staticTexts["¼×"].waitForExistence(timeout: 3))
        for id in ["receiver", "Gravity up", "Serialize voices", "Close", "Cross passage"] { tap(id) }
        for id in [
            "cradle", "Shrink", "middle", "Flood", "middle", "receiver", "Gravity up", "Drain", "Serialize passage",
            "Close", "Cross passage",
        ] { tap(id) }
        tap("Shrink")
        tap("Shrink")
        tap("Carry crystal")
        XCTAssertTrue(
            app.staticTexts["I found my own name on the last ferry list. They paid my fare."]
                .waitForExistence(timeout: 5))
        tap("Close")
        tap("Escape")
        tap("Read fragments")
        XCTAssertTrue(app.staticTexts["Ila Venn"].waitForExistence(timeout: 4))
        tap("Close")
        tap("Return to title")
        XCTAssertTrue(app.buttons["begin"].waitForExistence(timeout: 10))
    }

}
