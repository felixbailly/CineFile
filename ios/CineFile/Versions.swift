import CryptoKit
import Foundation

/// Which CineFile.html to open, and getting a new one. A new version is used only if it arrived whole;
/// if it doesn't open properly twice, the one before it comes back.
@MainActor
final class Versions {
    struct State: Codable {
        var use: String?
        var sha: String?
        var before: String?
        var beforeSha: String?
        var ok = false
        var tries = 0
    }
    struct Info: Decodable {
        let version: String
        let needs: String?
        let sha256: String
    }
    enum Trouble: LocalizedError {
        case notReady, damaged, oldApp
        var errorDescription: String? {
            switch self {
            case .notReady: return "The new version could not be reached."
            case .damaged: return "The file did not arrive whole."
            case .oldApp: return "Update the app itself first."
            }
        }
    }

    private let folder: URL
    private let home: URL?
    let shell: String
    private var current = "0"

    init() {
        folder = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("versions", isDirectory: true)
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        home = (Bundle.main.object(forInfoDictionaryKey: "CineFileHome") as? String).flatMap { URL(string: $0) }
        shell = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "1.0.0"
    }

    private var stateFile: URL { folder.appendingPathComponent("versions.json") }
    private func file(_ version: String) -> URL { folder.appendingPathComponent("CineFile-\(version).html") }
    private func read() -> State {
        guard let data = try? Data(contentsOf: stateFile), let state = try? JSONDecoder().decode(State.self, from: data) else { return State() }
        return state
    }
    private func write(_ state: State) {
        if let data = try? JSONEncoder().encode(state) { try? data.write(to: stateFile, options: .atomic) }
    }

    static func newer(_ a: String, _ b: String) -> Bool {
        let x = a.split(separator: ".").map { Int($0) ?? 0 }, y = b.split(separator: ".").map { Int($0) ?? 0 }
        for i in 0..<3 {
            let p = i < x.count ? x[i] : 0, q = i < y.count ? y[i] : 0
            if p != q { return p > q }
        }
        return false
    }
    static func version(of html: Data) -> String {
        guard let text = String(data: html, encoding: .utf8), let start = text.range(of: "const APP_V = '"), let end = text[start.upperBound...].firstIndex(of: "'") else { return "0" }
        return String(text[start.upperBound..<end])
    }
    static func sha(_ data: Data) -> String { SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined() }

    func page() -> Data {
        let own = Bundle.main.url(forResource: "CineFile", withExtension: "html").flatMap { try? Data(contentsOf: $0) } ?? Data("CineFile is missing.".utf8)
        let ownVersion = Self.version(of: own)
        var state = read()
        if state.use != nil, !state.ok, state.tries >= 2 {
            state = State(use: state.before, sha: state.beforeSha, before: nil, beforeSha: nil, ok: state.before != nil, tries: 0)
            write(state)
        }
        if let use = state.use, Self.newer(use, ownVersion), let html = try? Data(contentsOf: file(use)), Self.sha(html) == state.sha {
            if !state.ok { state.tries += 1; write(state) }
            current = use
            return html
        }
        current = ownVersion
        return own
    }

    func ready() {
        var state = read()
        if state.use != nil, !state.ok { state.ok = true; state.tries = 0; write(state) }
    }

    /// True when a new version is in place and the page should be opened again.
    func update() async throws -> Bool {
        guard let home else { throw Trouble.notReady }
        let info = try JSONDecoder().decode(Info.self, from: try await get("version.json", home))
        guard info.version.range(of: #"^\d+(\.\d+){0,2}$"#, options: .regularExpression) != nil else { throw Trouble.damaged }
        if Self.newer(info.needs ?? "0", shell) { throw Trouble.oldApp }
        guard Self.newer(info.version, current) else { return false }
        let html = try await get("CineFile.html", home)
        guard Self.sha(html) == info.sha256, Self.version(of: html) == info.version else { throw Trouble.damaged }
        let old = read()
        try html.write(to: file(info.version), options: .atomic)
        write(State(use: info.version, sha: info.sha256, before: old.ok ? old.use : old.before, beforeSha: old.ok ? old.sha : old.beforeSha, ok: false, tries: 0))
        return true
    }

    private func get(_ name: String, _ home: URL) async throws -> Data {
        var request = URLRequest(url: home.appendingPathComponent(name), cachePolicy: .reloadIgnoringLocalAndRemoteCacheData)
        request.timeoutInterval = 60
        let (data, response) = try await URLSession.shared.data(for: request)
        guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw Trouble.notReady }
        return data
    }
}
