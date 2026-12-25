import Testing
import simd

@testable import ArchiveCore

@Test func gripUsesDepthAndKeepsScale() {
    var state = Archive()
    var grip = Grip(origin: Layout.position(state), source: state.site)
    state.play(.tap(.cradle))
    state.play(.resize(.small))
    let still = grip.position(translation: [0.001, 0, 0])
    #expect(grip.target(at: still, in: state) == nil)
    let raised = grip.position(translation: [0.04, 0.38, 0.21])
    #expect(raised.y > still.y && raised.z > still.z)
    #expect(grip.target(at: raised, in: state) == nil)
    #expect(grip.target(at: Layout.socket(.hand), in: state) == nil)
    #expect(grip.target(at: [0, -0.18, -1.75], in: state) == nil)
    #expect(grip.target(at: [0.46, -0.138, -1.16], in: state) == .receiver)
    #expect(state.measure == .small)
    #expect(Grip.restingPoint([0, -0.31, -1], size: .large) == Layout.socket(.hand))
    #expect(Grip.restingPoint([0.52, 0.26, -1.17], size: .small) == [0.52, 0.26, -1.17])
}

@Test func dippingAndWithdrawingDoNotChatter() {
    var contact = WetContact()
    let game = Archive(chapter: .cistern)
    func touch(_ t: Float, _ x: Float, _ depth: Float) -> WaterVoice? {
        contact.sample([x, -depth, -0.32], surface: 0, source: .rightHand, state: game, time: t, dt: 0.02)?.voice
    }
    #expect(touch(0, 0, -0.002) == nil)
    #expect(touch(0.02, 0, 0.008) == .fingertip)
    #expect(touch(0.4, 0, -0.01) == nil)
    #expect(touch(0.5, 0, 0.002) == nil)
    #expect(touch(0.65, 0.17, 0.036) == .sweep)
    #expect(touch(0.68, 0.32, 0.04) == nil)
    #expect(touch(0.84, 0.32, -0.06) == .droplets)
    #expect(touch(1.5, 0.32, -0.21) == nil)
}

@Test func waterSoundsReflectTheMaterialAndSize() throws {
    func immerse(_ chapter: Chapter, size: Measure, source: ContactSource) throws -> Impact {
        var sensor = WetContact()
        var state = Archive(chapter: chapter)
        state.play(.tap(.cradle))
        state.play(.resize(size))
        let impact = sensor.sample(
            [0, -0.5, -0.27], surface: -0.46, source: source, state: state, time: 0, dt: 0.011)
        return try #require(impact)
    }
    let bell = try immerse(.cistern, size: .large, source: .artifact)
    let small = try immerse(.cistern, size: .small, source: .artifact)
    #expect(bell.voice == .submergedBell && bell.rate < small.rate && bell.energy > small.energy)
    #expect(try immerse(.confluence, size: .small, source: .artifact).voice == .wetGlass)
    #expect(try immerse(.cistern, size: .trueSize, source: .shell).voice == .chassis)
}

@Test func impactsTravelAndFade() {
    var wave = Wave(center: [1, 2], strength: 1)
    let point = wave.center + SIMD2<Float>(0.53, 0)
    #expect(wave.height(at: point) == 0)
    wave.age = 0.55
    #expect(wave.height(at: point) > 0.01)
    wave.age = 1.7
    #expect(wave.height(at: wave.center + [wave.radius, 0]) == 0)
    let level = Waterline.level(flooded: true, inverted: false)
    #expect(level + Waterline.desk([0, -1]) < -0.60)
    #expect(level + Waterline.desk([0, -0.15]) > -0.50)
}

@Test func threeDimensionalDropsSolveTheCistern() throws {
    var state = Archive(chapter: .cistern)
    for (size, target) in [(Measure.small, Site.middle), (.large, .receiver)] {
        var grip = Grip(origin: Layout.position(state), source: state.site)
        state.play(.tap(state.site))
        state.play(.resize(size))
        let end = Layout.socket(target) + V(0.02, 0.22, 0.14)
        let p = grip.position(translation: end - grip.origin)
        let site = try #require(grip.target(at: p, in: state))
        #expect(site == target)
        #expect(state.play(.tap(site)).cue == .socket)
        if site == .middle { state.play(.water) }
    }
    #expect(state.solved)
}

@Test func briefTrackingGapsAndSmallTremorsStayQuiet() {
    let state = Archive(chapter: .cistern)
    var hand = WetContact()
    func sample(_ time: Float, _ x: Float) -> WaterVoice? {
        hand.sample([x, -0.48, -0.4], surface: -0.46, source: .leftHand, state: state, time: time, dt: 0.011)?.voice
    }
    #expect(sample(0, 0) == .fingertip)
    for frame in 1...100 {
        #expect(sample(Float(frame) / 90, frame.isMultiple(of: 2) ? 0.002 : -0.002) == nil)
    }
    hand.loseTracking(at: 1.2)
    #expect(sample(1.22, 0) == nil)
    hand.loseTracking(at: 1.8)
    #expect(sample(1.87, 0) == .fingertip)
}

@Test func anObjectReleasedBesideItsStartingMountStaysInHand() {
    var state = Archive()
    var grip = Grip(origin: Layout.position(state), source: .cradle)
    state.play(.tap(.cradle))
    func released(_ x: Float) -> Site? {
        let p = grip.position(translation: [x, 0.06, 0])
        return grip.target(at: p, in: state)
    }
    #expect(released(0) == .cradle)
    #expect(released(0.18) == nil && released(-0.18) == nil)
}
