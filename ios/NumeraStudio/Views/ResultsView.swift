import SwiftUI

/// Local view state for one generation job.
struct JobProgress: Identifiable, Equatable {
    let id: String
    var status: JobState = .pending
    var imageURL: String?
    var error: String?
}

/// Colour check of one AI photo against the owner's own photo.
struct ColourCheck {
    enum Verdict { case working, matched, mayDiffer, unchecked }
    var verdict: Verdict
    /// The colour-matched photo, when it was changed. Uploaded only if the owner picks it.
    var image: UIImage?
    var jpeg: Data?
    var uploadedURL: String?
}

struct ResultsView: View {
    let jobIDs: [String]

    @EnvironmentObject private var api: APIClient
    @EnvironmentObject private var flow: StudioFlow

    @State private var jobs: [JobProgress] = []
    @State private var selected: [String] = []   // image URLs, in tap order (first = cover)
    @State private var isPolling = false
    @State private var pollRun = 0
    @State private var pollTrigger = 0
    @State private var jobFailures: [String: Int] = [:]
    @State private var pollError: String?
    @State private var startedAt = Date()
    @State private var actionError: String?
    @State private var colours: [String: ColourCheck] = [:]   // by the AI photo's URL
    @State private var isUploading = false

    private static let maxPhotos = 6
    private static let maxJobFailures = 5
    private let columns = [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)]

    private var finishedCount: Int { jobs.filter { $0.status == .completed }.count }
    private var allDone: Bool { !jobs.isEmpty && jobs.allSatisfy { $0.status.isTerminal } }
    private var isMatchingSelected: Bool { selected.contains { colours[$0] == nil || colours[$0]?.verdict == .working } }
    private var someMayDiffer: Bool { colours.values.contains { $0.verdict == .mayDiffer || $0.verdict == .unchecked } }
    private var allFailed: Bool { allDone && finishedCount == 0 }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                header

                LazyVGrid(columns: columns, spacing: 12) {
                    ForEach(jobs) { job in
                        JobTile(job: job,
                                colour: job.imageURL.flatMap { colours[$0] },
                                selectionIndex: job.imageURL.flatMap { selected.firstIndex(of: $0) },
                                onTap: { toggle(job) })
                    }
                }

                if allDone && someMayDiffer {
                    Text("Where it says the colour may differ, compare it with your own photo before publishing. A True photo always keeps the exact colours.")
                        .font(.footnote)
                        .foregroundStyle(Color.numeraEmerald.opacity(0.75))
                }

                if let pollError {
                    NoticeBanner(message: pollError)
                }
                if let actionError {
                    NoticeBanner(message: actionError)
                }

                footer
            }
            .padding(.horizontal, 18)
            .padding(.bottom, 32)
        }
        .numeraBackground()
        .navigationTitle("Your photos")
        .navigationBarTitleDisplayMode(.inline)
        // View-scoped: cancelled when the screen goes away, restarted by "Check again".
        .task(id: pollTrigger) {
            if jobs.isEmpty {
                jobs = jobIDs.map { JobProgress(id: $0) }
                startedAt = Date()
            }
            await poll()
        }
    }

    // MARK: Sections

    private var header: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(allDone ? "Pick your favourites" : "Creating your photos")
                .font(.numeraTitle(26))
                .foregroundStyle(Color.numeraEmerald)
            Text(allDone
                 ? "Tap to select one or more. The first one you pick becomes the cover."
                 : "This usually takes under a minute. You can keep this screen open.")
                .font(.subheadline)
                .foregroundStyle(Color.numeraEmerald.opacity(0.7))
        }
        .padding(.top, 8)
    }

    @ViewBuilder
    private var footer: some View {
        VStack(spacing: 12) {
            if !selected.isEmpty {
                Button {
                    Task { await continueWithSelected() }
                } label: {
                    HStack(spacing: 8) {
                        if isUploading || isMatchingSelected { ProgressView().tint(.numeraIvory) }
                        Text(isUploading ? "Saving photos..."
                             : isMatchingSelected ? "Matching colours..."
                             : selected.count == 1 ? "Continue with 1 photo" : "Continue with \(selected.count) photos")
                    }
                }
                .buttonStyle(NumeraPrimaryButtonStyle())
                .disabled(isUploading || isMatchingSelected)
            }

            if pollError != nil && !isPolling && !allDone {
                Button {
                    startedAt = Date()
                    pollTrigger += 1   // restarts the view-scoped polling task
                } label: {
                    Label("Check again", systemImage: "arrow.clockwise")
                }
                .buttonStyle(NumeraPrimaryButtonStyle())
            }

            if allDone || pollError != nil {
                Button {
                    if !flow.path.isEmpty { flow.path.removeLast() }
                } label: {
                    Label("Try again with different settings", systemImage: "arrow.counterclockwise")
                }
                .buttonStyle(NumeraSecondaryButtonStyle())
            }

            if allFailed || pollError != nil || allDone {
                Button {
                    Task {
                        actionError = nil
                        if let error = await flow.publishOriginal(api: api) {
                            actionError = error.localizedDescription
                        }
                    }
                } label: {
                    HStack(spacing: 8) {
                        if flow.isUploadingOriginal { ProgressView() }
                        Text(flow.isUploadingOriginal ? "Uploading photo..." : "Publish original photo instead")
                    }
                }
                .buttonStyle(NumeraSecondaryButtonStyle())
                .disabled(flow.isUploadingOriginal || flow.jpeg == nil)
            }

            if isPolling && !allDone {
                HStack(spacing: 8) {
                    ProgressView().tint(.numeraGold)
                    Text("\(finishedCount) of \(jobs.count) ready")
                        .font(.footnote)
                        .foregroundStyle(Color.numeraEmerald.opacity(0.7))
                }
                .frame(maxWidth: .infinity)
            }
        }
        .padding(.top, 4)
    }

    // MARK: Colour

    /// Checks one finished AI photo against the owner's photos and corrects its garment colours.
    private func matchColour(_ urlString: String) async {
        guard colours[urlString] == nil else { return }
        colours[urlString] = ColourCheck(verdict: .working)
        let references = flow.jpegs
        guard !references.isEmpty, let generated = await Self.download(urlString) else {
            colours[urlString] = ColourCheck(verdict: .unchecked)
            return
        }
        let result = await Task.detached(priority: .userInitiated) {
            try? ColourMatch.match(generated: generated, references: references)
        }.value
        guard let result else {
            colours[urlString] = ColourCheck(verdict: .unchecked)
            return
        }
        let close = result.after <= ColourMatch.noticeable && result.unmatched < 0.2
        colours[urlString] = ColourCheck(verdict: close ? .matched : .mayDiffer,
                                         image: result.changed ? UIImage(cgImage: result.image) : nil,
                                         jpeg: result.changed ? result.jpeg : nil)
    }

    /// The full-quality file kept beside the web copy ("abc.jpg" -> "abc.full.jpg"), else the web copy.
    private static func download(_ urlString: String) async -> Data? {
        guard let url = URL(string: urlString) else { return nil }
        let full = url.deletingPathExtension().appendingPathExtension("full").appendingPathExtension(url.pathExtension)
        for candidate in [full, url] {
            if let (data, response) = try? await URLSession.shared.data(from: candidate),
               (response as? HTTPURLResponse)?.statusCode == 200 { return data }
        }
        return nil
    }

    /// Saves the colour-matched version of each chosen photo, then opens the posting form.
    private func continueWithSelected() async {
        guard !isUploading else { return }
        isUploading = true
        actionError = nil
        defer { isUploading = false }
        var urls: [String] = []
        for original in selected {
            guard let check = colours[original], let jpeg = check.jpeg else { urls.append(original); continue }
            if let done = check.uploadedURL { urls.append(done); continue }
            do {
                let saved = try await api.upload(jpeg: jpeg)
                colours[original]?.uploadedURL = saved
                urls.append(saved)
            } catch {
                actionError = "Couldn't save the colour-matched photo: \(error.localizedDescription)"
                return
            }
        }
        flow.path.append(.publish(imageURLs: urls))
    }

    // MARK: Selection

    private func toggle(_ job: JobProgress) {
        guard job.status == .completed, let url = job.imageURL else { return }
        if let index = selected.firstIndex(of: url) {
            selected.remove(at: index)
        } else if selected.count < Self.maxPhotos {
            selected.append(url)
        }
    }

    // MARK: Polling

    /// Polls every unfinished job until all are terminal, the view goes away, or the
    /// time budget runs out. A job that keeps erroring is marked failed on its own so it
    /// can't stop the others; only repeated network failure of a whole round stops polling.
    private func poll() async {
        // A run id instead of a plain "isPolling" guard: if the view reappears before the
        // cancelled run has unwound, the new run must still start (and the old one stops).
        pollRun += 1
        let run = pollRun
        isPolling = true
        defer { if pollRun == run { isPolling = false } }
        pollError = nil

        var consecutiveNetworkRounds = 0
        while !Task.isCancelled && pollRun == run {
            let pending = jobs.filter { !$0.status.isTerminal }
            if pending.isEmpty { break }

            if Date().timeIntervalSince(startedAt) > Config.pollMaxDuration {
                for job in pending {
                    update(job.id) {
                        $0.status = .failed
                        $0.error = "This photo took too long. Please try again."
                    }
                }
                break
            }

            var networkFailures = 0
            for job in pending {
                if Task.isCancelled || pollRun != run { return }
                do {
                    let result = try await api.job(id: job.id)
                    jobFailures[job.id] = 0
                    update(job.id) {
                        if result.status == .completed && (result.imageURL ?? "").isEmpty {
                            $0.status = .failed
                            $0.error = "The studio finished but sent no image."
                        } else {
                            $0.status = result.status
                            $0.imageURL = result.imageURL
                            $0.error = result.status == .failed ? (result.error ?? "The AI couldn't make this photo.") : nil
                        }
                    }
                    if result.status == .completed, let url = result.imageURL, !url.isEmpty {
                        Task { await matchColour(url) }
                    }
                    // Auto-select the first finished photo as the cover.
                    if result.status == .completed, let url = result.imageURL, !url.isEmpty, selected.isEmpty {
                        selected = [url]
                    }
                } catch let error as APIError {
                    if Task.isCancelled || pollRun != run { return }   // left the screen: not a failure
                    switch error {
                    case .notOwner, .sessionExpired:
                        pollError = error.localizedDescription
                        return
                    case .server(_, let code, _) where code == "not_configured":
                        pollError = error.localizedDescription
                        return
                    case .server(let status, _, let message) where (400..<500).contains(status) && status != 429:
                        // Unknown / invalid id: this job will never succeed.
                        update(job.id) {
                            $0.status = .failed
                            $0.error = message ?? "This photo can't be found any more."
                        }
                    case .server, .invalidResponse:
                        // e.g. 502 "generated but could not be saved": retry a few times.
                        let count = (jobFailures[job.id] ?? 0) + 1
                        jobFailures[job.id] = count
                        if count >= Self.maxJobFailures {
                            update(job.id) {
                                $0.status = .failed
                                $0.error = error.localizedDescription
                            }
                        }
                    case .network:
                        networkFailures += 1
                        pollError = error.localizedDescription
                    }
                } catch {
                    if Task.isCancelled || pollRun != run { return }
                    networkFailures += 1
                }
            }

            if networkFailures > 0 && networkFailures == pending.count {
                consecutiveNetworkRounds += 1
                if consecutiveNetworkRounds >= 5 {
                    pollError = "Couldn't check on your photos. Please check your connection and tap \"Check again\"."
                    return
                }
            } else {
                consecutiveNetworkRounds = 0
                if networkFailures == 0 { pollError = nil }
            }

            if jobs.allSatisfy({ $0.status.isTerminal }) { break }
            // Server polls ElevenLabs on each call; stay above its 2 s minimum.
            try? await Task.sleep(nanoseconds: UInt64(Config.pollInterval * 1_000_000_000))
        }
    }

    private func update(_ id: String, _ change: (inout JobProgress) -> Void) {
        guard let index = jobs.firstIndex(where: { $0.id == id }) else { return }
        change(&jobs[index])
    }
}

// MARK: - Tile

private struct JobTile: View {
    let job: JobProgress
    let colour: ColourCheck?
    let selectionIndex: Int?
    let onTap: () -> Void

    var body: some View {
        Button(action: onTap) {
            ZStack(alignment: .topTrailing) {
                content
                    .frame(maxWidth: .infinity)
                    .aspectRatio(3.0 / 4.0, contentMode: .fit)
                    .overlay(alignment: .bottom) { colourLabel }
                    .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                    .overlay(
                        RoundedRectangle(cornerRadius: 16, style: .continuous)
                            .stroke(selectionIndex != nil ? Color.numeraGold : Color.clear, lineWidth: 3)
                    )

                if let selectionIndex {
                    Text(selectionIndex == 0 ? "Cover" : "\(selectionIndex + 1)")
                        .font(.caption.weight(.bold))
                        .foregroundStyle(Color.numeraIvory)
                        .padding(.horizontal, 10)
                        .padding(.vertical, 5)
                        .background(Capsule().fill(Color.numeraEmerald))
                        .overlay(Capsule().stroke(Color.numeraGold, lineWidth: 1))
                        .padding(8)
                }
            }
        }
        .buttonStyle(.plain)
        .disabled(job.status != .completed)
    }

    @ViewBuilder
    private var colourLabel: some View {
        if let colour, job.status == .completed {
            let (icon, text): (String, String) = switch colour.verdict {
            case .working: ("paintpalette", "Matching colour...")
            case .matched: ("checkmark.circle.fill", "Colour matched")
            case .mayDiffer: ("exclamationmark.circle.fill", "Colour may differ")
            case .unchecked: ("questionmark.circle.fill", "Colour not checked")
            }
            Label(text, systemImage: icon)
                .font(.caption2.weight(.semibold))
                .foregroundStyle(Color.numeraIvory)
                .padding(.horizontal, 10)
                .padding(.vertical, 5)
                .background(Capsule().fill(colour.verdict == .mayDiffer || colour.verdict == .unchecked
                                           ? Color.orange : Color.numeraEmerald.opacity(0.9)))
                .padding(8)
        }
    }

    @ViewBuilder
    private var content: some View {
        switch job.status {
        case .completed:
            if let matched = colour?.image {
                Image(uiImage: matched).resizable().scaledToFill()
            } else if let urlString = job.imageURL, let url = URL(string: urlString) {
                AsyncImage(url: url, transaction: Transaction(animation: .easeInOut)) { phase in
                    switch phase {
                    case .success(let image):
                        image.resizable().scaledToFill()
                    case .failure:
                        placeholder(icon: "photo", text: "Couldn't load preview")
                    default:
                        placeholder(progress: true, text: "Loading...")
                    }
                }
            } else {
                placeholder(icon: "questionmark", text: "No image")
            }
        case .failed:
            placeholder(icon: "exclamationmark.triangle", text: job.error ?? "Failed")
        case .pending, .generating:
            placeholder(progress: true, text: job.status == .pending ? "Waiting in line..." : "Dressing the model...")
        }
    }

    private func placeholder(icon: String? = nil, progress: Bool = false, text: String) -> some View {
        ZStack {
            LinearGradient(colors: [Color.numeraEmerald.opacity(0.08), Color.numeraGold.opacity(0.15)],
                           startPoint: .topLeading, endPoint: .bottomTrailing)
            VStack(spacing: 10) {
                if progress {
                    ProgressView().tint(.numeraGold)
                } else if let icon {
                    Image(systemName: icon)
                        .font(.title2)
                        .foregroundStyle(Color.numeraGold)
                }
                Text(text)
                    .font(.caption)
                    .multilineTextAlignment(.center)
                    .foregroundStyle(Color.numeraEmerald.opacity(0.75))
                    .padding(.horizontal, 10)
            }
        }
    }
}
