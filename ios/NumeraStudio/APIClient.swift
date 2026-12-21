import Foundation

// MARK: - Errors

enum APIError: LocalizedError {
    /// HTTP error with the server's {"error","code"} body.
    case server(status: Int, code: String?, message: String?)
    case notOwner
    case sessionExpired
    case network(String)
    case invalidResponse

    var code: String? {
        if case .server(_, let code, _) = self { return code }
        return nil
    }

    /// The server can't make AI photos, but the owner can still publish the original photo.
    var offersOriginalFallback: Bool {
        code == "plan_required" || code == "not_configured"
    }

    var errorDescription: String? {
        switch self {
        case .notOwner:
            return "This account is not a Numera owner. Sign in with the shop's owner account."
        case .sessionExpired:
            return "Your session has expired. Please sign in again."
        case .network(let message):
            return message
        case .invalidResponse:
            return "The server sent an unexpected reply. Please try again."
        case .server(let status, let code, let message):
            switch code {
            case "plan_required":
                return "AI photos need the ElevenLabs Pro plan. You can still publish your original photo."
            case "not_configured":
                return "AI photos aren't switched on yet (the ElevenLabs key isn't set on the server). You can still publish your original photo."
            case "rate_limited":
                return "The AI photo service is busy or your limit was reached. Please wait a minute and try again."
            case "provider_error":
                // The server's message is owner-facing and often actionable (bad key, save failed).
                if let message, !message.isEmpty { return message }
                return "The AI photo service had a problem. Please try again in a moment."
            case "bad_request":
                return message ?? "Something about that request wasn't right. Please check and try again."
            default:
                if let message, !message.isEmpty { return message }
                if status >= 500 { return "The server had a problem (HTTP \(status)). Please try again." }
                return "Something went wrong (HTTP \(status))."
            }
        }
    }

    static func describe(urlError error: Error) -> String {
        guard let urlError = error as? URLError else { return error.localizedDescription }
        switch urlError.code {
        case .notConnectedToInternet, .networkConnectionLost, .dataNotAllowed:
            return "You're offline. Check your internet connection and try again."
        case .timedOut:
            return "The server took too long to answer. It may still be waking up. Please try again."
        case .cannotFindHost, .cannotConnectToHost, .dnsLookupFailed:
            return "Couldn't reach the Numera server. Please try again in a moment."
        case .cancelled:
            return "The request was cancelled."
        default:
            return urlError.localizedDescription
        }
    }
}

// MARK: - Multipart

struct MultipartFormData {
    let boundary = "NumeraBoundary-\(UUID().uuidString)"
    private(set) var body = Data()

    var contentType: String { "multipart/form-data; boundary=\(boundary)" }

    mutating func addField(_ name: String, _ value: String) {
        append("--\(boundary)\r\n")
        append("Content-Disposition: form-data; name=\"\(name)\"\r\n\r\n")
        append("\(value)\r\n")
    }

    mutating func addFile(_ name: String, filename: String, mimeType: String, data: Data) {
        append("--\(boundary)\r\n")
        append("Content-Disposition: form-data; name=\"\(name)\"; filename=\"\(filename)\"\r\n")
        append("Content-Type: \(mimeType)\r\n\r\n")
        body.append(data)
        append("\r\n")
    }

    func finalized() -> Data {
        var out = body
        out.append(Data("--\(boundary)--\r\n".utf8))
        return out
    }

    private mutating func append(_ string: String) {
        body.append(Data(string.utf8))
    }
}

// MARK: - Client

/// Talks to the Numera API (Express on Render). Adds the owner's Bearer token,
/// refreshes once on 401, and maps error codes to owner-facing messages.
@MainActor
final class APIClient: ObservableObject {
    /// True while a request has been running longer than `Config.slowCallThreshold`.
    @Published private(set) var isWakingServer = false

    private let auth: AuthStore
    private let urlSession: URLSession
    private var slowCalls = 0
    private let decoder = JSONDecoder()

    init(auth: AuthStore) {
        self.auth = auth
        let config = URLSessionConfiguration.default
        config.timeoutIntervalForRequest = Config.requestTimeout
        config.timeoutIntervalForResource = Config.requestTimeout * 2
        config.waitsForConnectivity = false
        urlSession = URLSession(configuration: config)
    }

    // MARK: Endpoints

    func studioStatus() async throws -> StudioStatus {
        try await send(path: "studio/status", method: "GET")
    }

    /// POST /api/studio/generate -> job ids.
    func generate(jpegs: [Data], category: GarmentCategory, scene: StudioScene, variants: Int) async throws -> [String] {
        var form = MultipartFormData()
        form.addField("category", category.rawValue)
        form.addField("scene", scene.rawValue)
        form.addField("variants", String(min(max(variants, 1), 3)))
        for (i, data) in jpegs.prefix(4).enumerated() {
            form.addFile("file", filename: "piece-\(i + 1).jpg", mimeType: "image/jpeg", data: data)
        }
        let response: GenerateResponse = try await send(
            path: "studio/generate", method: "POST",
            body: form.finalized(), contentType: form.contentType
        )
        let ids = response.jobs.map(\.id)
        guard ids.allSatisfy(Self.isValidJobID) else { throw APIError.invalidResponse }
        return ids
    }

    func job(id: String) async throws -> StudioJob {
        // Same charset the server accepts. Never percent-encode here: appendingPathComponent
        // already encodes, so pre-escaping would double-encode ("%" -> "%25").
        guard Self.isValidJobID(id) else { throw APIError.invalidResponse }
        return try await send(path: "studio/jobs/\(id)", method: "GET", trackSlow: false)
    }

    static func isValidJobID(_ id: String) -> Bool {
        (4...128).contains(id.count) && id.unicodeScalars.allSatisfy {
            ("a"..."z").contains($0) || ("A"..."Z").contains($0) || ("0"..."9").contains($0) || $0 == "-" || $0 == "_"
        }
    }

    /// POST /api/upload (field "file") -> permanent image URL.
    func upload(jpeg: Data) async throws -> String {
        var form = MultipartFormData()
        form.addFile("file", filename: "piece.jpg", mimeType: "image/jpeg", data: jpeg)
        let response: UploadResponse = try await send(
            path: "upload", method: "POST",
            body: form.finalized(), contentType: form.contentType
        )
        return response.imageURL
    }

    /// POST /api/studio/name -> an AI-written catalogue name for the piece.
    func suggestName(_ request: NameRequest) async throws -> String {
        let body = try JSONEncoder().encode(request)
        let response: NameResponse = try await send(
            path: "studio/name", method: "POST",
            body: body, contentType: "application/json", trackSlow: false
        )
        return response.name
    }

    /// Claude reads the garment's true colour from the original photo and names it (e.g. "Oxblood Maroon").
    func detectColour(jpegs: [Data], category: GarmentCategory) async throws -> String {
        var form = MultipartFormData()
        form.addField("category", category.rawValue)
        for (i, data) in jpegs.prefix(4).enumerated() {
            form.addFile("file", filename: "piece-\(i + 1).jpg", mimeType: "image/jpeg", data: data)
        }
        let response: ColourResponse = try await send(
            path: "studio/colour", method: "POST",
            body: form.finalized(), contentType: form.contentType, trackSlow: false
        )
        return response.colour
    }

    func createProduct(_ input: ProductInput) async throws -> CreatedProduct {
        let body = try JSONEncoder().encode(input)
        return try await send(path: "products", method: "POST", body: body, contentType: "application/json")
    }

    // MARK: Product management

    /// Every posting, in the website's order.
    func listProducts() async throws -> [Product] {
        try await send(path: "products", method: "GET")
    }

    func updateProduct(id: String, _ update: ProductUpdate) async throws -> Product {
        let body = try JSONEncoder().encode(update)
        return try await send(path: "products/\(try Self.safeID(id))", method: "PATCH", body: body, contentType: "application/json")
    }

    /// Deletes the posting and its photos on the server. Cannot be undone.
    func deleteProduct(id: String) async throws {
        _ = try await sendRaw(path: "products/\(try Self.safeID(id))", method: "DELETE", body: nil, contentType: nil, trackSlow: true)
    }

    /// Saves the website order of postings (first id shows first).
    func reorderProducts(ids: [String]) async throws {
        let body = try JSONEncoder().encode(["ids": ids])
        _ = try await sendRaw(path: "products/reorder", method: "POST", body: body, contentType: "application/json", trackSlow: true)
    }

    /// Product ids are UUIDs (older rows may be numeric). Anything else is refused before it reaches a URL.
    private static func safeID(_ id: String) throws -> String {
        guard (1...64).contains(id.count),
              id.unicodeScalars.allSatisfy({ CharacterSet.alphanumerics.contains($0) || $0 == "-" })
        else { throw APIError.invalidResponse }
        return id
    }

    // MARK: Core

    private func send<T: Decodable>(
        path: String,
        method: String,
        body: Data? = nil,
        contentType: String? = nil,
        trackSlow: Bool = true
    ) async throws -> T {
        let data = try await sendRaw(path: path, method: method, body: body, contentType: contentType, trackSlow: trackSlow)
        do {
            return try decoder.decode(T.self, from: data)
        } catch {
            throw APIError.invalidResponse
        }
    }

    /// Runs the request with auth, one token refresh on 401, and error mapping; returns the raw body.
    private func sendRaw(
        path: String,
        method: String,
        body: Data?,
        contentType: String?,
        trackSlow: Bool
    ) async throws -> Data {
        let slowTimer = trackSlow ? startSlowTimer() : nil
        defer { if let slowTimer { stopSlowTimer(slowTimer) } }

        var (data, status) = try await perform(path: path, method: method, body: body, contentType: contentType, forceRefresh: false)
        if status == 401 {
            // Token may have been revoked or expired early: refresh once and retry.
            (data, status) = try await perform(path: path, method: method, body: body, contentType: contentType, forceRefresh: true)
            if status == 401 {
                auth.signOut(reason: APIError.sessionExpired.errorDescription)
                throw APIError.sessionExpired
            }
        }

        guard (200..<300).contains(status) else {
            if status == 403 { throw APIError.notOwner }
            let parsed = try? decoder.decode(APIErrorBody.self, from: data)
            throw APIError.server(status: status, code: parsed?.code, message: parsed?.error)
        }
        return data
    }

    private func perform(path: String, method: String, body: Data?, contentType: String?, forceRefresh: Bool) async throws -> (Data, Int) {
        let token: String
        do {
            if forceRefresh {
                token = try await auth.refresh().accessToken
            } else {
                token = try await auth.validAccessToken()
            }
        } catch let error as AuthError {
            if case .network(let message) = error { throw APIError.network(message) }
            throw APIError.sessionExpired
        }

        var request = URLRequest(url: Config.apiBase.appendingPathComponent(path))
        request.httpMethod = method
        request.timeoutInterval = Config.requestTimeout
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        if let contentType { request.setValue(contentType, forHTTPHeaderField: "Content-Type") }
        request.httpBody = body

        do {
            let (data, response) = try await urlSession.data(for: request)
            guard let http = response as? HTTPURLResponse else { throw APIError.invalidResponse }
            return (data, http.statusCode)
        } catch let error as APIError {
            throw error
        } catch {
            throw APIError.network(APIError.describe(urlError: error))
        }
    }

    // MARK: Slow-call hint

    private final class SlowTimer {
        var task: Task<Void, Never>?
        var fired = false
    }

    private func startSlowTimer() -> SlowTimer {
        let timer = SlowTimer()
        timer.task = Task { [weak self] in
            try? await Task.sleep(nanoseconds: UInt64(Config.slowCallThreshold * 1_000_000_000))
            guard !Task.isCancelled, let self else { return }
            timer.fired = true
            self.slowCalls += 1
            self.isWakingServer = true
        }
        return timer
    }

    private func stopSlowTimer(_ timer: SlowTimer) {
        timer.task?.cancel()
        if timer.fired {
            slowCalls = max(0, slowCalls - 1)
            isWakingServer = slowCalls > 0
        }
    }
}
