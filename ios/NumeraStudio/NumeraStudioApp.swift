import SwiftUI

@main
struct NumeraStudioApp: App {
    @StateObject private var auth: AuthStore
    @StateObject private var api: APIClient

    init() {
        let auth = AuthStore()
        _auth = StateObject(wrappedValue: auth)
        _api = StateObject(wrappedValue: APIClient(auth: auth))
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(auth)
                .environmentObject(api)
                .tint(.numeraGold)
        }
    }
}
