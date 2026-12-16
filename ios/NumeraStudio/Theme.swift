import SwiftUI

extension Color {
    static let numeraEmerald = Color(red: 0x12 / 255, green: 0x2a / 255, blue: 0x26 / 255)
    static let numeraGold = Color(red: 0xb5 / 255, green: 0x8e / 255, blue: 0x4c / 255)
    static let numeraIvory = Color(red: 0xfa / 255, green: 0xf7 / 255, blue: 0xf0 / 255)
    static let numeraEmeraldSoft = Color(red: 0x12 / 255, green: 0x2a / 255, blue: 0x26 / 255).opacity(0.08)
}

extension Font {
    static func numeraTitle(_ size: CGFloat = 30) -> Font { .system(size: size, weight: .semibold, design: .serif) }
    static func numeraHeading(_ size: CGFloat = 20) -> Font { .system(size: size, weight: .semibold, design: .serif) }
}

/// Filled gold primary button.
struct NumeraPrimaryButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.headline)
            .foregroundStyle(Color.numeraIvory)
            .frame(maxWidth: .infinity)
            .padding(.vertical, 15)
            .background(
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .fill(isEnabled ? Color.numeraEmerald : Color.numeraEmerald.opacity(0.35))
            )
            .overlay(
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .stroke(Color.numeraGold.opacity(isEnabled ? 0.9 : 0.3), lineWidth: 1)
            )
            .opacity(configuration.isPressed ? 0.85 : 1)
            .scaleEffect(configuration.isPressed ? 0.98 : 1)
    }
}

/// Outlined secondary button.
struct NumeraSecondaryButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.subheadline.weight(.semibold))
            .foregroundStyle(Color.numeraEmerald.opacity(isEnabled ? 1 : 0.4))
            .frame(maxWidth: .infinity)
            .padding(.vertical, 13)
            .background(
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .fill(Color.white.opacity(configuration.isPressed ? 0.6 : 1))
            )
            .overlay(
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .stroke(Color.numeraGold, lineWidth: 1)
            )
    }
}

/// White rounded card used for form sections.
struct NumeraCard<Content: View>: View {
    var title: String?
    @ViewBuilder var content: Content

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if let title {
                Text(title.uppercased())
                    .font(.caption.weight(.semibold))
                    .tracking(1.2)
                    .foregroundStyle(Color.numeraGold)
            }
            content
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(
            RoundedRectangle(cornerRadius: 18, style: .continuous)
                .fill(Color.white)
                .shadow(color: Color.numeraEmerald.opacity(0.06), radius: 10, y: 4)
        )
    }
}

/// Inline error / info banner.
struct NoticeBanner: View {
    enum Kind { case error, info }
    var kind: Kind = .error
    var message: String

    var body: some View {
        HStack(alignment: .top, spacing: 10) {
            Image(systemName: kind == .error ? "exclamationmark.triangle.fill" : "info.circle.fill")
                .foregroundStyle(kind == .error ? Color.red.opacity(0.8) : Color.numeraGold)
            Text(message)
                .font(.subheadline)
                .foregroundStyle(Color.numeraEmerald)
                .fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: 0)
        }
        .padding(12)
        .background(
            RoundedRectangle(cornerRadius: 12, style: .continuous)
                .fill(kind == .error ? Color.red.opacity(0.07) : Color.numeraGold.opacity(0.12))
        )
    }
}

/// The ivory page background used on every screen.
struct NumeraBackground: ViewModifier {
    func body(content: Content) -> some View {
        content
            .scrollContentBackground(.hidden)
            .background(Color.numeraIvory.ignoresSafeArea())
    }
}

extension View {
    func numeraBackground() -> some View { modifier(NumeraBackground()) }
}
