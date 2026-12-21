import SwiftUI

struct RootView: View {
    @EnvironmentObject private var auth: AuthStore
    @EnvironmentObject private var api: APIClient

    var body: some View {
        ZStack(alignment: .top) {
            if auth.isSignedIn {
                SignedInView()
                    .transition(.opacity)
            } else {
                LoginView()
                    .transition(.opacity)
            }

            if api.isWakingServer {
                WakingBanner()
                    .transition(.move(edge: .top).combined(with: .opacity))
                    .padding(.top, 4)
            }
        }
        .animation(.easeInOut(duration: 0.25), value: auth.isSignedIn)
        .animation(.easeInOut(duration: 0.25), value: api.isWakingServer)
    }
}

struct WakingBanner: View {
    var body: some View {
        HStack(spacing: 10) {
            ProgressView()
                .tint(.numeraIvory)
            VStack(alignment: .leading, spacing: 2) {
                Text("Waking up the server...")
                    .font(.subheadline.weight(.semibold))
                Text("This can take up to a minute the first time.")
                    .font(.caption)
                    .opacity(0.8)
            }
        }
        .foregroundStyle(Color.numeraIvory)
        .padding(.horizontal, 16)
        .padding(.vertical, 10)
        .background(Capsule().fill(Color.numeraEmerald))
        .overlay(Capsule().stroke(Color.numeraGold, lineWidth: 1))
        .shadow(color: .black.opacity(0.15), radius: 8, y: 4)
    }
}

/// The owner's tabs: postings, inventory, and posting a new piece.
struct SignedInView: View {
    @StateObject private var tabs = AppTabs()
    @StateObject private var catalog = CatalogStore()

    var body: some View {
        TabView(selection: $tabs.selection) {
            ManageView()
                .tabItem { Label("Postings", systemImage: "square.grid.2x2") }
                .tag(AppTab.postings)
            InventoryView()
                .tabItem { Label("Inventory", systemImage: "shippingbox") }
                .tag(AppTab.inventory)
            StudioRootView()
                .tabItem { Label("New piece", systemImage: "camera") }
                .tag(AppTab.studio)
        }
        .tint(.numeraEmerald)
        .environmentObject(tabs)
        .environmentObject(catalog)
    }
}

/// Navigation container for the studio flow.
struct StudioRootView: View {
    @StateObject private var flow = StudioFlow()

    var body: some View {
        NavigationStack(path: $flow.path) {
            CaptureView()
                .navigationDestination(for: StudioRoute.self) { route in
                    switch route {
                    case .truePhotos:
                        TruePhotoView()
                    case .results(let ids):
                        ResultsView(jobIDs: ids)
                    case .publish(let urls):
                        PublishView(imageURLs: urls)
                    case .published(let id):
                        PublishedView(productID: id)
                    }
                }
        }
        .environmentObject(flow)
    }
}
