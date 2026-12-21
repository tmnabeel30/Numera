import SwiftUI

/// "Inventory" tab: what's on the website, what's hidden, and how many pieces are left.
struct InventoryView: View {
    @EnvironmentObject private var api: APIClient
    @EnvironmentObject private var catalog: CatalogStore
    @EnvironmentObject private var tabs: AppTabs

    @State private var filter: Filter = .all
    @State private var search = ""
    @State private var editing: Product?

    enum Filter: String, CaseIterable, Identifiable {
        case all = "All"
        case low = "Low stock"
        case soldOut = "Sold out"
        case hidden = "Hidden"
        case notCounted = "Not counted"
        var id: String { rawValue }

        func matches(_ p: Product) -> Bool {
            switch self {
            case .all: return true
            case .low: return p.isLowStock
            case .soldOut: return p.isOutOfStock
            case .hidden: return !p.listed
            case .notCounted: return !p.isCounted
            }
        }
    }

    private var products: [Product] { catalog.products }
    private var visible: [Product] {
        let q = search.trimmingCharacters(in: .whitespaces).lowercased()
        return products.filter { filter.matches($0) && (q.isEmpty || $0.name.lowercased().contains(q)) }
    }

    var body: some View {
        NavigationStack {
            List {
                Section { summary }
                    .listRowBackground(Color.clear)
                    .listRowInsets(EdgeInsets(top: 4, leading: 16, bottom: 4, trailing: 16))

                Section {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(Filter.allCases) { f in
                                let n = products.filter(f.matches).count
                                if f == .all || f == filter || n > 0 {
                                    SizeChip(label: "\(f.rawValue) \(n)", isOn: filter == f) { filter = f }
                                }
                            }
                        }
                        .padding(.vertical, 4)
                    }
                    .listRowBackground(Color.clear)
                    .listRowInsets(EdgeInsets(top: 0, leading: 16, bottom: 0, trailing: 16))
                    if let message = catalog.errorMessage {
                        NoticeBanner(message: message)
                            .listRowBackground(Color.clear)
                    }
                }

                Section {
                    ForEach(visible) { product in
                        Button { editing = product } label: {
                            InventoryRow(product: product, isBusy: catalog.busyIDs.contains(product.id))
                        }
                        .buttonStyle(.plain)
                        .listRowBackground(Color.white)
                        .swipeActions(edge: .leading) {
                            Button {
                                Task { await catalog.setListed(!product.listed, for: product, api: api) }
                            } label: {
                                Label(product.listed ? "Hide" : "Show", systemImage: product.listed ? "eye.slash" : "eye")
                            }
                            .tint(product.listed ? .gray : .green)
                        }
                    }
                } header: {
                    if !visible.isEmpty {
                        Text("Tap a piece to update its stock · swipe right to hide or show it")
                            .font(.caption).textCase(nil)
                            .foregroundStyle(Color.numeraEmerald.opacity(0.6))
                    }
                }
            }
            .listStyle(.insetGrouped)
            .overlay {
                if !catalog.hasLoaded && catalog.isLoading {
                    ProgressView("Loading stock...").tint(.numeraGold)
                } else if catalog.hasLoaded && visible.isEmpty {
                    ContentUnavailableView(products.isEmpty ? "No pieces yet" : "Nothing here",
                                           systemImage: "shippingbox",
                                           description: Text(products.isEmpty ? "Post a piece first." : "Try another filter."))
                }
            }
            .searchable(text: $search, prompt: "Search pieces")
            .refreshable { await catalog.load(api: api, force: true) }
            .numeraBackground()
            .navigationTitle("Inventory")
            .sheet(item: $editing) { product in
                StockSheet(product: product)
                    .presentationDetents([.medium, .large])
                    .presentationDragIndicator(.visible)
            }
        }
        .task(id: tabs.selection) {
            if tabs.selection == .inventory { await catalog.load(api: api, force: catalog.hasLoaded) }
        }
    }

    // MARK: Summary

    private var summary: some View {
        let listed = products.filter(\.listed).count
        let counted = products.filter(\.isCounted)
        let units = counted.reduce(0) { $0 + $1.totalUnits }
        let value = counted.reduce(0) { $0 + $1.totalUnits * $1.price }
        return VStack(spacing: 10) {
            HStack(spacing: 10) {
                StatTile(value: "\(listed)", label: "On website", icon: "eye") { filter = .all }
                StatTile(value: "\(products.count - listed)", label: "Hidden", icon: "eye.slash") { filter = .hidden }
                StatTile(value: "\(units)", label: "Pieces in stock", icon: "shippingbox") { filter = .all }
            }
            HStack(spacing: 10) {
                StatTile(value: "\(products.filter(\.isLowStock).count)", label: "Low stock", icon: "exclamationmark.triangle",
                         highlight: products.contains(where: \.isLowStock)) { filter = .low }
                StatTile(value: "\(products.filter(\.isOutOfStock).count)", label: "Sold out", icon: "xmark.circle") { filter = .soldOut }
                StatTile(value: Rupees.format(value), label: "Stock value", icon: "indianrupeesign") { filter = .all }
            }
            if products.contains(where: { !$0.isCounted }) {
                Text("\(products.filter { !$0.isCounted }.count) pieces aren't counted yet. Tap one to enter how many you have; after that, orders take pieces off and cancellations put them back.")
                    .font(.caption)
                    .foregroundStyle(Color.numeraEmerald.opacity(0.65))
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
    }
}

private struct StatTile: View {
    let value: String
    let label: String
    let icon: String
    var highlight = false
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            VStack(alignment: .leading, spacing: 4) {
                Image(systemName: icon).font(.caption).foregroundStyle(highlight ? Color.orange : Color.numeraGold)
                Text(value)
                    .font(.numeraHeading(19))
                    .foregroundStyle(Color.numeraEmerald)
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
                Text(label).font(.caption2).foregroundStyle(Color.numeraEmerald.opacity(0.65)).lineLimit(1)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(12)
            .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Color.white))
            .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous)
                .stroke(highlight ? Color.orange.opacity(0.5) : Color.clear, lineWidth: 1))
        }
        .buttonStyle(.plain)
    }
}

/// One piece with its counts, e.g. "S 2 · M 0 · L 5".
struct InventoryRow: View {
    let product: Product
    var isBusy = false

    var body: some View {
        HStack(spacing: 12) {
            ProductThumb(url: product.cover)
                .frame(width: 46, height: 60)
                .opacity(product.listed ? 1 : 0.5)
            VStack(alignment: .leading, spacing: 4) {
                Text(product.name.isEmpty ? "Untitled piece" : product.name)
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(Color.numeraEmerald)
                    .lineLimit(1)
                Text(countsLine)
                    .font(.caption)
                    .foregroundStyle(Color.numeraEmerald.opacity(0.7))
                    .lineLimit(2)
                HStack(spacing: 6) {
                    if !product.listed { Badge(text: "Hidden", color: .gray) }
                    StockBadge(product: product)
                }
            }
            Spacer(minLength: 0)
            if isBusy {
                ProgressView().tint(.numeraGold)
            } else if product.isCounted {
                Text("\(product.totalUnits)")
                    .font(.numeraHeading(22))
                    .foregroundStyle(product.totalUnits == 0 ? Color.red.opacity(0.75) : Color.numeraEmerald)
            } else {
                Image(systemName: "chevron.right").font(.caption).foregroundStyle(Color.numeraEmerald.opacity(0.4))
            }
        }
        .padding(.vertical, 4)
        .contentShape(Rectangle())
    }

    private var countsLine: String {
        guard product.isCounted else {
            return product.sizes.isEmpty ? "Not counted" : "Not counted · \(product.sizes.joined(separator: ", "))"
        }
        if product.sizes.isEmpty { return "\(product.stock[Product.unsizedKey] ?? 0) left" }
        return product.sizes.map { size in
            if let n = product.stock[size] { return "\(size) \(n)" }
            return product.soldOutSizes.contains(size) ? "\(size) out" : "\(size) –"
        }.joined(separator: " · ")
    }
}

/// Stock state as one coloured badge, shared by the Postings and Inventory lists.
struct StockBadge: View {
    let product: Product

    var body: some View {
        if product.isOutOfStock {
            Badge(text: "Sold out", color: .red.opacity(0.75))
        } else if product.isLowStock {
            Badge(text: "Low: \(product.lowStockKeys.map { $0 == Product.unsizedKey ? "\(product.stock[$0] ?? 0) left" : "\($0) \(product.stock[$0] ?? 0)" }.joined(separator: ", "))", color: .orange)
        } else if !product.soldOutSizes.isEmpty {
            Badge(text: "\(product.soldOutSizes.count) of \(product.sizes.count) sizes out", color: .orange)
        } else if product.isCounted {
            Badge(text: "\(product.totalUnits) in stock", color: .green)
        } else {
            Badge(text: "In stock", color: .green)
        }
    }
}

/// Quick stock update for one piece: show/hide and counts. Saves straight away.
struct StockSheet: View {
    let product: Product

    @EnvironmentObject private var api: APIClient
    @EnvironmentObject private var catalog: CatalogStore
    @Environment(\.dismiss) private var dismiss

    @State private var listed = true
    @State private var counting = false
    @State private var counts: [String: Int] = [:]
    @State private var isSaving = false
    @State private var didLoad = false

    private var keys: [String] { product.sizes.isEmpty ? [Product.unsizedKey] : product.sizes }
    private var stockToSave: [String: Int] {
        counting ? Dictionary(uniqueKeysWithValues: keys.map { ($0, counts[$0] ?? 0) }) : [:]
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 14) {
                    HStack(spacing: 12) {
                        ProductThumb(url: product.cover).frame(width: 52, height: 68)
                        VStack(alignment: .leading, spacing: 3) {
                            Text(product.name).font(.subheadline.weight(.semibold)).foregroundStyle(Color.numeraEmerald)
                            Text(Rupees.format(product.price)).font(.caption).foregroundStyle(Color.numeraEmerald.opacity(0.7))
                        }
                        Spacer()
                    }

                    NumeraCard(title: "On the website") {
                        Toggle(isOn: $listed) {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(listed ? "Shown on the website" : "Hidden from the website")
                                    .font(.subheadline.weight(.medium)).foregroundStyle(Color.numeraEmerald)
                                Text("Hidden pieces stay here in the app with their stock.")
                                    .font(.caption).foregroundStyle(Color.numeraEmerald.opacity(0.6))
                            }
                        }
                        .tint(.green)
                    }

                    NumeraCard(title: "Stock") {
                        Toggle(isOn: $counting.animation()) {
                            VStack(alignment: .leading, spacing: 2) {
                                Text("Count stock").font(.subheadline.weight(.medium)).foregroundStyle(Color.numeraEmerald)
                                Text("Orders take pieces off and cancellations put them back. At 0 it shows Sold out.")
                                    .font(.caption).foregroundStyle(Color.numeraEmerald.opacity(0.6))
                            }
                        }
                        .tint(.numeraGold)
                        if counting {
                            StockCountsEditor(keys: keys, counts: $counts)
                        }
                    }

                    Button {
                        Task { await save() }
                    } label: {
                        HStack(spacing: 8) {
                            if isSaving { ProgressView().tint(.numeraIvory) }
                            Text(isSaving ? "Saving..." : "Save")
                        }
                    }
                    .buttonStyle(NumeraPrimaryButtonStyle())
                    .disabled(isSaving)
                }
                .padding(18)
            }
            .numeraBackground()
            .navigationTitle("Stock")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) { Button("Cancel") { dismiss() } }
            }
        }
        .onAppear {
            guard !didLoad else { return }
            didLoad = true
            listed = product.listed
            counting = product.isCounted
            counts = StockCountsEditor.startingCounts(for: product)
        }
    }

    private func save() async {
        isSaving = true
        defer { isSaving = false }
        if await catalog.saveStock(stockToSave, listed: listed, for: product, api: api) { dismiss() }
    }
}

/// − count + rows, one per size (or one "Pieces" row for a piece without sizes).
struct StockCountsEditor: View {
    let keys: [String]
    @Binding var counts: [String: Int]

    /// Counts to start from: the saved ones, else 1 for sizes in stock and 0 for sizes out.
    static func startingCounts(for p: Product) -> [String: Int] {
        if p.isCounted { return p.stock }
        if p.sizes.isEmpty { return [Product.unsizedKey: p.soldOut ? 0 : 1] }
        return Dictionary(uniqueKeysWithValues: p.sizes.map { ($0, p.soldOut || p.soldOutSizes.contains($0) ? 0 : 1) })
    }

    var body: some View {
        VStack(spacing: 0) {
            ForEach(keys, id: \.self) { key in
                HStack(spacing: 12) {
                    Text(key == Product.unsizedKey ? "Pieces" : key)
                        .font(.subheadline.weight(.medium))
                        .foregroundStyle(Color.numeraEmerald)
                    Spacer()
                    let n = counts[key] ?? 0
                    if n == 0 {
                        Text("Sold out").font(.caption.weight(.semibold)).foregroundStyle(Color.red.opacity(0.75))
                    } else if n <= Product.lowStockLevel {
                        Text("Low").font(.caption.weight(.semibold)).foregroundStyle(Color.orange)
                    }
                    CountStepper(value: Binding(get: { counts[key] ?? 0 }, set: { counts[key] = $0 }))
                }
                .padding(.vertical, 8)
                if key != keys.last { Divider() }
            }
        }
    }
}

/// − [number] + with a typeable number in the middle.
struct CountStepper: View {
    @Binding var value: Int
    @State private var text = ""
    @FocusState private var focused: Bool

    var body: some View {
        HStack(spacing: 0) {
            stepButton("minus") { value = max(0, value - 1) }
                .disabled(value <= 0)
            TextField("0", text: $text)
                .keyboardType(.numberPad)
                .multilineTextAlignment(.center)
                .font(.body.monospacedDigit().weight(.semibold))
                .foregroundStyle(Color.numeraEmerald)
                .frame(width: 48)
                .focused($focused)
                .onChange(of: text) { _, t in
                    let digits = String(t.filter(\.isNumber).prefix(5))
                    if digits != t { text = digits }
                    if let n = Int(digits) { value = n } else if digits.isEmpty && !focused { value = 0 }
                }
                .onChange(of: focused) { _, isFocused in
                    if !isFocused, text.isEmpty { text = "0"; value = 0 }
                }
            stepButton("plus") { value = min(99999, value + 1) }
        }
        .background(Capsule().fill(Color.numeraIvory))
        .overlay(Capsule().stroke(Color.numeraGold.opacity(0.6), lineWidth: 1))
        .onAppear { text = String(value) }
        .onChange(of: value) { _, v in if Int(text) != v { text = String(v) } }
    }

    private func stepButton(_ icon: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: icon)
                .font(.subheadline.weight(.bold))
                .frame(width: 36, height: 34)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .foregroundStyle(Color.numeraEmerald)
    }
}
