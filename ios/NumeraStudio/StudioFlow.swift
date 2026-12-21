import SwiftUI
import UIKit

enum StudioRoute: Hashable {
    /// True photos: the owner's photos on a studio backdrop, made on the phone.
    case truePhotos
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

    // Capture: up to `maxPhotos` photos of the SAME piece (front, back, close-ups).
    static let maxPhotos = 4
    @Published private(set) var photos: [PreparedPhoto] = []
    /// Which photo is shown large on the capture screen.
    @Published var selectedPhoto = 0
    var preview: UIImage? { photos.indices.contains(selectedPhoto) ? photos[selectedPhoto].preview : photos.first?.preview }
    /// First photo (kept for screens that need just one).
    var jpeg: Data? { photos.first?.jpeg }
    var jpegs: [Data] { photos.map(\.jpeg) }
    var canAddPhoto: Bool { photos.count < Self.maxPhotos }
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

    /// URLs of the original photos once uploaded (so we never upload them twice).
    private var originalURLs: [String]?

    /// True while a new photo is being resized / encoded in the background.
    @Published private(set) var isPreparingPhoto = false
    /// Bumped on every photo change so a slow, older preparation can't overwrite a newer one.
    private var photoToken = 0

    /// Camera result (added to the piece's photos). Resizing a 12-48 MP photo is done off the main thread.
    func setPhoto(_ image: UIImage) async {
        await applyPrepared { ImageProcessing.preparedJPEG(from: image) }
    }

    /// Photo-library result (raw file data, decoded with ImageIO downsampling).
    func setPhoto(data: Data) async {
        await applyPrepared { ImageProcessing.preparedJPEG(from: data) }
    }

    private func applyPrepared(_ work: @escaping @Sendable () -> PreparedPhoto?) async {
        guard canAddPhoto else {
            captureError = .network("You can add up to \(Self.maxPhotos) photos of one piece.")
            return
        }
        photoToken += 1
        let token = photoToken
        isPreparingPhoto = true
        let prepared = await Task.detached(priority: .userInitiated) { work() }.value
        if token == photoToken { isPreparingPhoto = false }
        guard let prepared else {
            captureError = .network("Couldn't read that photo. Please try another one.")
            return
        }
        guard canAddPhoto else { return }
        photos.append(prepared)
        selectedPhoto = photos.count - 1
        originalURLs = nil
        captureError = nil
    }

    func removePhoto(at index: Int) {
        guard photos.indices.contains(index) else { return }
        photos.remove(at: index)
        selectedPhoto = min(selectedPhoto, max(photos.count - 1, 0))
        originalURLs = nil
        captureError = nil
    }

    func clearPhoto() {
        photoToken += 1
        isPreparingPhoto = false
        photos = []
        selectedPhoto = 0
        originalURLs = nil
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
        guard !photos.isEmpty, !isGenerating else { return }
        isGenerating = true
        captureError = nil
        defer { isGenerating = false }
        do {
            let ids = try await api.generate(jpegs: jpegs, category: category, scene: scene, variants: variants)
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

    /// Uploads the original photos and goes straight to the publish form.
    /// Returns an error to show on the calling screen, if any.
    @discardableResult
    func publishOriginal(api: APIClient) async -> APIError? {
        guard !photos.isEmpty, !isUploadingOriginal else { return nil }
        if let originalURLs {
            path.append(.publish(imageURLs: originalURLs))
            return nil
        }
        isUploadingOriginal = true
        defer { isUploadingOriginal = false }
        do {
            var urls: [String] = []
            for data in jpegs { urls.append(try await api.upload(jpeg: data)) }
            originalURLs = urls
            path.append(.publish(imageURLs: urls))
            return nil
        } catch let error as APIError {
            return error
        } catch {
            return .network(error.localizedDescription)
        }
    }
}
