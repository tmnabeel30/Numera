import SwiftUI

struct PublishView: View {
    let imageURLs: [String]

    @EnvironmentObject private var api: APIClient
    @EnvironmentObject private var flow: StudioFlow

    @State private var name = ""
    @State private var priceText = ""
    @State private var originalPriceText = ""
    @State private var category: GarmentCategory = .lehenga
    @State private var selectedSizes: Set<String> = []
    @State private var customSizes: [String] = []
    @State private var newSize = ""
    @State private var description = ""
    @State private var featured = false

    @State private var didLoad = false
    @State private var isPublishing = false
    @State private var errorMessage: String?
    @FocusState private var focusedField: Field?

    private enum Field { case name, price, originalPrice, newSize, description }

    private static let maxSizes = 12

    // MARK: Derived

    private var price: Int? { Self.parseRupees(priceText) }
    private var originalPrice: Int? { Self.parseRupees(originalPriceText) }

    /// Sizes in display order: category presets first, then custom ones.
    private var allSizes: [String] {
        var seen = Set<String>()
        return (category.sizePresets + customSizes).filter { seen.insert($0).inserted }
    }

    private var orderedSelectedSizes: [String] { allSizes.filter { selectedSizes.contains($0) } }

    private var validationMessage: String? {
        if name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { return "Add a name for the piece." }
        guard let price, price >= 1 else { return "Enter a price in rupees." }
        if !originalPriceText.trimmingCharacters(in: .whitespaces).isEmpty {
            guard let originalPrice, originalPrice >= 1 else { return "The original price must be a number in rupees." }
            if originalPrice <= price { return "The original price should be higher than the sale price." }
        }
        if selectedSizes.isEmpty { return "Choose at least one size." }
        if selectedSizes.count > Self.maxSizes { return "Choose at most \(Self.maxSizes) sizes." }
        return nil
    }

    var body: some View {
        ScrollView {
            VStack(spacing: 16) {
                photoStrip
                detailsCard
                sizesCard
                descriptionCard

                if let errorMessage {
                    NoticeBanner(message: errorMessage)
                }

                Button {
                    Task { await publish() }
                } label: {
                    HStack(spacing: 8) {
                        if isPublishing { ProgressView().tint(.numeraIvory) } else { Image(systemName: "globe") }
                        Text(isPublishing ? "Publishing..." : "Publish to website")
                    }
                }
                .buttonStyle(NumeraPrimaryButtonStyle())
                .disabled(isPublishing || validationMessage != nil)

                if let validationMessage {
                    Text(validationMessage)
                        .font(.footnote)
                        .foregroundStyle(Color.numeraEmerald.opacity(0.6))
                }
            }
            .padding(.horizontal, 18)
            .padding(.bottom, 32)
        }
        .scrollDismissesKeyboard(.interactively)
        .numeraBackground()
        .navigationTitle("Publish")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItemGroup(placement: .keyboard) {
                Spacer()
                Button("Done") { focusedField = nil }
            }
        }
        .onAppear {
            guard !didLoad else { return }
            didLoad = true
            category = flow.category
            selectedSizes = Set(category.sizePresets)
        }
        .onChange(of: category) { _, newValue in
            // New category: start from its presets plus any custom sizes the owner added.
            selectedSizes = Set(newValue.sizePresets + customSizes)
        }
    }

    // MARK: Sections

    private var photoStrip: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 10) {
                ForEach(Array(imageURLs.enumerated()), id: \.offset) { index, urlString in
                    ZStack(alignment: .bottomLeading) {
                        AsyncImage(url: URL(string: urlString)) { phase in
                            if let image = phase.image {
                                image.resizable().scaledToFill()
                            } else {
                                Color.numeraEmeraldSoft.overlay(ProgressView().tint(.numeraGold))
                            }
                        }
                        .frame(width: 120, height: 160)
                        .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))

                        if index == 0 {
                            Text("Cover")
                                .font(.caption2.weight(.bold))
                                .foregroundStyle(Color.numeraIvory)
                                .padding(.horizontal, 8)
                                .padding(.vertical, 4)
                                .background(Capsule().fill(Color.numeraEmerald))
                                .padding(6)
                        }
                    }
                }
            }
            .padding(.vertical, 8)
        }
    }

    private var detailsCard: some View {
        NumeraCard(title: "Details") {
            LabeledField(title: "Name") {
                TextField("e.g. Emerald velvet lehenga", text: $name)
                    .textInputAutocapitalization(.words)
                    .focused($focusedField, equals: .name)
            }
            HStack(spacing: 12) {
                LabeledField(title: "Price (₹)") {
                    TextField("12000", text: $priceText)
                        .keyboardType(.numberPad)
                        .focused($focusedField, equals: .price)
                }
                LabeledField(title: "Original price (sale)") {
                    TextField("Optional", text: $originalPriceText)
                        .keyboardType(.numberPad)
                        .focused($focusedField, equals: .originalPrice)
                }
            }
            VStack(alignment: .leading, spacing: 6) {
                Text("Category").font(.caption.weight(.medium)).foregroundStyle(Color.numeraEmerald.opacity(0.7))
                Picker("Category", selection: $category) {
                    ForEach(GarmentCategory.allCases) { Text($0.label).tag($0) }
                }
                .pickerStyle(.segmented)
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

    private var sizesCard: some View {
        NumeraCard(title: "Sizes") {
            FlowLayout {
                ForEach(allSizes, id: \.self) { size in
                    SizeChip(label: size, isOn: selectedSizes.contains(size)) {
                        if selectedSizes.contains(size) {
                            selectedSizes.remove(size)
                        } else {
                            selectedSizes.insert(size)
                        }
                    }
                }
            }
            HStack(spacing: 8) {
                TextField("Add a size", text: $newSize)
                    .focused($focusedField, equals: .newSize)
                    .submitLabel(.done)
                    .onSubmit(addCustomSize)
                    .padding(10)
                    .background(RoundedRectangle(cornerRadius: 10).fill(Color.numeraIvory))
                    .overlay(RoundedRectangle(cornerRadius: 10).stroke(Color.numeraGold.opacity(0.5), lineWidth: 1))
                Button("Add", action: addCustomSize)
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(Color.numeraEmerald)
                    .disabled(newSize.trimmingCharacters(in: .whitespaces).isEmpty)
            }
        }
    }

    private var descriptionCard: some View {
        NumeraCard(title: "Description") {
            TextField("Fabric, work, dupatta, care... (optional)", text: $description, axis: .vertical)
                .lineLimit(3...8)
                .focused($focusedField, equals: .description)
                .foregroundStyle(Color.numeraEmerald)
        }
    }

    // MARK: Actions

    private func addCustomSize() {
        let size = String(newSize.trimmingCharacters(in: .whitespacesAndNewlines).prefix(30))
        guard !size.isEmpty else { return }
        if !allSizes.contains(size) { customSizes.append(size) }
        selectedSizes.insert(size)
        newSize = ""
    }

    private func publish() async {
        guard validationMessage == nil, let price, !isPublishing else { return }
        focusedField = nil
        isPublishing = true
        errorMessage = nil
        defer { isPublishing = false }

        let trimmedDescription = description.trimmingCharacters(in: .whitespacesAndNewlines)
        let input = ProductInput(
            name: name.trimmingCharacters(in: .whitespacesAndNewlines),
            price: price,
            originalPrice: originalPriceText.trimmingCharacters(in: .whitespaces).isEmpty ? nil : originalPrice,
            category: category,
            description: trimmedDescription.isEmpty ? nil : trimmedDescription,
            imageURL: imageURLs.first,
            imageURLs: Array(imageURLs.prefix(6)),
            sizes: orderedSelectedSizes,
            featured: featured
        )
        do {
            let product = try await api.createProduct(input)
            flow.path.append(.published(productID: product.id))
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    /// Accepts "12000", "12,000", "₹ 12,000", "12000.00" (paise are dropped).
    /// Rejects anything else rather than guessing (e.g. "12000.50" used to become 1200050).
    static func parseRupees(_ text: String) -> Int? {
        var cleaned = text.trimmingCharacters(in: .whitespacesAndNewlines)
        for token in ["₹", "Rs.", "Rs", "rs.", "rs", "INR", ",", " "] {
            cleaned = cleaned.replacingOccurrences(of: token, with: "")
        }
        if let dot = cleaned.firstIndex(of: ".") {
            let paise = cleaned[cleaned.index(after: dot)...]
            guard paise.allSatisfy({ $0 == "0" }) else { return nil }
            cleaned = String(cleaned[..<dot])
        }
        guard !cleaned.isEmpty, cleaned.count <= 9, cleaned.allSatisfy({ $0.isASCII && $0.isNumber }) else { return nil }
        return Int(cleaned)
    }
}

private struct LabeledField<Content: View>: View {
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
