import Foundation

/// A Supabase session persisted in the Keychain.
struct AuthSession: Codable, Equatable {
    var accessToken: String
    var refreshToken: String
    var expiresAt: Date
    var email: String?

    var isExpired: Bool { expiresAt.timeIntervalSinceNow < 60 }
}

enum AuthError: LocalizedError {
    case invalidCredentials(String)
    case sessionExpired
    case network(String)

    var errorDescription: String? {
        switch self {
        case .invalidCredentials(let message): return message
        case .sessionExpired: return "Your session has expired. Please sign in again."
        case .network(let message): return message
        }
    }
}

/// Signs the owner in against Supabase Auth (REST) and keeps the tokens fresh.
@MainActor
final class AuthStore: ObservableObject {
    @Published private(set) var session: AuthSession?
    /// Why the owner was signed out (shown on the login screen).
    @Published var signOutReason: String?

    private static let keychainAccount = "supabase.session"
    private var refreshTask: Task<AuthSession, Error>?
    private let urlSession: URLSession

    init() {
        let config = URLSessionConfiguration.default
        config.timeoutIntervalForRequest = 30
        urlSession = URLSession(configuration: config)
        if let data = Keychain.get(Self.keychainAccount),
           let saved = try? JSONDecoder().decode(AuthSession.self, from: data) {
            session = saved
        }
    }

    var isSignedIn: Bool { session != nil }

    // MARK: Sign in / out

    func signIn(email: String, password: String) async throws {
        let body = ["email": email.trimmingCharacters(in: .whitespacesAndNewlines), "password": password]
        let new = try await tokenRequest(grantType: "password", body: body)
        signOutReason = nil
        store(new)
    }

    func signOut(reason: String? = nil) {
        signOutReason = reason
        refreshTask?.cancel()
        refreshTask = nil
        Keychain.delete(Self.keychainAccount)
        session = nil
    }

    // MARK: Tokens

    /// A non-expired access token, refreshing first if needed.
    func validAccessToken() async throws -> String {
        guard let current = session else { throw AuthError.sessionExpired }
        if !current.isExpired { return current.accessToken }
        return try await refresh().accessToken
    }

    /// Refreshes the session. Concurrent callers share one refresh request.
    @discardableResult
    func refresh() async throws -> AuthSession {
        if let refreshTask { return try await refreshTask.value }
        guard let current = session else { throw AuthError.sessionExpired }

        let task = Task<AuthSession, Error> { [weak self] in
            guard let self else { throw AuthError.sessionExpired }
            return try await self.tokenRequest(grantType: "refresh_token", body: ["refresh_token": current.refreshToken])
        }
        refreshTask = task
        defer { if refreshTask == task { refreshTask = nil } }

        do {
            let new = try await task.value
            // Signed out (or signed in as someone else) while the refresh was in flight:
            // never resurrect the old session.
            guard session?.refreshToken == current.refreshToken else {
                if let session { return session }
                throw AuthError.sessionExpired
            }
            var merged = new
            if merged.email == nil { merged.email = current.email }
            store(merged)
            return merged
        } catch AuthError.invalidCredentials {
            // Refresh token rejected: the owner must sign in again (unless a new session
            // was created meanwhile).
            if session?.refreshToken == current.refreshToken {
                signOut(reason: AuthError.sessionExpired.errorDescription)
            }
            throw AuthError.sessionExpired
        }
    }

    private func store(_ new: AuthSession) {
        if let data = try? JSONEncoder().encode(new) {
            Keychain.set(data, for: Self.keychainAccount)
        }
        session = new
    }

    // MARK: Supabase REST

    private struct TokenResponse: Decodable {
        struct User: Decodable { let email: String? }
        let access_token: String
        let refresh_token: String
        let expires_in: Double?
        let expires_at: Double?
        let user: User?
    }

    private struct SupabaseError: Decodable {
        let error: String?
        let error_description: String?
        let msg: String?
        let message: String?
        let error_code: String?
    }

    private func tokenRequest(grantType: String, body: [String: String]) async throws -> AuthSession {
        var components = URLComponents(url: Config.supabaseURL.appendingPathComponent("auth/v1/token"), resolvingAgainstBaseURL: false)!
        components.queryItems = [URLQueryItem(name: "grant_type", value: grantType)]
        var request = URLRequest(url: components.url!)
        request.httpMethod = "POST"
        request.setValue(Config.supabaseKey, forHTTPHeaderField: "apikey")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONEncoder().encode(body)

        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await urlSession.data(for: request)
        } catch {
            throw AuthError.network(APIError.describe(urlError: error))
        }
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0

        guard (200..<300).contains(status) else {
            let parsed = try? JSONDecoder().decode(SupabaseError.self, from: data)
            if (400..<500).contains(status) && status != 429 {
                let raw = parsed?.error_description ?? parsed?.msg ?? parsed?.message ?? parsed?.error
                let friendly: String
                if grantType == "password" {
                    if let raw, raw.lowercased().contains("invalid login") || raw.lowercased().contains("invalid_credentials") {
                        friendly = "That email and password don't match. Please try again."
                    } else if let raw, raw.lowercased().contains("email not confirmed") {
                        friendly = "Please confirm your email address first, then sign in."
                    } else {
                        friendly = raw ?? "Couldn't sign in. Please check your email and password."
                    }
                } else {
                    friendly = raw ?? "Your session has expired."
                }
                throw AuthError.invalidCredentials(friendly)
            }
            if status == 429 {
                throw AuthError.network("Too many sign-in attempts. Please wait a minute and try again.")
            }
            throw AuthError.network("The sign-in service is unavailable right now (HTTP \(status)). Please try again.")
        }

        let token: TokenResponse
        do {
            token = try JSONDecoder().decode(TokenResponse.self, from: data)
        } catch {
            throw AuthError.network("The sign-in service sent an unexpected reply. Please try again.")
        }
        let expiresAt: Date
        if let at = token.expires_at {
            expiresAt = Date(timeIntervalSince1970: at)
        } else {
            expiresAt = Date().addingTimeInterval(token.expires_in ?? 3600)
        }
        return AuthSession(
            accessToken: token.access_token,
            refreshToken: token.refresh_token,
            expiresAt: expiresAt,
            email: token.user?.email ?? body["email"]
        )
    }
}
