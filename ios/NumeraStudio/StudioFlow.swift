import SwiftUI
import UIKit

enum StudioRoute: Hashable {
    /// Polling AI generation jobs.
    case results(jobIDs: [String])
    /// Product form for these (already permanent) image URLs.
    case publish(imageURLs: [String])
    /// Product created.
    case published(productID: String)
}

/// Shared state for one "photograph -> generate -> publish" pass.
@MainActor
final class StudioFlow: ObservableObject {
    @Published var path: [StudioRoute] = []

    // Capture
    @Published var preview: UIImage?
    @Published var jpeg: Data?
    @Published var category: GarmentCategory = .lehenga
    @Published var scene: StudioScene = .studio
    @Published var variants: Int = 2

    // Server capability
    @Published var aiConfigured: Bool?
    @Published var isCheckingStatus = false

    // Work in progress
    @Published var isGenerating = false
    @Published var isUploadingOriginal = false
    @Published var captureError: APIError?

    /// URL of the original photo once uploaded (so we never upload it twice).
    private var originalURL: String?

    /// True while a new photo is being resized / encoded in the background.
    @Published private(set) var isPreparingPhoto = false
    /// Bumped on every photo change so a slow, older preparation can't overwrite a newer one.
    private var photoToken = 0

    /// Camera result. Resizing a 12-48 MP photo is done off the main thread.
    func setPhoto(_ image: UIImage) async {
        await applyPrepared { ImageProcessing.preparedJPEG(from: image) }
    }

    /// Photo-library result (raw file data, decoded with ImageIO downsampling).
    func setPhoto(data: Data) async {
        await applyPrepared { ImageProcessing.preparedJPEG(from: data) }
    }

    private func applyPrepared(_ work: @escaping @Sendable () -> PreparedPhoto?) async {
        photoToken += 1
        let token = photoToken
        isPreparingPhoto = true
        let prepared = await Task.detached(priority: .userInitiated) { work() }.value
        guard token == photoToken else { return }   // superseded by a newer photo
        isPreparingPhoto = false
        guard let prepared else {
            captureError = .network("Couldn't read that photo. Please try another one.")
            return
        }
        preview = prepared.preview
        jpeg = prepared.jpeg
        originalURL = nil
        captureError = nil
    }

    func clearPhoto() {
        photoToken += 1
        isPreparingPhoto = false
        preview = nil
        jpeg = nil
        originalURL = nil
        captureError = nil
    }

    /// Start a fresh piece.
    func reset() {
        clearPhoto()
        path = []
    }

    func loadStatus(api: APIClient) async {
        guard !isCheckingStatus else { return }
        isCheckingStatus = true
        defer { isCheckingStatus = false }
        do {
            aiConfigured = try await api.studioStatus().configured
        } catch let error as APIError {
            if case .notOwner = error { captureError = error }
            // Otherwise leave as unknown; generate will report precise errors.
        } catch {}
    }

    func generate(api: APIClient) async {
        guard let jpeg, !isGenerating else { return }
        isGenerating = true
        captureError = nil
        defer { isGenerating = false }
        do {
            let ids = try await api.generate(jpeg: jpeg, category: category, scene: scene, variants: variants)
            guard !ids.isEmpty else {
                captureError = .invalidResponse
                return
            }
            aiConfigured = true
            path.append(.results(jobIDs: ids))
        } catch let error as APIError {
            if error.offersOriginalFallback { aiConfigured = false }
            captureError = error
        } catch {
            captureError = .network(error.localizedDescription)
        }
    }

    /// Uploads the original photo and goes straight to the publish form.
    /// Returns an error to show on the calling screen, if any.
    @discardableResult
    func publishOriginal(api: APIClient) async -> APIError? {
        guard let jpeg, !isUploadingOriginal else { return nil }
        if let originalURL {
            path.append(.publish(imageURLs: [originalURL]))
            return nil
        }
        isUploadingOriginal = true
        defer { isUploadingOriginal = false }
        do {
            let url = try await api.upload(jpeg: jpeg)
            originalURL = url
            path.append(.publish(imageURLs: [url]))
            return nil
        } catch let error as APIError {
            return error
        } catch {
            return .network(error.localizedDescription)
        }
    }
}
