import SwiftUI

struct LoginView: View {
    @EnvironmentObject private var auth: AuthStore
    @EnvironmentObject private var api: APIClient

    @State private var email = ""
    @State private var password = ""
    @State private var isWorking = false
    @State private var errorMessage: String?
    @FocusState private var focused: Field?

    private enum Field { case email, password }

    private var canSubmit: Bool {
        email.contains("@") && !password.isEmpty && !isWorking
    }

    var body: some View {
        ScrollView {
            VStack(spacing: 28) {
                header
                    .padding(.top, 60)

                VStack(spacing: 14) {
                    TextField("Email", text: $email)
                        .textContentType(.username)
                        .keyboardType(.emailAddress)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .focused($focused, equals: .email)
                        .submitLabel(.next)
                        .onSubmit { focused = .password }
                        .modifier(LoginFieldStyle())

                    SecureField("Password", text: $password)
                        .textContentType(.password)
                        .focused($focused, equals: .password)
                        .submitLabel(.go)
                        .onSubmit { if canSubmit { Task { await signIn() } } }
                        .modifier(LoginFieldStyle())

                    if let message = errorMessage ?? auth.signOutReason {
                        NoticeBanner(message: message)
                    }

                    Button {
                        Task { await signIn() }
                    } label: {
                        HStack(spacing: 8) {
                            if isWorking { ProgressView().tint(.numeraIvory) }
                            Text(isWorking ? "Signing in..." : "Sign in")
                        }
                    }
                    .buttonStyle(NumeraPrimaryButtonStyle())
                    .disabled(!canSubmit)
                    .padding(.top, 6)
                }
                .padding(20)
                .background(
                    RoundedRectangle(cornerRadius: 22, style: .continuous)
                        .fill(Color.white)
                        .shadow(color: Color.numeraEmerald.opacity(0.08), radius: 16, y: 6)
                )

                Text("Use the same owner account as the Shop Portal on numeraboutique.in.")
                    .font(.footnote)
                    .foregroundStyle(Color.numeraEmerald.opacity(0.6))
                    .multilineTextAlignment(.center)
            }
            .padding(.horizontal, 24)
            .padding(.bottom, 40)
        }
        .scrollDismissesKeyboard(.interactively)
        .numeraBackground()
    }

    private var header: some View {
        VStack(spacing: 10) {
            ZStack {
                Circle()
                    .fill(Color.numeraEmerald)
                    .frame(width: 84, height: 84)
                Circle()
                    .stroke(Color.numeraGold, lineWidth: 1.5)
                    .frame(width: 76, height: 76)
                Text("N")
                    .font(.system(size: 40, weight: .semibold, design: .serif))
                    .foregroundStyle(Color.numeraGold)
            }
            Text("Numera Studio")
                .font(.numeraTitle(32))
                .foregroundStyle(Color.numeraEmerald)
            Text("Turn a quick photo into a catalogue shot")
                .font(.subheadline)
                .foregroundStyle(Color.numeraGold)
        }
    }

    private func signIn() async {
        guard canSubmit else { return }
        focused = nil
        isWorking = true
        errorMessage = nil
        defer { isWorking = false }

        do {
            try await auth.signIn(email: email, password: password)
        } catch {
            errorMessage = error.localizedDescription
            return
        }

        // Confirm this account is a shop owner (the API answers 403 otherwise).
        do {
            _ = try await api.studioStatus()
        } catch APIError.notOwner {
            auth.signOut(reason: APIError.notOwner.errorDescription)
            return
        } catch {
            // Server asleep or unreachable: let the owner in, later calls will explain.
        }
        password = ""
    }
}

private struct LoginFieldStyle: ViewModifier {
    func body(content: Content) -> some View {
        content
            .padding(14)
            .background(
                RoundedRectangle(cornerRadius: 12, style: .continuous)
                    .fill(Color.numeraIvory)
            )
            .overlay(
                RoundedRectangle(cornerRadius: 12, style: .continuous)
                    .stroke(Color.numeraGold.opacity(0.5), lineWidth: 1)
            )
            .foregroundStyle(Color.numeraEmerald)
    }
}
