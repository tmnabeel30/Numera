import SwiftUI
import PhotosUI

struct CaptureView: View {
    @EnvironmentObject private var auth: AuthStore
    @EnvironmentObject private var api: APIClient
    @EnvironmentObject private var flow: StudioFlow

    @State private var pickerItem: PhotosPickerItem?
    @State private var showCamera = false
    @State private var isLoadingPhoto = false
    @State private var confirmSignOut = false

    var body: some View {
        ScrollView {
            VStack(spacing: 18) {
                intro
                photoCard
                if flow.preview != nil {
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
        .onChange(of: pickerItem) { _, item in
            guard let item else { return }
            Task { await loadPicked(item) }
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
            Text("Photograph one of your own pieces, flat or on a hanger, in good light.")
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
                if let preview = flow.preview {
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
                        Text("A rough phone photo is fine. The AI will dress a new model in your piece.")
                            .font(.footnote)
                            .multilineTextAlignment(.center)
                            .foregroundStyle(Color.numeraEmerald.opacity(0.6))
                            .padding(.horizontal, 24)
                    }
                }
            }
            .frame(maxWidth: .infinity)
            .frame(minHeight: 260, maxHeight: 420)

            let hasPhoto = flow.preview != nil
            HStack(spacing: 10) {
                if CameraPicker.isAvailable {
                    Button {
                        showCamera = true
                    } label: {
                        Label(flow.preview == nil ? "Take photo" : "Retake", systemImage: "camera")
                    }
                    .buttonStyle(NumeraSecondaryButtonStyle())
                }
                PhotosPicker(selection: $pickerItem, matching: .images, photoLibrary: .shared()) {
                    Label(hasPhoto ? "Choose another" : "Choose photo", systemImage: "photo.on.rectangle")
                }
                .buttonStyle(NumeraSecondaryButtonStyle())
            }
        }
    }

    private var optionsCard: some View {
        NumeraCard(title: "Photo details") {
            VStack(alignment: .leading, spacing: 6) {
                Text("Category").font(.subheadline.weight(.medium)).foregroundStyle(Color.numeraEmerald)
                Picker("Category", selection: $flow.category) {
                    ForEach(GarmentCategory.allCases) { Text($0.label).tag($0) }
                }
                .pickerStyle(.segmented)
            }
            VStack(alignment: .leading, spacing: 6) {
                Text("Scene").font(.subheadline.weight(.medium)).foregroundStyle(Color.numeraEmerald)
                Picker("Scene", selection: $flow.scene) {
                    ForEach(StudioScene.allCases) { Text($0.label).tag($0) }
                }
                .pickerStyle(.segmented)
            }
            VStack(alignment: .leading, spacing: 6) {
                Text("How many photos").font(.subheadline.weight(.medium)).foregroundStyle(Color.numeraEmerald)
                Picker("Variants", selection: $flow.variants) {
                    ForEach(1...3, id: \.self) { Text("\($0)").tag($0) }
                }
                .pickerStyle(.segmented)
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
                        Text(flow.isGenerating ? "Sending to the studio..." : "Make professional photos")
                    }
                }
                .buttonStyle(NumeraPrimaryButtonStyle())
                .disabled(flow.isGenerating || flow.isUploadingOriginal || flow.isPreparingPhoto || flow.jpeg == nil)
            }

            let offerOriginal = flow.aiConfigured == false || (flow.captureError?.offersOriginalFallback ?? false)
            if offerOriginal {
                originalButton.buttonStyle(NumeraPrimaryButtonStyle())
            } else {
                originalButton.buttonStyle(NumeraSecondaryButtonStyle())
            }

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
                Text(flow.isUploadingOriginal ? "Uploading photo..." : "Publish original photo instead")
            }
        }
        .disabled(flow.isGenerating || flow.isUploadingOriginal || flow.isPreparingPhoto || flow.jpeg == nil)
    }

    // MARK: Actions

    private func loadPicked(_ item: PhotosPickerItem) async {
        isLoadingPhoto = true
        defer {
            isLoadingPhoto = false
            pickerItem = nil
        }
        do {
            if let data = try await item.loadTransferable(type: Data.self) {
                await flow.setPhoto(data: data)
            } else {
                flow.captureError = .network("Couldn't open that photo. Please choose another one.")
            }
        } catch {
            flow.captureError = .network("Couldn't open that photo. Please choose another one.")
        }
    }
}
