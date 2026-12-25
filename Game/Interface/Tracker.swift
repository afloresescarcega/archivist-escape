import ARKit
import QuartzCore
import RealityKit
import simd

// Reads the headset and, with permission, the player's hands.
@MainActor
final class Tracker {
    private let world = ARKitSession()
    private let device = WorldTrackingProvider()
    private var touch: ARKitSession?
    private var hands: HandTrackingProvider?

    // Sample only at entry and on explicit recenter. Do not tilt the floor with the viewer.
    func align(_ anchor: Entity) async {
        guard WorldTrackingProvider.isSupported else { return }
        if device.state == .initialized {
            do { try await world.run([device]) } catch { return }
        }
        for _ in 0..<30 {
            guard !Task.isCancelled else { return }
            if let pose = head, pose.columns.3.y > 0.25 {
                anchor.position = pose.columns.3.xyz
                anchor.orientation = turn(atan2(pose.columns.2.x, pose.columns.2.z))
                return
            }
            try? await Task.sleep(for: .milliseconds(20))
        }
    }

    // Fingertips stir the water and touch the residents. Pinches work without any of this.
    func reach() async {
        guard hands == nil, HandTrackingProvider.isSupported else { return }
        let session = ARKitSession()
        let permission = await session.requestAuthorization(for: [.handTracking])
        guard !Task.isCancelled, permission[.handTracking] == .allowed else { return }
        let provider = HandTrackingProvider()
        do {
            try await session.run([provider])
            guard !Task.isCancelled else {
                session.stop()
                return
            }
            touch = session
            hands = provider
        } catch {
            session.stop()
        }
    }

    func stop() {
        touch?.stop()
        touch = nil
        hands = nil
        world.stop()
    }

    private var head: simd_float4x4? {
        guard device.state == .running,
            let anchor = device.queryDeviceAnchor(atTimestamp: CACurrentMediaTime()), anchor.isTracked
        else { return nil }
        return anchor.originFromAnchorTransform
    }

    func sense(from anchor: Entity) -> Senses {
        var senses = Senses()
        let inverse = anchor.orientation.inverse
        func local(_ p: V) -> V { inverse.act(p - anchor.position) }
        if let head {
            senses.head = local(head.columns.3.xyz)
            senses.gaze = inverse * Rotation(head)
        }
        guard let hands, hands.state == .running else { return senses }
        func read(_ hand: HandAnchor?) -> Senses.Hand? {
            guard let hand, hand.isTracked, let skeleton = hand.handSkeleton else { return nil }
            func joint(_ name: HandSkeleton.JointName) -> V {
                local(
                    (hand.originFromAnchorTransform * skeleton.joint(name).anchorFromJointTransform).columns.3.xyz)
            }
            let tip = joint(.indexFingerTip)
            let pose = Pointing(
                wrist: joint(.wrist), knuckle: joint(.indexFingerKnuckle),
                middle: joint(.indexFingerIntermediateBase), tip: tip, thumb: joint(.thumbTip),
                others: [
                    (joint(.middleFingerKnuckle), joint(.middleFingerTip)),
                    (joint(.ringFingerKnuckle), joint(.ringFingerTip)),
                ])
            // People line a fingertip up with what they see.
            let aim = tip - senses.head
            let points = pose.holds && simd_length(aim) > 0.2
            return Senses.Hand(
                palm: (joint(.wrist) + joint(.middleFingerKnuckle)) / 2,
                fingertip: skeleton.joint(.indexFingerTip).isTracked ? tip : nil,
                pointing: points ? Ray(origin: senses.head, direction: simd_normalize(aim)) : nil)
        }
        let sample = hands.handAnchors(at: CACurrentMediaTime())
        senses.left = read(sample.leftHand)
        senses.right = read(sample.rightHand)
        return senses
    }
}

extension SIMD4<Float> {
    fileprivate var xyz: V { V(x, y, z) }
}
