import SwiftUI

/// Which tab the signed-in owner is on.
enum AppTab: Hashable {
    case postings
    case inventory
    case studio
}

@MainActor
final class AppTabs: ObservableObject {
    @Published var selection: AppTab = .postings
}

/// The shop's postings as the owner manages them in the app.
/// Every change goes to the server first; the list only changes once the server agrees.
@MainActor
final class CatalogStore: ObservableObject {
    @Published private(set) var products: [Product] = []
    @Published private(set) var isLoading = false
    @Published private(set) var hasLoaded = false
    @Published var errorMessage: String?
    /// Ids with a change in flight (stock toggle, delete), to show a spinner on that row.
    @Published private(set) var busyIDs: Set<String> = []

    private var lastLoad: Date?

    func product(id: String) -> Product? { products.first { $0.id == id } }

    func load(api: APIClient, force: Bool = false) async {
        if !force, let lastLoad, Date().timeIntervalSince(lastLoad) < 20 { return }
        guard !isLoading else { return }
        isLoading = true
        defer { isLoading = false }
        do {
            products = try await api.listProducts()
            hasLoaded = true
            lastLoad = Date()
            errorMessage = nil
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    /// Put a saved posting back into the list.
    func replace(_ product: Product) {
        if let i = products.firstIndex(where: { $0.id == product.id }) {
            products[i] = product
        } else {
            products.insert(product, at: 0)
        }
    }

    func delete(_ product: Product, api: APIClient) async -> Bool {
        busyIDs.insert(product.id)
        defer { busyIDs.remove(product.id) }
        do {
            try await api.deleteProduct(id: product.id)
            products.removeAll { $0.id == product.id }
            errorMessage = nil
            return true
        } catch {
            errorMessage = "Couldn't delete \"\(product.name)\": \(error.localizedDescription)"
            return false
        }
    }

    /// Quick stock switch from the list: the whole piece in stock or sold out.
    func setSoldOut(_ soldOut: Bool, for product: Product, api: APIClient) async {
        // Counted pieces follow their counts: sold out = every count to 0; back in stock needs a number.
        if product.isCounted {
            if soldOut {
                let zeros = Dictionary(uniqueKeysWithValues: product.stock.keys.map { ($0, 0) })
                _ = await saveStock(zeros, listed: product.listed, for: product, api: api)
            } else {
                errorMessage = "\"\(product.name)\" is counted. Open it in Inventory and enter how many you have."
            }
            return
        }
        busyIDs.insert(product.id)
        defer { busyIDs.remove(product.id) }
        var update = ProductUpdate(product)
        update.soldOut = soldOut
        // Back in stock means every size is available again.
        if !soldOut { update.soldOutSizes = [] }
        do {
            replace(try await api.updateProduct(id: product.id, update))
            errorMessage = nil
        } catch {
            errorMessage = "Couldn't update \"\(product.name)\": \(error.localizedDescription)"
        }
    }

    /// Show or hide a piece on the website. Hidden pieces stay in the app.
    func setListed(_ listed: Bool, for product: Product, api: APIClient) async {
        var update = ProductUpdate(product)
        update.listed = listed
        await save(update, for: product, api: api)
    }

    /// Save new stock counts (empty = stop counting) and whether the piece shows on the website.
    /// The server sets sold-out from the counts.
    func saveStock(_ stock: [String: Int], listed: Bool, for product: Product, api: APIClient) async -> Bool {
        var update = ProductUpdate(product)
        update.stock = stock
        update.listed = listed
        // While counting, the counts decide what's sold out (the server sets it).
        if !stock.isEmpty { update.soldOut = false }
        return await save(update, for: product, api: api)
    }

    @discardableResult
    private func save(_ update: ProductUpdate, for product: Product, api: APIClient) async -> Bool {
        busyIDs.insert(product.id)
        defer { busyIDs.remove(product.id) }
        do {
            replace(try await api.updateProduct(id: product.id, update))
            errorMessage = nil
            return true
        } catch {
            errorMessage = "Couldn't update \"\(product.name)\": \(error.localizedDescription)"
            return false
        }
    }

    /// Drag-to-reorder. The new order is saved on the website; on failure the old order returns.
    func move(from source: IndexSet, to destination: Int, api: APIClient) async {
        let before = products
        products.move(fromOffsets: source, toOffset: destination)
        do {
            try await api.reorderProducts(ids: products.map(\.id))
            errorMessage = nil
        } catch {
            products = before
            errorMessage = "Couldn't save the new order: \(error.localizedDescription)"
        }
    }
}
