import Foundation
import RealityKit
import Testing
import simd

@testable import ArchiveCore

@MainActor
private func player(at chapter: Chapter = .scriptorium, in store: UserDefaults = freshStore()) async throws
    -> Rehearsal
{
    store.set(try JSONEncoder().encode(Archive(chapter: chapter)), forKey: "passage.v1")
    let session = Session(store: store)
    session.sound = false
    session.still = true  // Shortens the wait while the crystal writes.
    session.begin(newGame: false)
    let stage = Stage(session: session)
    let resources = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
        .appendingPathComponent("Game/Resources")
    let player = Rehearsal(stage: stage, prepare: { await stage.prepare(in: resources) }) { stage.frame(1.0 / 60) }
    await stage.prepare(in: resources)
    await player.wait(0.2)
    return player
}

private func freshStore() -> UserDefaults {
    let name = "LastIndexTests-\(UUID().uuidString)"
    let store = UserDefaults(suiteName: name)!
    store.removePersistentDomain(forName: name)
    return store
}

// Each room on its own, so they can run side by side.
@MainActor
@Test(arguments: [Chapter.scriptorium, .cistern, .meridian, .confluence, .table])
func handsAloneFinish(_ chapter: Chapter) async throws {
    let store = freshStore()
    let player = try await player(at: chapter, in: store)
    let next = Chapter(rawValue: chapter.rawValue + 1)!
    await player.play(chapter)
    #expect(player.problems.isEmpty)
    #expect(player.game.chapter == next && !player.session.crossing)
    let saved = Session(store: store)
    #expect(saved.game.chapter == next && saved.choir.met == player.session.choir.met)
}

@MainActor
@Test func theFarewellWaitsForALookAround() async throws {
    let player = try await player(at: .escaped)
    #expect(player.stage.settled && player.session.sheet == nil)
    await player.wait(20)
    #expect(player.session.sheet == nil)
    await player.wait(6)
    #expect(player.session.sheet == .farewell)
    // The farewell can't be thrown away, but it can be set aside.
    await player.tossPage()
    #expect(player.session.sheet == .farewell)
}

@MainActor
@Test func handsMeetTheRoom() async throws {
    let player = try await player()
    let session = player.session

    // Pinching a light greets it, and it introduces itself.
    let id = try #require(session.choir.present(in: .scriptorium).first)
    await player.close(on: .resident(id), at: Resident.all[id].home)
    await player.wait(0.3)
    await player.open()
    #expect(session.choir.knows(id) && player.stage.caption == .resident(id))

    // So does touching one.
    let other = try #require(session.choir.present(in: .scriptorium).first { !session.choir.knows($0) })
    player.stage.senses.right = .init(palm: .zero, fingertip: player.stage.lanterns!.position(other))
    await player.wait(0.05)
    #expect(session.choir.knows(other))
    player.stage.senses.right = nil

    // A pointing finger calls a light closer.
    await player.wait(2)
    let far = player.stage.lanterns!.position(other)!
    player.stage.senses.right = .init(
        palm: V(0.2, -0.2, -0.3), fingertip: nil, pointing: Ray(origin: .zero, direction: simd_normalize(far)))
    await player.wait(2)
    #expect(simd_length(player.stage.lanterns!.position(other)!) < simd_length(far) * 0.7)
    player.stage.senses.right = nil

    // A cupped ear hears a whisper, and a second one says more.
    player.stage.senses.left = .init(palm: V(-0.13, -0.02, 0.02))
    await player.wait(0.8)
    guard case .whisper(let first) = player.stage.caption else {
        Issue.record("Nobody whispered")
        return
    }
    player.stage.senses.left = .init(palm: V(-0.2, -0.4, -0.3))
    await player.wait(0.2)
    player.stage.senses.left = .init(palm: V(-0.13, -0.02, 0.02))
    await player.wait(0.8)
    #expect(player.stage.caption != .whisper(first))
    player.stage.senses.left = nil

    // The seal pauses, the book opens, and a short tug does neither.
    await player.close(on: .tool(.seal), at: Tool.seal.place)
    await player.move(by: front * 0.02)
    await player.open()
    #expect(session.sheet == nil && session.notice.contains("Keep hold"))
    await player.pull(.tool(.seal), at: Tool.seal.place)
    #expect(session.sheet == .settings)
    session.sheet = nil
    await player.pull(.part(.journal), at: Layout.journal)
    #expect(session.sheet == .record(0))
    await player.tossPage()
    await player.pull(.part(.carrier), at: Layout.carrier)
    #expect(session.sheet == .manifest)
    player.stage.drag(page: V(0.05, 0, 0), released: false)
    await player.wait(0.3)
    player.stage.drag(page: V(0.05, 0, 0), released: true)
    #expect(session.sheet == .manifest && player.stage.hands.page == .zero)
    await player.tossPage()
    #expect(session.sheet == nil)
}

@MainActor
@Test func thrownObjectsReboundAndHangInTheAir() async throws {
    let player = try await player()
    await player.grab()
    await player.move(by: V(0.5, 0.4, 0.2), over: 0.25)
    await player.open()
    #expect(player.stage.current!.toss != nil)
    let start = player.held
    await player.wait(0.3)
    #expect(simd_distance(start, player.held) > 0.2)
    await player.wait(5)
    #expect(player.stage.current!.toss == nil && player.game.site == .hand)
    #expect(player.stage.current!.suspended != nil)
}

@MainActor
@Test func theGlassStudiesTheStreet() async throws {
    let player = try await player()
    let sight = try #require(Sighting.in(.scriptorium).first)
    // Hold the glass between the eye and the street.
    let spot = simd_normalize(sight.at) * 0.5
    await player.close(on: .tool(.lens), at: Tool.lens.place, hand: spot - up * 0.15)
    await player.wait(2)
    #expect(player.stage.lens!.raised)
    #expect(player.session.vigil.knows(sight.id) && player.stage.caption == .sight(sight))
    await player.open()
    #expect(!player.stage.lens!.raised)
}

@MainActor
@Test func aWristCanTurnTheGlassToo() async throws {
    let player = try await player(at: .meridian)
    #expect(player.game.inverted)
    let axis = player.stage.machines!.tools[.glass]!.orientation.act(front)
    var pinch = Pinch(
        id: "r", handle: .tool(.glass), at: Tool.glass.place, hand: V(0.2, -0.3, -0.4), wrist: turn(0))
    player.stage.feel([pinch], ended: [])
    for i in 1...50 {
        pinch.wrist = turn(Float(i) * 0.04, axis)
        player.stage.feel([pinch], ended: [])
        player.stage.frame(1.0 / 60)
    }
    player.stage.feel([], ended: [pinch])
    #expect(!player.game.inverted)
}
