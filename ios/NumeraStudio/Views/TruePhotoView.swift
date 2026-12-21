import SwiftUI
import UIKit

/// True photos: each of the owner's photos with the background replaced by a clean studio
/// backdrop, made on the phone. The garment's own pixels are kept exactly (see `TruePhoto`).
struct TruePhotoView: View {
    @EnvironmentObject private var api: APIClient
    @EnvironmentObject private var flow: StudioFlow

    private enum Item {
        case working
        case ready(jpeg: Data, preview: UIImage)
        case kept(reason: String)   // no cut-out possible: the photo is used as taken
    }

    @State private var backdrop: TruePhoto.Backdrop = .ivory
    @State private var items: [Item] = []
    /// Per photo: true = use the True photo, false = use the photo as taken.
    @State private var useTrue: [Bool] = []
    @State private var isUploading = false
    @State private var error: String?

    private var isWorking: Bool { items.contains { if case .working = $0 { return true } else { return false } } }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                header

                NumeraCard(title: "Background") {
                    ChoiceChips(options: TruePhoto.Backdrop.allCases, selection: $backdrop) { $0.label }
                }

                ForEach(Array(flow.photos.enumerated()), id: \.offset) { index, photo in
                    photoCard(index: index, original: photo.preview)
                }

                if let error { NoticeBanner(message: error) }

                Button {
                    Task { await continueToPublish() }
                } label: {
                    HStack(spacing: 8) {
                        if isUploading { ProgressView().tint(.numeraIvory) }
                        Text(isUploading ? "Uploading..." : flow.photos.count == 1 ? "Continue with this photo" : "Continue with \(flow.photos.count) photos")
                    }
                }
                .buttonStyle(NumeraPrimaryButtonStyle())
                .disabled(isWorking || isUploading || items.isEmpty)
            }
            .padding(.horizontal, 18)
            .padding(.bottom, 32)
        }
        .numeraBackground()
        .navigationTitle("True photos")
        .navigationBarTitleDisplayMode(.inline)
        .task(id: backdrop) { await render() }
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("Your piece, exactly")
                .font(.numeraTitle(26))
                .foregroundStyle(Color.numeraEmerald)
            Text("Only the background is changed. Every colour, motif and border is your own photo, untouched. No AI redraws it.")
                .font(.subheadline)
                .foregroundStyle(Color.numeraEmerald.opacity(0.7))
        }
        .padding(.top, 8)
    }

    @ViewBuilder
    private func photoCard(index: Int, original: UIImage) -> some View {
        NumeraCard(title: "Photo \(index + 1)") {
            let item = items.indices.contains(index) ? items[index] : .working
            let showTrue = useTrue.indices.contains(index) ? useTrue[index] : true
            ZStack {
                RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Color.numeraEmeraldSoft)
                switch item {
                case .working:
                    ProgressView("Lifting the piece...").tint(.numeraGold)
                case .ready(_, let preview):
                    Image(uiImage: showTrue ? preview : original)
                        .resizable().scaledToFit()
                        .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                case .kept:
                    Image(uiImage: original)
                        .resizable().scaledToFit()
                        .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                }
            }
            .frame(maxWidth: .infinity)
            .frame(minHeight: 240, maxHeight: 440)

            switch item {
            case .ready:
                ChoiceChips(options: [true, false], selection: Binding(
                    get: { showTrue },
                    set: { if useTrue.indices.contains(index) { useTrue[index] = $0 } }
                )) { $0 ? "True photo" : "As taken" }
            case .kept(let reason):
                Text(reason)
                    .font(.footnote)
                    .foregroundStyle(Color.numeraEmerald.opacity(0.7))
            case .working:
                EmptyView()
            }
        }
    }

    // MARK: Work

    private func render() async {
        let photos = flow.photos
        if items.count != photos.count {
            items = Array(repeating: .working, count: photos.count)
            useTrue = Array(repeating: true, count: photos.count)
        } else {
            items = items.map { if case .kept = $0 { return $0 } else { return .working } }
        }
        let chosen = backdrop
        for (index, photo) in photos.enumerated() {
            if case .kept = items[index] { continue }
            let jpeg = photo.jpeg
            let result: Item = await Task.detached(priority: .userInitiated) {
                do {
                    let out = try TruePhoto.make(from: jpeg, backdrop: chosen)
                    return .ready(jpeg: out.jpeg, preview: UIImage(cgImage: out.image))
                } catch let failure as TruePhoto.Failure {
                    return .kept(reason: failure.message)
                } catch {
                    return .kept(reason: TruePhoto.Failure.noSubject.message)
                }
            }.value
            guard !Task.isCancelled, chosen == backdrop, items.indices.contains(index) else { return }
            items[index] = result
            if case .kept = result { useTrue[index] = false }
        }
    }

    private func continueToPublish() async {
        guard !isUploading else { return }
        isUploading = true
        error = nil
        defer { isUploading = false }
        do {
            var urls: [String] = []
            for (index, photo) in flow.photos.enumerated() {
                var data = photo.jpeg
                if useTrue.indices.contains(index), useTrue[index], case .ready(let jpeg, _) = items[index] {
                    data = jpeg
                }
                urls.append(try await api.upload(jpeg: data))
            }
            flow.path.append(.publish(imageURLs: urls))
        } catch let apiError as APIError {
            error = apiError.localizedDescription
        } catch {
            self.error = error.localizedDescription
        }
    }
}
