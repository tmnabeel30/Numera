import SwiftUI
import PhotosUI

/// Edit one posting: photos, name, prices, category, stock per size, description; or delete it.
struct ProductEditView: View {
    let productID: String

    @EnvironmentObject private var api: APIClient
    @EnvironmentObject private var catalog: CatalogStore
    @Environment(\.dismiss) private var dismiss

    // Draft
    @State private var original: ProductUpdate?
    @State private var name = ""
    @State private var priceText = ""
    @State private var originalPriceText = ""
    @State private var category = ""
    @State private var description = ""
    @State private var photos: [String] = []
    @State private var sizes: [String] = []
    @State private var soldOutSizes: Set<String> = []
    @State private var soldOut = false
    @State private var featured = false
    @State private var listed = true
    @State private var counting = false
    @State private var counts: [String: Int] = [:]
    @State private var originalStock: [String: Int] = [:]
    @State private var newSize = ""

    // Work in progress
    @State private var pickerItems: [PhotosPickerItem] = []
    @State private var uploadsInFlight = 0
    @State private var showCamera = false
    @State private var isSaving = false
    @State private var isDeleting = false
    @State private var errorMessage: String?
    @State private var savedNotice = false
    @State private var saveCount = 0
    @State private var confirmDelete = false
    @State private var confirmDiscard = false
    @FocusState private var focused: Field?

    private enum Field { case name, price, originalPrice, newSize, description }
    private static let maxPhotos = 6
    private static let maxSizes = 12

    private var product: Product? { catalog.product(id: productID) }
    private func trimmed(_ s: String) -> String { s.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var price: Int? { PublishView.parseRupees(priceText) }
    private var originalPrice: Int? { PublishView.parseRupees(originalPriceText) }

    /// Stock counts as they would be saved: only the piece's current sizes (or one count without sizes).
    private var stockDraft: [String: Int] {
        guard counting else { return [:] }
        let keys = sizes.isEmpty ? [Product.unsizedKey] : sizes
        return Dictionary(uniqueKeysWithValues: keys.map { ($0, counts[$0] ?? 0) })
    }

    /// The draft as it would be saved (nil while a number field can't be read).
    private var draft: ProductUpdate? {
        guard let price else { return nil }
        let op: Int?
        if trimmed(originalPriceText).isEmpty { op = nil } else { guard let o = originalPrice else { return nil }; op = o }
        return ProductUpdate(
            name: trimmed(name), price: price, originalPrice: op, category: category,
            description: trimmed(description), imageURLs: photos, sizes: sizes,
            soldOutSizes: sizes.filter { soldOutSizes.contains($0) },
            featured: featured,
            // While counting, the counts decide what's sold out (the server sets it).
            soldOut: counting ? false : soldOut,
            listed: listed,
            stock: stockDraft == originalStock ? nil : stockDraft
        )
    }

    private var isDirty: Bool {
        guard let original else { return false }
        guard let draft else { return true }
        return !Self.same(draft, original) || draft.stock != nil
    }

    private var validationMessage: String? {
        if trimmed(name).isEmpty { return "The piece needs a name." }
        guard let price, price >= 1 else { return "Enter the price in rupees." }
        if !trimmed(originalPriceText).isEmpty {
            guard let originalPrice, originalPrice >= 1 else { return "The original price must be a number in rupees." }
            if originalPrice <= price { return "The original price should be higher than the price, or empty." }
        }
        if sizes.count > Self.maxSizes { return "At most \(Self.maxSizes) sizes." }
        if uploadsInFlight > 0 { return "Waiting for photos to upload..." }
        return nil
    }

    var body: some View {
        Group {
            if original != nil {
                form
            } else if product == nil {
                ContentUnavailableView("This posting is gone", systemImage: "trash",
                                       description: Text("It may have been deleted on the website."))
            } else {
                ProgressView().tint(.numeraGold)
            }
        }
        .numeraBackground()
        .navigationTitle("Edit posting")
        .navigationBarTitleDisplayMode(.inline)
        .navigationBarBackButtonHidden(isDirty)
        .toolbar {
            if isDirty {
                ToolbarItem(placement: .topBarLeading) {
                    Button("Cancel") { confirmDiscard = true }
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Save") { Task { await save() } }
                        .fontWeight(.semibold)
                        .disabled(isSaving || validationMessage != nil)
                }
            }
            ToolbarItemGroup(placement: .keyboard) {
                Spacer()
                Button("Done") { focused = nil }
            }
        }
        .confirmationDialog("Discard your changes?", isPresented: $confirmDiscard, titleVisibility: .visible) {
            Button("Discard changes", role: .destructive) { dismiss() }
            Button("Keep editing", role: .cancel) {}
        }
        .confirmationDialog("Delete \"\(trimmed(name))\"?", isPresented: $confirmDelete, titleVisibility: .visible) {
            Button("Delete permanently", role: .destructive) { Task { await delete() } }
        } message: {
            Text("It disappears from the website and its photos are removed. This can't be undone. To hide it for now, mark it sold out instead.")
        }
        .fullScreenCover(isPresented: $showCamera) {
            CameraPicker(
                onImage: { image in
                    showCamera = false
                    Task { await addPhoto { ImageProcessing.preparedJPEG(from: image) } }
                },
                onCancel: { showCamera = false }
            )
            .ignoresSafeArea()
        }
        .onChange(of: pickerItems) { _, items in
            guard !items.isEmpty else { return }
            pickerItems = []
            Task {
                for item in items {
                    guard let data = try? await item.loadTransferable(type: Data.self) else {
                        errorMessage = "Couldn't read one of the photos."
                        continue
                    }
                    await addPhoto { ImageProcessing.preparedJPEG(from: data) }
                }
            }
        }
        .onAppear(perform: loadDraft)
        .sensoryFeedback(.success, trigger: saveCount)
    }

    // MARK: Form

    private var form: some View {
        ScrollView {
            VStack(spacing: 16) {
                photosCard
                detailsCard
                stockCard
                descriptionCard

                if let errorMessage { NoticeBanner(message: errorMessage) }
                if savedNotice && !isDirty { NoticeBanner(kind: .info, message: "Saved. The website shows the change now.") }

                Button {
                    Task { await save() }
                } label: {
                    HStack(spacing: 8) {
                        if isSaving { ProgressView().tint(.numeraIvory) } else { Image(systemName: "checkmark") }
                        Text(isSaving ? "Saving..." : isDirty ? "Save changes" : "No changes")
                    }
                }
                .buttonStyle(NumeraPrimaryButtonStyle())
                .disabled(!isDirty || isSaving || validationMessage != nil)

                if isDirty, let validationMessage {
                    Text(validationMessage).font(.footnote).foregroundStyle(Color.numeraEmerald.opacity(0.6))
                }

                HStack(spacing: 10) {
                    Button {
                        UIApplication.shared.open(Config.productURL(id: productID))
                    } label: { Label("View on website", systemImage: "safari") }
                        .buttonStyle(NumeraSecondaryButtonStyle())
                    ShareLink(item: Config.productURL(id: productID)) {
                        Label("Share", systemImage: "square.and.arrow.up")
                    }
                    .buttonStyle(NumeraSecondaryButtonStyle())
                }

                Button(role: .destructive) {
                    confirmDelete = true
                } label: {
                    HStack(spacing: 8) {
                        if isDeleting { ProgressView() } else { Image(systemName: "trash") }
                        Text(isDeleting ? "Deleting..." : "Delete this posting")
                    }
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(Color.red.opacity(0.85))
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 13)
                    .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Color.red.opacity(0.06)))
                }
                .disabled(isDeleting || isSaving)
                .padding(.top, 8)
            }
            .padding(.horizontal, 18)
            .padding(.vertical, 12)
        }
        .scrollDismissesKeyboard(.interactively)
    }

    private var photosCard: some View {
        NumeraCard(title: "Photos (\(photos.count)/\(Self.maxPhotos))") {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 10) {
                    ForEach(Array(photos.enumerated()), id: \.element) { index, url in
                        photoTile(index: index, url: url)
                    }
                    ForEach(0..<uploadsInFlight, id: \.self) { _ in
                        RoundedRectangle(cornerRadius: 12, style: .continuous)
                            .fill(Color.numeraEmeraldSoft)
                            .frame(width: 96, height: 128)
                            .overlay(ProgressView().tint(.numeraGold))
                    }
                    if photos.count + uploadsInFlight < Self.maxPhotos { addPhotoTile }
                }
                .padding(.vertical, 2)
            }
            Text("Tap a photo to make it the cover, move it or remove it.")
                .font(.caption)
                .foregroundStyle(Color.numeraEmerald.opacity(0.6))
        }
    }

    private func photoTile(index: Int, url: String) -> some View {
        Menu {
            if index > 0 {
                Button { move(photoAt: index, to: 0) } label: { Label("Make cover", systemImage: "star") }
                Button { move(photoAt: index, to: index - 1) } label: { Label("Move left", systemImage: "arrow.left") }
            }
            if index < photos.count - 1 {
                Button { move(photoAt: index, to: index + 1) } label: { Label("Move right", systemImage: "arrow.right") }
            }
            Button(role: .destructive) {
                photos.remove(at: index)
            } label: { Label("Remove photo", systemImage: "trash") }
        } label: {
            ProductThumb(url: URL(string: url))
                .frame(width: 96, height: 128)
                .overlay(alignment: .bottomLeading) {
                    if index == 0 {
                        Text("Cover")
                            .font(.caption2.weight(.bold))
                            .foregroundStyle(Color.numeraIvory)
                            .padding(.horizontal, 7)
                            .padding(.vertical, 3)
                            .background(Capsule().fill(Color.numeraEmerald))
                            .padding(5)
                    }
                }
        }
    }

    private var addPhotoTile: some View {
        Menu {
            if CameraPicker.isAvailable {
                Button { showCamera = true } label: { Label("Take photo", systemImage: "camera") }
            }
            PhotosPicker(selection: $pickerItems,
                         maxSelectionCount: max(1, Self.maxPhotos - photos.count - uploadsInFlight),
                         matching: .images) {
                Label("Choose from library", systemImage: "photo.on.rectangle")
            }
        } label: {
            VStack(spacing: 6) {
                Image(systemName: "plus").font(.title2)
                Text("Add photo").font(.caption.weight(.semibold))
            }
            .foregroundStyle(Color.numeraEmerald)
            .frame(width: 96, height: 128)
            .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Color.numeraIvory))
            .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous)
                .strokeBorder(Color.numeraGold, style: StrokeStyle(lineWidth: 1, dash: [5, 4])))
        }
    }

    private var detailsCard: some View {
        NumeraCard(title: "Details") {
            EditField(title: "Name") {
                TextField("Name of the piece", text: $name, axis: .vertical)
                    .textInputAutocapitalization(.words)
                    .focused($focused, equals: .name)
            }
            HStack(spacing: 12) {
                EditField(title: "Price (₹)") {
                    TextField("12000", text: $priceText)
                        .keyboardType(.numberPad)
                        .focused($focused, equals: .price)
                }
                EditField(title: "Original price (sale)") {
                    TextField("Optional", text: $originalPriceText)
                        .keyboardType(.numberPad)
                        .focused($focused, equals: .originalPrice)
                }
            }
            VStack(alignment: .leading, spacing: 6) {
                Text("Category").font(.caption.weight(.medium)).foregroundStyle(Color.numeraEmerald.opacity(0.7))
                FlowLayout {
                    ForEach(GarmentCategory.allCases) { c in
                        SizeChip(label: c.label, isOn: category == c.rawValue) { category = c.rawValue }
                    }
                }
            }
            Toggle(isOn: $featured) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Featured").font(.subheadline.weight(.medium)).foregroundStyle(Color.numeraEmerald)
                    Text("Shown first on the website").font(.caption).foregroundStyle(Color.numeraEmerald.opacity(0.6))
                }
            }
            .tint(.numeraGold)
        }
    }

    private var stockCard: some View {
        NumeraCard(title: "Stock") {
            Toggle(isOn: $listed) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(listed ? "Shown on the website" : "Hidden from the website")
                        .font(.subheadline.weight(.medium)).foregroundStyle(Color.numeraEmerald)
                    Text("Hidden pieces stay here in the app with their stock.")
                        .font(.caption).foregroundStyle(Color.numeraEmerald.opacity(0.6))
                }
            }
            .tint(.green)

            Toggle(isOn: Binding(get: { counting }, set: { on in
                withAnimation {
                    if on && counts.isEmpty, let product { counts = StockCountsEditor.startingCounts(for: product) }
                    counting = on
                }
            })) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Count stock").font(.subheadline.weight(.medium)).foregroundStyle(Color.numeraEmerald)
                    Text("Orders take pieces off and cancellations put them back. At 0 it shows Sold out.")
                        .font(.caption).foregroundStyle(Color.numeraEmerald.opacity(0.6))
                }
            }
            .tint(.numeraGold)

            if counting {
                StockCountsEditor(keys: sizes.isEmpty ? [Product.unsizedKey] : sizes, counts: $counts)
                if !sizes.isEmpty {
                    FlowLayout {
                        ForEach(sizes, id: \.self) { size in
                            SizeChip(label: "Remove \(size)", isOn: false) {
                                sizes.removeAll { $0 == size }
                                soldOutSizes.remove(size)
                                counts[size] = nil
                            }
                        }
                    }
                }
            } else {
            Toggle(isOn: $soldOut) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Whole piece sold out").font(.subheadline.weight(.medium)).foregroundStyle(Color.numeraEmerald)
                    Text("Stays on the website with a Sold out tag; customers can still ask on WhatsApp.")
                        .font(.caption).foregroundStyle(Color.numeraEmerald.opacity(0.6))
                }
            }
            .tint(.numeraGold)

            if sizes.isEmpty {
                Text("No sizes. Add one below if this piece comes in sizes.")
                    .font(.caption).foregroundStyle(Color.numeraEmerald.opacity(0.6))
            } else {
                VStack(spacing: 0) {
                    ForEach(sizes, id: \.self) { size in
                        HStack(spacing: 10) {
                            Text(size).font(.subheadline.weight(.medium)).foregroundStyle(Color.numeraEmerald)
                            Spacer()
                            Text(soldOutSizes.contains(size) ? "Out" : "In stock")
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(soldOutSizes.contains(size) ? Color.red.opacity(0.75) : Color.green)
                            Toggle("", isOn: Binding(
                                get: { !soldOutSizes.contains(size) },
                                set: { inStock in
                                    if inStock { soldOutSizes.remove(size) } else { soldOutSizes.insert(size) }
                                }
                            ))
                            .labelsHidden()
                            .tint(.green)
                            .disabled(soldOut)
                            Button {
                                sizes.removeAll { $0 == size }
                                soldOutSizes.remove(size)
                            } label: {
                                Image(systemName: "minus.circle.fill").foregroundStyle(Color.red.opacity(0.7))
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel("Remove size \(size)")
                        }
                        .padding(.vertical, 8)
                        .opacity(soldOut ? 0.5 : 1)
                        if size != sizes.last { Divider() }
                    }
                }
            }
            }

            HStack(spacing: 8) {
                TextField("Add a size", text: $newSize)
                    .focused($focused, equals: .newSize)
                    .submitLabel(.done)
                    .onSubmit(addSize)
                    .padding(10)
                    .background(RoundedRectangle(cornerRadius: 10).fill(Color.numeraIvory))
                    .overlay(RoundedRectangle(cornerRadius: 10).stroke(Color.numeraGold.opacity(0.5), lineWidth: 1))
                Button("Add", action: addSize)
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(Color.numeraEmerald)
                    .disabled(trimmed(newSize).isEmpty || sizes.count >= Self.maxSizes)
            }
            let missingPresets = (GarmentCategory(rawValue: category)?.sizePresets ?? []).filter { !sizes.contains($0) }
            if !missingPresets.isEmpty && sizes.count < Self.maxSizes {
                FlowLayout {
                    ForEach(missingPresets, id: \.self) { preset in
                        SizeChip(label: "+ \(preset)", isOn: false) { sizes.append(preset) }
                    }
                }
            }
        }
    }

    private var descriptionCard: some View {
        NumeraCard(title: "Description") {
            TextField("Fabric, colour, work, what's included...", text: $description, axis: .vertical)
                .lineLimit(3...12)
                .focused($focused, equals: .description)
                .foregroundStyle(Color.numeraEmerald)
        }
    }

    // MARK: Actions

    private func loadDraft() {
        guard original == nil, let p = product else { return }
        let u = ProductUpdate(p)
        original = u
        apply(u)
    }

    private func apply(_ u: ProductUpdate) {
        name = u.name
        priceText = String(u.price)
        originalPriceText = u.originalPrice.map(String.init) ?? ""
        category = u.category
        description = u.description
        photos = u.imageURLs
        sizes = u.sizes
        soldOutSizes = Set(u.soldOutSizes)
        soldOut = u.soldOut
        featured = u.featured
        listed = u.listed
        if let product {
            originalStock = product.stock
            counting = product.isCounted
            counts = product.isCounted ? product.stock : [:]
        }
    }

    private func move(photoAt from: Int, to: Int) {
        guard photos.indices.contains(from), photos.indices.contains(to) else { return }
        let url = photos.remove(at: from)
        photos.insert(url, at: to)
    }

    private func addSize() {
        let size = String(trimmed(newSize).prefix(30))
        guard !size.isEmpty, sizes.count < Self.maxSizes else { return }
        if !sizes.contains(size) { sizes.append(size) }
        newSize = ""
    }

    /// Resize on a background thread, upload, then add to the draft (saved with the rest).
    private func addPhoto(_ prepare: @escaping @Sendable () -> PreparedPhoto?) async {
        guard photos.count + uploadsInFlight < Self.maxPhotos else { return }
        uploadsInFlight += 1
        defer { uploadsInFlight -= 1 }
        errorMessage = nil
        guard let prepared = await Task.detached(priority: .userInitiated, operation: prepare).value else {
            errorMessage = "Couldn't read that photo."
            return
        }
        do {
            let url = try await api.upload(jpeg: prepared.jpeg)
            if photos.count < Self.maxPhotos { photos.append(url) }
        } catch {
            errorMessage = "Photo upload failed: \(error.localizedDescription)"
        }
    }

    private func save() async {
        guard validationMessage == nil, let draft, !isSaving else { return }
        focused = nil
        isSaving = true
        errorMessage = nil
        defer { isSaving = false }
        do {
            let saved = try await api.updateProduct(id: productID, draft)
            catalog.replace(saved)
            let u = ProductUpdate(saved)
            original = u
            apply(u)
            savedNotice = true
            saveCount += 1
        } catch {
            errorMessage = "Couldn't save: \(error.localizedDescription)"
        }
    }

    private func delete() async {
        guard let p = product ?? catalog.product(id: productID), !isDeleting else { return }
        isDeleting = true
        defer { isDeleting = false }
        if await catalog.delete(p, api: api) {
            dismiss()
        } else {
            errorMessage = catalog.errorMessage
        }
    }

    private static func same(_ a: ProductUpdate, _ b: ProductUpdate) -> Bool {
        a.name == b.name && a.price == b.price && a.originalPrice == b.originalPrice && a.category == b.category
            && a.description == b.description && a.imageURLs == b.imageURLs && a.sizes == b.sizes
            && a.soldOutSizes == b.soldOutSizes && a.featured == b.featured && a.soldOut == b.soldOut
            && a.listed == b.listed
    }
}

private struct EditField<Content: View>: View {
    let title: String
    @ViewBuilder var content: Content

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title).font(.caption.weight(.medium)).foregroundStyle(Color.numeraEmerald.opacity(0.7))
            content
                .padding(12)
                .background(RoundedRectangle(cornerRadius: 10).fill(Color.numeraIvory))
                .overlay(RoundedRectangle(cornerRadius: 10).stroke(Color.numeraGold.opacity(0.5), lineWidth: 1))
                .foregroundStyle(Color.numeraEmerald)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
