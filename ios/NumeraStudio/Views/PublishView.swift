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
    @State private var description = ""   // optional extra notes
    @State private var featured = false

    // Required "About this piece" details
    @State private var fabric = ""
    @State private var colour = ""
    @State private var selectedWork: Set<String> = []
    @State private var selectedPieces: Set<String> = []
    @State private var occasion: String?

    // AI name
    @State private var isNaming = false
    @State private var nameNotice: String?
    @State private var didAutoName = false

    // AI colour (read from the original photo)
    @State private var isDetectingColour = false
    @State private var colourNotice: String?

    @State private var didLoad = false
    @State private var isPublishing = false
    @State private var errorMessage: String?
    @FocusState private var focusedField: Field?

    private enum Field { case name, price, originalPrice, newSize, description, fabric, colour }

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

    private func trimmed(_ s: String) -> String { s.trimmingCharacters(in: .whitespacesAndNewlines) }

    private var orderedWork: [String] { PieceDetails.work.filter { selectedWork.contains($0) } }
    private var orderedPieces: [String] { PieceDetails.pieces(for: category).filter { selectedPieces.contains($0) } }

    /// What is still missing from the required description, if anything.
    private var descriptionMissing: String? {
        if trimmed(fabric).isEmpty { return "Choose or type the fabric." }
        if trimmed(colour).isEmpty { return "Type the colour." }
        if selectedWork.isEmpty { return "Choose the work / embellishment (or Plain)." }
        if selectedPieces.isEmpty { return "Choose what's included." }
        if occasion == nil { return "Choose the occasion." }
        return nil
    }

    private var descriptionComplete: Bool { descriptionMissing == nil }

    /// The description saved on the website: same structure for every product.
    private var composedDescription: String {
        var lines = [
            "Fabric: \(trimmed(fabric))",
            "Colour: \(trimmed(colour))",
            "Work: \(orderedWork.joined(separator: ", "))",
            "Includes: \(orderedPieces.joined(separator: ", "))",
            "Occasion: \(occasion ?? "")",
        ]
        let notes = trimmed(description)
        if !notes.isEmpty { lines.append(""); lines.append(notes) }
        return lines.joined(separator: "\n")
    }

    private var validationMessage: String? {
        if let descriptionMissing { return descriptionMissing }
        if name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { return "Add a name for the piece (or tap Write with AI)." }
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
                aboutCard
                detailsCard
                sizesCard
                notesCard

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
            if trimmed(colour).isEmpty { Task { await detectColour() } }
        }
        .onChange(of: category) { _, newValue in
            // New category: start from its presets plus any custom sizes the owner added.
            selectedSizes = Set(newValue.sizePresets + customSizes)
            selectedPieces = selectedPieces.intersection(PieceDetails.pieces(for: newValue))
        }
        .onChange(of: descriptionComplete) { _, complete in
            // First time the description is complete and no name typed yet: let AI write one.
            guard complete, !didAutoName, trimmed(name).isEmpty else { return }
            didAutoName = true
            Task { await writeName() }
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
                HStack(spacing: 8) {
                    TextField(isNaming ? "Writing a name..." : "AI writes this from the details above", text: $name)
                        .textInputAutocapitalization(.words)
                        .focused($focusedField, equals: .name)
                    if isNaming { ProgressView().tint(.numeraGold) }
                }
            }
            HStack(spacing: 10) {
                Button {
                    Task { await writeName() }
                } label: {
                    Label(trimmed(name).isEmpty ? "Write with AI" : "Try another name", systemImage: "sparkles")
                        .font(.subheadline.weight(.semibold))
                }
                .foregroundStyle(descriptionComplete ? Color.numeraEmerald : Color.numeraEmerald.opacity(0.35))
                .disabled(!descriptionComplete || isNaming)
                Spacer()
            }
            if let nameNotice {
                Text(nameNotice).font(.caption).foregroundStyle(Color.numeraEmerald.opacity(0.65))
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

    private var aboutCard: some View {
        NumeraCard(title: "About this piece (required)") {
            VStack(alignment: .leading, spacing: 6) {
                Text("Category").font(.caption.weight(.medium)).foregroundStyle(Color.numeraEmerald.opacity(0.7))
                Picker("Category", selection: $category) {
                    ForEach(GarmentCategory.allCases) { Text($0.label).tag($0) }
                }
                .pickerStyle(.segmented)
            }

            LabeledField(title: "Fabric") {
                TextField("Tap one below or type", text: $fabric)
                    .textInputAutocapitalization(.words)
                    .focused($focusedField, equals: .fabric)
            }
            FlowLayout {
                ForEach(PieceDetails.fabrics, id: \.self) { option in
                    SizeChip(label: option, isOn: trimmed(fabric).caseInsensitiveCompare(option) == .orderedSame) {
                        fabric = option
                    }
                }
            }

            LabeledField(title: "Colour") {
                HStack(spacing: 8) {
                    TextField(isDetectingColour ? "Reading the colour from your photo..." : "e.g. Emerald green with gold", text: $colour)
                        .textInputAutocapitalization(.words)
                        .focused($focusedField, equals: .colour)
                    if isDetectingColour { ProgressView().tint(.numeraGold) }
                }
            }
            if flow.jpeg != nil {
                HStack(spacing: 10) {
                    Button {
                        Task { await detectColour(force: true) }
                    } label: {
                        Label(trimmed(colour).isEmpty ? "Detect colour from photo" : "Detect again", systemImage: "eyedropper")
                            .font(.subheadline.weight(.semibold))
                    }
                    .foregroundStyle(isDetectingColour ? Color.numeraEmerald.opacity(0.35) : Color.numeraEmerald)
                    .disabled(isDetectingColour)
                    Spacer()
                }
            }
            if let colourNotice {
                Text(colourNotice).font(.caption).foregroundStyle(Color.numeraEmerald.opacity(0.65))
            }

            chipGroup(title: "Work / embellishment", options: PieceDetails.work, selection: $selectedWork)
            chipGroup(title: "What's included", options: PieceDetails.pieces(for: category), selection: $selectedPieces)

            VStack(alignment: .leading, spacing: 6) {
                Text("Occasion").font(.caption.weight(.medium)).foregroundStyle(Color.numeraEmerald.opacity(0.7))
                FlowLayout {
                    ForEach(PieceDetails.occasions, id: \.self) { option in
                        SizeChip(label: option, isOn: occasion == option) { occasion = option }
                    }
                }
            }
        }
    }

    private func chipGroup(title: String, options: [String], selection: Binding<Set<String>>) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title).font(.caption.weight(.medium)).foregroundStyle(Color.numeraEmerald.opacity(0.7))
            FlowLayout {
                ForEach(options, id: \.self) { option in
                    SizeChip(label: option, isOn: selection.wrappedValue.contains(option)) {
                        if selection.wrappedValue.contains(option) {
                            selection.wrappedValue.remove(option)
                        } else {
                            selection.wrappedValue.insert(option)
                        }
                    }
                }
            }
        }
    }

    private var notesCard: some View {
        NumeraCard(title: "Extra notes") {
            TextField("Care, fit, length... (optional)", text: $description, axis: .vertical)
                .lineLimit(2...6)
                .focused($focusedField, equals: .description)
                .foregroundStyle(Color.numeraEmerald)
        }
    }

    // MARK: Actions

    private func writeName() async {
        guard descriptionComplete, !isNaming else { return }
        isNaming = true
        nameNotice = nil
        defer { isNaming = false }
        let notes = trimmed(description)
        let request = NameRequest(
            category: category,
            fabric: trimmed(fabric),
            colour: trimmed(colour),
            work: orderedWork.joined(separator: ", "),
            pieces: orderedPieces.joined(separator: ", "),
            occasion: occasion ?? "",
            notes: notes.isEmpty ? nil : notes,
            imageURL: imageURLs.first
        )
        do {
            name = try await api.suggestName(request)
            nameNotice = "Written by AI. Tap the name to edit it."
        } catch {
            nameNotice = error.localizedDescription
        }
    }

    /// Reads the true garment colour from the owner's original photo (not the AI photo,
    /// which can shift shades). Never overwrites a colour the owner typed meanwhile,
    /// unless they tapped "Detect again".
    private func detectColour(force: Bool = false) async {
        let jpegs = flow.jpegs
        guard !jpegs.isEmpty, !isDetectingColour else { return }
        let typedBefore = trimmed(colour)
        isDetectingColour = true
        colourNotice = nil
        defer { isDetectingColour = false }
        do {
            let detected = try await api.detectColour(jpegs: jpegs, category: category)
            guard force || trimmed(colour) == typedBefore else { return }
            colour = detected
            colourNotice = "Colour read from your photo by AI. Tap it to edit."
        } catch {
            colourNotice = error.localizedDescription
        }
    }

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

        let input = ProductInput(
            name: name.trimmingCharacters(in: .whitespacesAndNewlines),
            price: price,
            originalPrice: originalPriceText.trimmingCharacters(in: .whitespaces).isEmpty ? nil : originalPrice,
            category: category,
            description: composedDescription,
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
