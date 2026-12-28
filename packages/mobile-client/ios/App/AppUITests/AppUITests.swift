import XCTest

final class AppUITests: XCTestCase {

    // Launches the app and waits for the first screen of the web app to
    // render, which fails if the native shell or the web bundle does not
    // start, then creates a budget.
    func testAppLoads() {
        let app = XCUIApplication()
        app.launch()

        XCTAssertTrue(
            app.webViews.buttons["Start budgeting"].waitForExistence(timeout: 120),
            "The welcome screen did not appear"
        )

        // Creating a budget goes through the backend, which runs natively,
        // outside the web view: it has to start, create the budget's
        // database file and answer the page's queries for this to appear.
        app.webViews.buttons["Start budgeting"].tap()
        XCTAssertTrue(
            app.webViews.buttons["Create budget"].waitForExistence(timeout: 30),
            "The new budget form did not appear"
        )
        app.webViews.buttons["Create budget"].tap()
        let category = app.webViews.descendants(matching: .any)
            .matching(NSPredicate(format: "label == %@", "Usual Expenses")).firstMatch
        XCTAssertTrue(
            category.waitForExistence(timeout: 120),
            "The new budget did not open"
        )
    }

}
