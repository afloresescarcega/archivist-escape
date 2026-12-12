import Testing

@testable import ArchiveCore

@Test(arguments: [false, true])
func slowReconstructionIsHidden(reduced: Bool) {
    var clock = PassageClock(reduced: reduced)
    #expect(clock.outgoing == 1 && clock.incoming == 0)
    for _ in 0..<91 { clock.advance(0.061, ready: false) }
    #expect(clock.outgoing == 0 && clock.incoming == 0 && !clock.done)
    let held = clock.seconds
    clock.advance(1, ready: false)
    #expect(clock.seconds == held)
    for _ in 0..<90 { clock.advance(0.04, ready: true) }
    #expect(clock.done && clock.incoming == 1 && clock.outgoing == 0)
}

@Test(arguments: [1.0 / 90, 1.0 / 60, 1.0 / 30])
func oneContinuousFlightBetweenRooms(dt: Double) {
    var clock = PassageClock(reduced: false)
    var samples = 0
    var passes = 0
    var lastRing = 0
    while !clock.done && samples < 500 {
        let before = clock
        clock.advance(dt, ready: true)
        #expect(clock.seconds > before.seconds)
        #expect(clock.distance >= before.distance)
        #expect(clock.outgoing <= before.outgoing && clock.incoming >= before.incoming)
        #expect(clock.outgoing * clock.incoming == 0)
        if before.carried < 1 && clock.carried == 1 { passes += 1 }
        if clock.distance > Float(lastRing) * 5.4 { lastRing += 1 }
        samples += 1
    }
    #expect(passes == 1 && lastRing >= 9)
    #expect(clock.done && clock.incoming == 1 && clock.carried == 0)
    #expect(abs(Double(samples) * dt - 4.8) <= dt + 0.00001)
}

@Test func reducedPassageSkipsTheJourney() {
    var clock = PassageClock(reduced: true)
    clock.advance(5, ready: true)
    #expect(!clock.done)
    for _ in 0..<60 { clock.advance(1.0 / 90, ready: true) }
    #expect(clock.distance == 0 && clock.incoming == 1 && clock.done)
    #expect(clock.seconds < 0.7)
}
