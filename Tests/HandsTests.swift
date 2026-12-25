import Foundation
import Testing
import simd

@testable import ArchiveCore

// Turns until an event arrives, then a little further, the way a person reacts.
@discardableResult
private func until(_ valve: inout Valve, _ direction: Float, _ wanted: ValveEvent, overshoot: Float = 0)
    -> [ValveEvent]
{
    var events = [ValveEvent]()
    for _ in 0..<2000 where !events.contains(wanted) { events += valve.turn(direction * 0.05) }
    for _ in 0..<Int(overshoot / 0.05) { events += valve.turn(direction * 0.05) }
    return events
}

@Test func threeCatchesOpenTheValve() {
    var valve = Valve()
    var direction: Float = 1
    for pin in 1...Valve.need {
        #expect(until(&valve, direction, .skip, overshoot: 0.6).contains(.skip))
        direction = -direction
        #expect(until(&valve, direction, .engage).contains(.open) == (pin == Valve.need))
    }
}

@Test func crankingWithoutListeningNeverOpensIt() {
    var valve = Valve()
    let events = (0..<2000).flatMap { _ in valve.turn(0.05) }
    #expect(!events.contains(.engage))
    #expect(events.count { $0 == .skip } > 5)  // A missed tooth comes round again.
    var wiggle = Valve()
    #expect(!(0..<4000).flatMap { wiggle.turn(sin(Float($0) / 20) * 0.05) }.contains(.open))
}

@Test func turningBackTooSoonDropsAPinButATremorDoesNot() {
    var valve = Valve()
    until(&valve, 1, .skip)
    until(&valve, -1, .engage)
    for _ in 0..<20 { _ = valve.turn(-0.05) }
    for i in 0..<6 { _ = valve.turn(i.isMultiple(of: 2) ? -0.2 : 0.2) }
    #expect(valve.pins == 1)
    #expect(until(&valve, 1, .slip).contains(.slip))
    #expect(valve.pins == 0)
}

@Test func aFullTurnDrains() {
    var valve = Valve()
    var turns: Float = 0
    while !valve.release(0.1).contains(.open) { turns += 0.1 }
    #expect(turns > 6 && turns < 6.4)
}

@Test func circlingAndRollingTheWristAreOneTurn() {
    func at(_ a: Float) -> SIMD2<Float> { [0.09 * cos(a), 0.09 * sin(a)] }
    func total(_ move: (Float) -> (SIMD2<Float>?, Float?)) -> Float {
        var twist = Twist()
        return (0...70).reduce(0) { sum, i in
            let (offset, roll) = move(Float(i) / 10)
            return sum + twist.move(offset, roll: roll)
        }
    }
    #expect(abs(total { (at($0), nil) } - 7) < 0.01)
    #expect(abs(total { (nil, $0) } - 7) < 0.01)
    #expect(abs(total { (at($0), $0) } - 7) < 0.01)
    #expect(total { ([0.005 * cos($0 * 9), 0], nil) } == 0)
    #expect(abs(wrap(6.2) - (6.2 - tau)) < 0.0001)
}

@Test func haulingIsTowardYouDownOrATipOfTheWrist() {
    let from = V(0.2, -0.3, -0.6)
    #expect(haul(from: from, to: from) == 0)
    #expect(haul(from: from, to: [0.12, -0.18, -0.36]) == 1)
    #expect(haul(from: from, to: [0.2, -0.51, -0.6]) == 1)
    #expect(haul(from: from, to: from, tipped: 0.41) == 1)
    #expect(haul(from: from, to: [0.3, -0.2, -0.8], tipped: -0.2) == 0)
}

@Test func aHandAtEitherEarIsHeardAndAHandAtWorkIsNot() {
    #expect(cupped([0.14, -0.05, 0.03]) && cupped([-0.14, -0.05, 0.03]))
    #expect(!cupped([0.2, -0.3, -0.4]) && !cupped([0, -0.1, -0.3]))
}

@Test func aFlickThrowsAndAPauseDoesNot() {
    func move(still: Int) -> Toss? {
        var grip = Grip(origin: [0, 0, -1.2], source: .hand)
        for i in 0..<(10 + still) { _ = grip.track([Float(min(i, 9)) * 0.03, 0, -1.2], at: Double(i) / 72) }
        return Toss(from: [0.27, 0, -1.2], velocity: grip.velocity(at: Double(10 + still) / 72))
    }
    #expect(move(still: 0) != nil)
    #expect(move(still: 12) == nil)
}

@Test func aThrowReboundsInsideTheRoomAndComesToRest() throws {
    var toss = try #require(Toss(from: [1.4, 0.2, -1.2], velocity: [30, 4, 0]))
    #expect(abs(toss.speed - Toss.limit) < 0.001)
    var struck: Float = 0
    for _ in 0..<600 where !toss.done {
        struck = max(struck, toss.step(1 / 60))
        #expect(all(toss.position .>= Reach.low) && all(toss.position .<= Reach.high))
    }
    #expect(struck > 1 && toss.velocity.x < 0 && toss.done && toss.age < 3)
}

@Test func shakingRingsButCarryingDoesNot() {
    func rings(_ path: (Double) -> Double) -> Int {
        var grip = Grip(origin: Layout.socket(.hand), source: .hand)
        return (0..<108).count { grip.track([Float(path(Double($0) / 72)), 0, -1.2], at: Double($0) / 72) }
    }
    #expect(rings { 0.09 * sin($0 * 24) } > 0)
    #expect(rings { $0 * 0.9 } == 0)
    #expect(rings { 0.002 * sin($0 * 60) } == 0)
}
