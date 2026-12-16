import Foundation

/// Static configuration for Numera Studio.
/// The Supabase key below is the *publishable* client key (already shipped in the public website bundle).
enum Config {
    static let apiBase = URL(string: "https://numera-w3lb.onrender.com/api")!
    static let supabaseURL = URL(string: "https://bdpbomurhaaoklzkuuqs.supabase.co")!
    static let supabaseKey = "sb_publishable_eo7IqXuZiGftgbX3-06TZg_VdqtAwpa"
    static let siteURL = URL(string: "https://numeraboutique.in")!

    /// Render's free tier can take ~50 s to wake up.
    static let requestTimeout: TimeInterval = 90
    /// Show the "Waking up the server..." hint when a call takes longer than this.
    static let slowCallThreshold: TimeInterval = 5

    /// Polling for generation jobs.
    static let pollInterval: TimeInterval = 3
    static let pollMaxDuration: TimeInterval = 4 * 60

    /// Image preparation before upload.
    static let maxImageEdge: CGFloat = 2048
    static let jpegQuality: CGFloat = 0.85

    static func productURL(id: String) -> URL {
        siteURL.appendingPathComponent("p").appendingPathComponent(id)
    }
}
