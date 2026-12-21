import SwiftUI

struct PublishedView: View {
    let productID: String

    @EnvironmentObject private var flow: StudioFlow
    @EnvironmentObject private var tabs: AppTabs
    @Environment(\.openURL) private var openURL

    private var productURL: URL { Config.productURL(id: productID) }

    var body: some View {
        ScrollView {
            VStack(spacing: 22) {
                ZStack {
                    Circle().fill(Color.numeraEmerald).frame(width: 96, height: 96)
                    Circle().stroke(Color.numeraGold, lineWidth: 1.5).frame(width: 86, height: 86)
                    Image(systemName: "checkmark")
                        .font(.system(size: 38, weight: .semibold))
                        .foregroundStyle(Color.numeraGold)
                }
                .padding(.top, 40)

                VStack(spacing: 8) {
                    Text("It's live!")
                        .font(.numeraTitle(32))
                        .foregroundStyle(Color.numeraEmerald)
                    Text("Your piece is now on numeraboutique.in")
                        .font(.subheadline)
                        .foregroundStyle(Color.numeraEmerald.opacity(0.7))
                }

                NumeraCard(title: "Product link") {
                    Text(productURL.absoluteString)
                        .font(.callout.monospaced())
                        .foregroundStyle(Color.numeraEmerald)
                        .textSelection(.enabled)
                        .lineLimit(2)
                        .minimumScaleFactor(0.8)

                    HStack(spacing: 10) {
                        Button {
                            openURL(productURL)
                        } label: {
                            Label("Open", systemImage: "safari")
                        }
                        .buttonStyle(NumeraSecondaryButtonStyle())

                        ShareLink(item: productURL,
                                  subject: Text("New at Numera"),
                                  message: Text("New at Numera boutique, Batla House")) {
                            Label("Share", systemImage: "square.and.arrow.up")
                        }
                        .buttonStyle(NumeraSecondaryButtonStyle())
                    }
                }

                Button {
                    flow.reset()
                } label: {
                    Label("Photograph another piece", systemImage: "camera")
                }
                .buttonStyle(NumeraPrimaryButtonStyle())

                Button {
                    flow.reset()
                    tabs.selection = .postings
                } label: {
                    Label("See all postings", systemImage: "square.grid.2x2")
                }
                .buttonStyle(NumeraSecondaryButtonStyle())
            }
            .padding(.horizontal, 18)
            .padding(.bottom, 32)
        }
        .numeraBackground()
        .navigationTitle("Published")
        .navigationBarTitleDisplayMode(.inline)
        .navigationBarBackButtonHidden(true)
    }
}
