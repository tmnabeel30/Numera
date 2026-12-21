import SwiftUI

/// "Postings" tab: every piece on the website, with quick stock switches,
/// delete, drag-to-reorder and a full edit screen.
struct ManageView: View {
    @EnvironmentObject private var api: APIClient
    @EnvironmentObject private var auth: AuthStore
    @EnvironmentObject private var catalog: CatalogStore
    @EnvironmentObject private var tabs: AppTabs

    @State private var path: [String] = []
    @State private var search = ""
    @State private var filter: Filter = .all
    @State private var pendingDelete: Product?
    @State private var isReordering = false
    @State private var confirmSignOut = false

    enum Filter: String, CaseIterable, Identifiable {
        case all = "All"
        case inStock = "In stock"
        case soldOut = "Sold out"
        case sale = "On sale"
        case noPhoto = "No photo"
        var id: String { rawValue }
    }

    private var visible: [Product] {
        let q = search.trimmingCharacters(in: .whitespaces).lowercased()
        return catalog.products.filter { p in
            let matchesFilter: Bool
            switch filter {
            case .all: matchesFilter = true
            case .inStock: matchesFilter = !p.isOutOfStock
            case .soldOut: matchesFilter = p.isOutOfStock
            case .sale: matchesFilter = p.onSale
            case .noPhoto: matchesFilter = p.imageURLs.isEmpty
            }
            guard matchesFilter else { return false }
            guard !q.isEmpty else { return true }
            return p.name.lowercased().contains(q)
                || (p.garmentCategory?.label.lowercased().contains(q) ?? false)
                || p.description.lowercased().contains(q)
        }
    }

    /// Reordering only makes sense on the full, unfiltered list.
    private var canReorder: Bool { filter == .all && search.isEmpty && catalog.products.count > 1 }

    private func count(_ f: Filter) -> Int {
        switch f {
        case .all: return catalog.products.count
        case .inStock: return catalog.products.filter { !$0.isOutOfStock }.count
        case .soldOut: return catalog.products.filter(\.isOutOfStock).count
        case .sale: return catalog.products.filter(\.onSale).count
        case .noPhoto: return catalog.products.filter { $0.imageURLs.isEmpty }.count
        }
    }

    var body: some View {
        NavigationStack(path: $path) {
            List {
                Section {
                    filterChips
                        .listRowInsets(EdgeInsets(top: 4, leading: 16, bottom: 4, trailing: 16))
                        .listRowBackground(Color.clear)
                    if let message = catalog.errorMessage {
                        NoticeBanner(message: message)
                            .listRowBackground(Color.clear)
                            .listRowInsets(EdgeInsets(top: 4, leading: 16, bottom: 4, trailing: 16))
                    }
                }

                Section {
                    ForEach(visible) { product in
                        NavigationLink(value: product.id) {
                            PostingRow(product: product, isBusy: catalog.busyIDs.contains(product.id))
                        }
                        .listRowBackground(Color.white)
                        .swipeActions(edge: .trailing, allowsFullSwipe: false) {
                            Button(role: .destructive) {
                                pendingDelete = product
                            } label: {
                                Label("Delete", systemImage: "trash")
                            }
                        }
                        .swipeActions(edge: .leading, allowsFullSwipe: true) {
                            if product.isOutOfStock {
                                Button {
                                    Task { await catalog.setSoldOut(false, for: product, api: api) }
                                } label: {
                                    Label("In stock", systemImage: "checkmark.circle")
                                }
                                .tint(.green)
                            } else {
                                Button {
                                    Task { await catalog.setSoldOut(true, for: product, api: api) }
                                } label: {
                                    Label("Sold out", systemImage: "xmark.circle")
                                }
                                .tint(.numeraGold)
                            }
                        }
                        .contextMenu {
                            Button {
                                path.append(product.id)
                            } label: { Label("Edit", systemImage: "pencil") }
                            Button {
                                Task { await catalog.setSoldOut(!product.isOutOfStock, for: product, api: api) }
                            } label: {
                                Label(product.isOutOfStock ? "Mark in stock" : "Mark sold out",
                                      systemImage: product.isOutOfStock ? "checkmark.circle" : "xmark.circle")
                            }
                            Button {
                                UIApplication.shared.open(Config.productURL(id: product.id))
                            } label: { Label("Open on website", systemImage: "safari") }
                            Button {
                                Task { await catalog.setListed(!product.listed, for: product, api: api) }
                            } label: {
                                Label(product.listed ? "Hide from website" : "Show on website",
                                      systemImage: product.listed ? "eye.slash" : "eye")
                            }
                            Button(role: .destructive) {
                                pendingDelete = product
                            } label: { Label("Delete", systemImage: "trash") }
                        }
                    }
                    .onMove(perform: canReorder ? { source, destination in
                        Task { await catalog.move(from: source, to: destination, api: api) }
                    } : nil)
                } header: {
                    if !visible.isEmpty {
                        Text(isReordering ? "Drag to set the website order" : "Swipe right to change stock · left to delete")
                            .font(.caption)
                            .textCase(nil)
                            .foregroundStyle(Color.numeraEmerald.opacity(0.6))
                    }
                }
            }
            .listStyle(.insetGrouped)
            .environment(\.editMode, .constant(isReordering ? .active : .inactive))
            .overlay { emptyState }
            .searchable(text: $search, prompt: "Search postings")
            .refreshable { await catalog.load(api: api, force: true) }
            .numeraBackground()
            .navigationTitle("Postings")
            .toolbar { toolbar }
            .navigationDestination(for: String.self) { id in
                ProductEditView(productID: id)
            }
            .confirmationDialog(
                "Delete \"\(pendingDelete?.name ?? "")\"?",
                isPresented: Binding(get: { pendingDelete != nil }, set: { if !$0 { pendingDelete = nil } }),
                titleVisibility: .visible,
                presenting: pendingDelete
            ) { product in
                Button("Delete permanently", role: .destructive) {
                    Task { _ = await catalog.delete(product, api: api) }
                }
            } message: { _ in
                Text("It disappears from the website and its photos are removed. This can't be undone. To hide it for now, mark it sold out instead.")
            }
            .confirmationDialog("Sign out of Numera Studio?", isPresented: $confirmSignOut, titleVisibility: .visible) {
                Button("Sign out", role: .destructive) { auth.signOut() }
            }
            .onChange(of: canReorder) { _, can in if !can { isReordering = false } }
        }
        .task(id: tabs.selection) {
            if tabs.selection == .postings { await catalog.load(api: api, force: catalog.hasLoaded) }
        }
    }

    // MARK: Pieces

    private var filterChips: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(Filter.allCases) { f in
                    let n = count(f)
                    if f == .all || f == filter || n > 0 {
                        SizeChip(label: "\(f.rawValue) \(n)", isOn: filter == f) { filter = f }
                    }
                }
            }
            .padding(.vertical, 4)
        }
    }

    @ViewBuilder
    private var emptyState: some View {
        if !catalog.hasLoaded && catalog.isLoading {
            ProgressView("Loading postings...")
                .tint(.numeraGold)
                .foregroundStyle(Color.numeraEmerald)
        } else if catalog.hasLoaded && visible.isEmpty {
            ContentUnavailableView {
                Label(catalog.products.isEmpty ? "No postings yet" : "Nothing matches", systemImage: "hanger")
            } description: {
                Text(catalog.products.isEmpty ? "Photograph a piece to put it on the website." : "Try another filter or search.")
            } actions: {
                if catalog.products.isEmpty {
                    Button("Post a new piece") { tabs.selection = .studio }
                        .buttonStyle(NumeraSecondaryButtonStyle())
                        .frame(maxWidth: 240)
                }
            }
        }
    }

    @ToolbarContentBuilder
    private var toolbar: some ToolbarContent {
        ToolbarItem(placement: .topBarLeading) {
            Menu {
                if let email = auth.session?.email { Text(email) }
                Button("Open website") { UIApplication.shared.open(Config.siteURL) }
                Button("Sign out", role: .destructive) { confirmSignOut = true }
            } label: {
                Image(systemName: "person.crop.circle").foregroundStyle(Color.numeraEmerald)
            }
        }
        ToolbarItemGroup(placement: .topBarTrailing) {
            if canReorder || isReordering {
                Button(isReordering ? "Done" : "Reorder") { isReordering.toggle() }
                    .foregroundStyle(Color.numeraEmerald)
            }
            Button {
                tabs.selection = .studio
            } label: {
                Image(systemName: "plus.circle.fill").font(.title3)
            }
            .tint(.numeraGold)
            .accessibilityLabel("Post a new piece")
        }
    }
}

/// One posting in the list: photo, name, price and stock at a glance.
struct PostingRow: View {
    let product: Product
    var isBusy = false

    var body: some View {
        HStack(spacing: 12) {
            ProductThumb(url: product.cover)
                .frame(width: 58, height: 76)
                .overlay(alignment: .topLeading) {
                    if product.featured {
                        Image(systemName: "star.fill")
                            .font(.system(size: 9, weight: .bold))
                            .foregroundStyle(Color.numeraIvory)
                            .padding(4)
                            .background(Circle().fill(Color.numeraGold))
                            .padding(3)
                    }
                }

            VStack(alignment: .leading, spacing: 4) {
                Text(product.name.isEmpty ? "Untitled piece" : product.name)
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(Color.numeraEmerald)
                    .lineLimit(2)
                HStack(spacing: 6) {
                    Text(Rupees.format(product.price))
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(Color.numeraEmerald)
                    if product.onSale, let original = product.originalPrice {
                        Text(Rupees.format(original))
                            .font(.caption)
                            .strikethrough()
                            .foregroundStyle(Color.numeraEmerald.opacity(0.5))
                    }
                    Text(product.garmentCategory?.label ?? product.category)
                        .font(.caption)
                        .foregroundStyle(Color.numeraEmerald.opacity(0.55))
                }
                HStack(spacing: 6) {
                    if !product.listed { Badge(text: "Hidden", color: .gray) }
                    StockBadge(product: product)
                }
            }
            Spacer(minLength: 0)
            if isBusy { ProgressView().tint(.numeraGold) }
        }
        .padding(.vertical, 4)
        .opacity(product.isOutOfStock ? 0.75 : 1)
    }

}

struct Badge: View {
    let text: String
    let color: Color

    var body: some View {
        Text(text)
            .font(.caption2.weight(.bold))
            .foregroundStyle(color)
            .padding(.horizontal, 7)
            .padding(.vertical, 3)
            .background(Capsule().fill(color.opacity(0.12)))
    }
}

/// Product photo with a calm placeholder when there is none.
struct ProductThumb: View {
    let url: URL?

    var body: some View {
        Group {
            if let url {
                AsyncImage(url: url) { phase in
                    if let image = phase.image {
                        image.resizable().scaledToFill()
                    } else if phase.error != nil {
                        placeholder(icon: "exclamationmark.triangle")
                    } else {
                        Color.numeraEmeraldSoft.overlay(ProgressView().controlSize(.small).tint(.numeraGold))
                    }
                }
            } else {
                placeholder(icon: "photo")
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
    }

    private func placeholder(icon: String) -> some View {
        Color.numeraEmeraldSoft.overlay(Image(systemName: icon).foregroundStyle(Color.numeraGold))
    }
}
