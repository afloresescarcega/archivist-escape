import RealityKit
import simd

extension Workshop {
    func clasp() {
        for i in 0..<4 {
            let a = Float(i) * tau / 4
            let point = radial(a) * 0.143
            ring(
                .zero, 0.143, 0.003, 0.003, .flame, turn(.pi / 2, right), segments: 11, start: a + 0.119,
                sweep: 1.31)
            star(point, 0.008, 0.023, .mint)
            for sign: Float in [-1, 1] {
                rod(point, point * 0.88 + up * (sign * 0.052), 0.003, .gilt)
            }
        }
    }

    func dockingGuide(_ color: Finish) {
        for i in 0..<4 {
            let a = Float(i) * tau / 4
            ring(
                .zero, 0.244, 0.015, 0.008, color, turn(.pi / 2, right), segments: 14, start: a + 0.12, sweep: 1.33)
            let p = radial(a) * 0.244
            star(p, 0.015, 0.031, color)
            for j in 0..<4 {
                let h = Float(j + 1) * 0.035
                box(p + up * h, V(0.004, 0.016, 0.004), color)
            }
        }
    }
}

extension Gallery {
    func carry(
        _ translation: V, state: Archive, released: Bool, animated: Bool,
        apply: (Command) -> Archive
    ) {
        guard state.chapter == game.chapter, state.chapter.isRoom, !state.sealed, let model = parts[.artifact]
        else { return }
        var current = state
        if grip == nil {
            guard !released else { return }
            if state.chapter == .confluence && state.primed { return }
            model.stopAllAnimations()
            grip = Grip(origin: model.position, source: state.site)
            if state.site != .hand { current = apply(.tap(state.site)) }
            suspended = nil
        }
        guard current.site == .hand, var held = grip else {
            releaseGrip(current, suspend: false, animated: animated)
            return
        }
        let position = held.position(translation: translation)
        let destination = held.target(at: position, in: current)
        grip = held
        moveGrip(to: position, over: destination, state: current)
        guard released else { return }
        if let destination { current = apply(.tap(destination)) }
        let keep = destination == nil && (held.moved || held.source == .hand)
        releaseGrip(current, suspend: keep, animated: animated)
    }

    func moveGrip(to p: V, over site: Site?, state: Archive) {
        guard grip != nil, let model = parts[.artifact] else { return }
        model.position = p
        model.scale = V(repeating: state.measure.factor)
        if let clasp = parts[.clasp] {
            clasp.isEnabled = true
            clasp.transform = model.transform
        }
        parts[.accept]?.isEnabled = false
        parts[.reject]?.isEnabled = false
        guard let site else { return }
        var preview = state
        let valid = preview.play(.tap(site)).cue != .blocked
        let guide = parts[valid ? .accept : .reject]
        guide?.position = Layout.socket(site) + up * 0.019
        guide?.isEnabled = true
    }

    func releaseGrip(_ game: Archive, suspend: Bool, animated: Bool) {
        guard grip != nil else { return }
        grip = nil
        parts[.clasp]?.isEnabled = false
        parts[.accept]?.isEnabled = false
        parts[.reject]?.isEnabled = false
        if suspend && game.site == .hand, let model = parts[.artifact] {
            suspended = Grip.restingPoint(model.position, size: game.measure)
        }
        place(
            .artifact, at: suspended ?? Layout.position(game), scale: game.apparent.factor, animated: animated,
            duration: 0.21)
    }
}
