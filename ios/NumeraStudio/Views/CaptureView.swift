import SwiftUI
import PhotosUI

struct CaptureView: View {
    @EnvironmentObject private var auth: AuthStore
    @EnvironmentObject private var api: APIClient
    @EnvironmentObject private var flow: StudioFlow

    @State private var pickerItems: [PhotosPickerItem] = []
    @State private var showCamera = false
    @State private var isLoadingPhoto = false
    @State private var confirmSignOut = false

    var body: some View {
        ScrollView {
            VStack(spacing: 18) {
                intro
                photoCard
                if !flow.photos.isEmpty {
                    optionsCard
                    actionArea
                }
            }
            .padding(.horizontal, 18)
            .padding(.bottom, 32)
        }
        .numeraBackground()
        .navigationTitle("Studio")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Menu {
                    if let email = auth.session?.email {
                        Text(email)
                    }
                    Button("Open website") {
                        UIApplication.shared.open(Config.siteURL)
                    }
                    Button("Sign out", role: .destructive) { confirmSignOut = true }
                } label: {
                    Image(systemName: "person.crop.circle")
                        .foregroundStyle(Color.numeraEmerald)
                }
            }
        }
        .confirmationDialog("Sign out of Numera Studio?", isPresented: $confirmSignOut, titleVisibility: .visible) {
            Button("Sign out", role: .destructive) { auth.signOut() }
        }
        .fullScreenCover(isPresented: $showCamera) {
            CameraPicker(
                onImage: { image in
                    showCamera = false
                    Task { await flow.setPhoto(image) }
                },
                onCancel: { showCamera = false }
            )
            .ignoresSafeArea()
        }
        .onChange(of: pickerItems) { _, items in
            guard !items.isEmpty else { return }
            Task { await loadPicked(items) }
        }
        .task {
            if flow.aiConfigured == nil { await flow.loadStatus(api: api) }
        }
        .refreshable { await flow.loadStatus(api: api) }
    }

    // MARK: Sections

    private var intro: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("Photograph a piece")
                .font(.numeraTitle(28))
                .foregroundStyle(Color.numeraEmerald)
            Text("Add up to \(StudioFlow.maxPhotos) photos of the same piece: front, back and close-ups of the work. For True photos, a plain wall behind the piece works best.")
                .font(.subheadline)
                .foregroundStyle(Color.numeraEmerald.opacity(0.7))
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.top, 8)
    }

    private var photoCard: some View {
        NumeraCard {
            ZStack {
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .fill(Color.numeraEmeraldSoft)
                if let preview = flow.preview, !(flow.photos.isEmpty) {
                    Image(uiImage: preview)
                        .resizable()
                        .scaledToFit()
                        .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                } else if isLoadingPhoto || flow.isPreparingPhoto {
                    ProgressView("Loading photo...")
                        .tint(.numeraGold)
                } else {
                    VStack(spacing: 10) {
                        Image(systemName: "hanger")
                            .font(.system(size: 44, weight: .light))
                            .foregroundStyle(Color.numeraGold)
                        Text("No photo yet")
                            .font(.numeraHeading(18))
                            .foregroundStyle(Color.numeraEmerald)
                        Text("Photograph the piece on a mannequin, a hanger or worn, against a plain wall.")
                            .font(.footnote)
                            .multilineTextAlignment(.center)
                            .foregroundStyle(Color.numeraEmerald.opacity(0.6))
                            .padding(.horizontal, 24)
                    }
                }
            }
            .frame(maxWidth: .infinity)
            .frame(minHeight: 260, maxHeight: 420)

            if !flow.photos.isEmpty { thumbnailStrip }

            let hasPhoto = !flow.photos.isEmpty
            let remaining = StudioFlow.maxPhotos - flow.photos.count
            if remaining > 0 {
                HStack(spacing: 10) {
                    if CameraPicker.isAvailable {
                        Button {
                            showCamera = true
                        } label: {
                            Label(hasPhoto ? "Add photo" : "Take photo", systemImage: "camera")
                        }
                        .buttonStyle(NumeraSecondaryButtonStyle())
                    }
                    PhotosPicker(selection: $pickerItems, maxSelectionCount: remaining, selectionBehavior: .ordered, matching: .images, photoLibrary: .shared()) {
                        Label(hasPhoto ? "Add from library" : "Choose photos", systemImage: "photo.on.rectangle")
                    }
                    .buttonStyle(NumeraSecondaryButtonStyle())
                }
            } else {
                Text("\(StudioFlow.maxPhotos) photos added - that's the most the AI can use.")
                    .font(.footnote)
                    .foregroundStyle(Color.numeraEmerald.opacity(0.6))
            }
        }
    }

    /// Small previews of every photo of this piece; tap to view, x to remove.
    private var thumbnailStrip: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 10) {
                ForEach(Array(flow.photos.enumerated()), id: \.offset) { index, photo in
                    ZStack(alignment: .topTrailing) {
                        Image(uiImage: photo.preview)
                            .resizable()
                            .scaledToFill()
                            .frame(width: 64, height: 80)
                            .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                            .overlay(
                                RoundedRectangle(cornerRadius: 10, style: .continuous)
                                    .stroke(index == flow.selectedPhoto ? Color.numeraGold : Color.clear, lineWidth: 2.5)
                            )
                            .onTapGesture { flow.selectedPhoto = index }
                        Button {
                            flow.removePhoto(at: index)
                        } label: {
                            Image(systemName: "xmark.circle.fill")
                                .font(.system(size: 20))
                                .symbolRenderingMode(.palette)
                                .foregroundStyle(Color.white, Color.black.opacity(0.6))
                        }
                        .offset(x: 6, y: -6)
                        .accessibilityLabel("Remove photo \(index + 1)")
                    }
                }
                if flow.isPreparingPhoto || isLoadingPhoto {
                    ProgressView().tint(.numeraGold).frame(width: 64, height: 80)
                }
            }
            .padding(.top, 6)
            .padding(.trailing, 6)
        }
    }

    private var optionsCard: some View {
        NumeraCard(title: "Photo details") {
            VStack(alignment: .leading, spacing: 6) {
                Text("Category").font(.subheadline.weight(.medium)).foregroundStyle(Color.numeraEmerald)
                ChoiceChips(options: GarmentCategory.allCases, selection: $flow.category) { $0.label }
            }
            VStack(alignment: .leading, spacing: 6) {
                Text("Scene (AI photos)").font(.subheadline.weight(.medium)).foregroundStyle(Color.numeraEmerald)
                ChoiceChips(options: StudioScene.allCases, selection: $flow.scene) { $0.label }
            }
            VStack(alignment: .leading, spacing: 6) {
                Text("How many AI photos").font(.subheadline.weight(.medium)).foregroundStyle(Color.numeraEmerald)
                ChoiceChips(options: Array(1...3), selection: $flow.variants) { "\($0)" }
            }
        }
    }

    @ViewBuilder
    private var actionArea: some View {
        VStack(spacing: 12) {
            if let error = flow.captureError {
                NoticeBanner(message: error.localizedDescription)
            } else if flow.aiConfigured == false {
                NoticeBanner(kind: .info, message: "AI photos aren't available right now. You can still publish your original photo.")
            }

            // True photos first: the garment's own pixels, never redrawn.
            Button {
                flow.captureError = nil
                flow.path.append(.truePhotos)
            } label: {
                HStack(spacing: 8) {
                    Image(systemName: "checkmark.seal")
                    Text(flow.photos.count > 1 ? "Make True photos from \(flow.photos.count) photos" : "Make a True photo")
                }
            }
            .buttonStyle(NumeraPrimaryButtonStyle())
            .disabled(flow.isGenerating || flow.isUploadingOriginal || flow.isPreparingPhoto || flow.jpeg == nil)
            Text("Exact colours and design: only the background is changed.")
                .font(.footnote)
                .foregroundStyle(Color.numeraEmerald.opacity(0.6))

            if flow.aiConfigured != false {
                Button {
                    Task { await flow.generate(api: api) }
                } label: {
                    HStack(spacing: 8) {
                        if flow.isGenerating {
                            ProgressView().tint(.numeraIvory)
                        } else {
                            Image(systemName: "sparkles")
                        }
                        Text(flow.isGenerating ? "Sending to the studio..." : "AI model photos (may differ)")
                    }
                }
                .buttonStyle(NumeraSecondaryButtonStyle())
                .disabled(flow.isGenerating || flow.isUploadingOriginal || flow.isPreparingPhoto || flow.jpeg == nil)
            }

            originalButton.buttonStyle(NumeraSecondaryButtonStyle())

            if case .notOwner? = flow.captureError {
                Button("Sign out") { auth.signOut() }
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(Color.numeraEmerald)
            }
        }
    }

    private var originalButton: some View {
        Button {
            Task {
                if let error = await flow.publishOriginal(api: api) { flow.captureError = error }
            }
        } label: {
            HStack(spacing: 8) {
                if flow.isUploadingOriginal { ProgressView() }
                Text(flow.isUploadingOriginal ? "Uploading..." : flow.photos.count > 1 ? "Publish original photos instead" : "Publish original photo instead")
            }
        }
        .disabled(flow.isGenerating || flow.isUploadingOriginal || flow.isPreparingPhoto || flow.jpeg == nil)
    }

    // MARK: Actions

    private func loadPicked(_ items: [PhotosPickerItem]) async {
        isLoadingPhoto = true
        defer {
            isLoadingPhoto = false
            pickerItems = []
        }
        for item in items {
            guard flow.canAddPhoto else { break }
            do {
                if let data = try await item.loadTransferable(type: Data.self) {
                    await flow.setPhoto(data: data)
                } else {
                    flow.captureError = .network("Couldn't open one of the photos. Please choose another one.")
                }
            } catch {
                flow.captureError = .network("Couldn't open one of the photos. Please choose another one.")
            }
        }
    }
}
