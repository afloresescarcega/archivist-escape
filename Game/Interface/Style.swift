import SwiftUI

extension Color {
    static let abyss = Color(red: 0.023, green: 0.082, blue: 0.096)
    static let gold = Color(red: 1, green: 0.813, blue: 0.517)
    static let parchment = Color(red: 1, green: 0.961, blue: 0.867)
    static let tide = Color(red: 0.526, green: 0.934, blue: 0.854)
}

struct Seal: View {
    var body: some View {
        Canvas { ctx, size in
            ctx.scaleBy(x: size.width / 60, y: size.height / 60)
            let gold = GraphicsContext.Shading.color(.gold)
            for diameter: CGFloat in [42, 51] {
                let inset = 30 - diameter / 2
                ctx.stroke(
                    Path(ellipseIn: CGRect(x: inset, y: inset, width: diameter, height: diameter)),
                    with: gold, lineWidth: diameter == 42 ? 1.7 : 0.8)
            }
            let points: [CGPoint] = [
                CGPoint(x: 30, y: 0), CGPoint(x: 44, y: 30), CGPoint(x: 30, y: 60), CGPoint(x: 16, y: 30),
            ]
            var kite = Path()
            kite.addLines(points)
            kite.closeSubpath()
            ctx.stroke(kite, with: gold, lineWidth: 1.5)
            var core = Path()
            core.addLines([
                CGPoint(x: 30, y: 14), CGPoint(x: 38, y: 30), CGPoint(x: 30, y: 46), CGPoint(x: 22, y: 30),
            ])
            ctx.fill(core, with: gold)
            var bar = Path()
            bar.move(to: CGPoint(x: 0, y: 30))
            bar.addLine(to: CGPoint(x: 60, y: 30))
            ctx.stroke(bar, with: gold, lineWidth: 1)
        }
        .aspectRatio(1, contentMode: .fit)
        .accessibilityHidden(true)
    }
}

struct Inscription: View {
    let text: String
    var size: CGFloat = 14
    init(_ text: String, size: CGFloat = 14) {
        self.text = text
        self.size = size
    }
    var body: some View {
        Text(text.uppercased())
            .font(.system(size: size, weight: .medium, design: .monospaced))
            .tracking(size * 0.14)
            .foregroundStyle(Color.gold)
    }
}

struct Enamel: ViewModifier {
    let radius: CGFloat
    func body(content: Content) -> some View {
        let shape = RoundedRectangle(cornerRadius: radius, style: .continuous)
        content
            .foregroundStyle(Color.parchment)
            .background {
                shape.fill(
                    LinearGradient(
                        colors: [Color(red: 0.043, green: 0.165, blue: 0.174), .abyss],
                        startPoint: .topLeading, endPoint: .bottomTrailing))
                shape.strokeBorder(Color.gold.opacity(0.46), lineWidth: 1.2)
                shape.inset(by: 5).stroke(Color.gold.opacity(0.12), lineWidth: 1)
            }
            .shadow(color: .black.opacity(0.34), radius: 16, y: 8)
    }
}

extension View {
    func enamel(_ radius: CGFloat = 32) -> some View { modifier(Enamel(radius: radius)) }
}

struct CommandButton: View {
    let title: String
    let symbol: String
    var primary = false
    var action: () -> Void

    var body: some View {
        Button(action: action) {
            Label(title, systemImage: symbol)
                .font(.system(size: 18, weight: .semibold))
                .padding(.horizontal, 7)
                .frame(minHeight: 34)
                .foregroundStyle(primary ? .abyss : Color.parchment)
        }
        .tint(primary ? Color.gold : Color.white.opacity(0.13))
        .accessibilityLabel(title)
    }
}

struct RoundButton: View {
    let title: String
    let symbol: String
    var action: () -> Void
    var body: some View {
        Button(action: action) {
            Image(systemName: symbol).font(.system(size: 21, weight: .medium)).frame(width: 34, height: 34)
        }
        .buttonBorderShape(.circle)
        .accessibilityLabel(title)
        .help(title)
    }
}
