import CommonCrypto
import UIKit
import WebKit

/// Shows CineFile.html from a fixed address inside the app, so projects stay put when the page is updated.
final class WebController: UIViewController {
    private static let address = URL(string: "cinefile://app/")!
    private let versions = Versions()
    private var web: WKWebView!
    private var saving: [ObjectIdentifier: URL] = [:]

    /// What the page can ask the app to do
    private static let bridge = """
    (() => { const ask = (what, data) => window.webkit.messageHandlers.cinefile.postMessage({ what, ...data });
      window.cinefileApp = { kind: 'ios', shell: 'SHELL', update: () => ask('update'), ready: () => ask('ready'), print: o => ask('print', { wide: !!(o && o.wide), name: String(o && o.name || 'CineFile') }), derive: (secret, salt, iterations) => ask('derive', { secret, salt, iterations }) }; })();
    """

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        let setup = WKWebViewConfiguration()
        setup.setURLSchemeHandler(self, forURLScheme: "cinefile")
        setup.allowsInlineMediaPlayback = true
        setup.userContentController.addUserScript(WKUserScript(source: Self.bridge.replacingOccurrences(of: "SHELL", with: versions.shell), injectionTime: .atDocumentStart, forMainFrameOnly: true))
        setup.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "cinefile")
        web = WKWebView(frame: view.bounds, configuration: setup)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.isOpaque = false
        web.backgroundColor = .systemBackground
        web.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(web)
        NSLayoutConstraint.activate([
            web.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            web.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            web.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            web.trailingAnchor.constraint(equalTo: view.trailingAnchor)
        ])
        web.load(URLRequest(url: Self.address))
    }

    private func printPage(wide: Bool, name: String) {
        let info = UIPrintInfo(dictionary: nil)
        info.outputType = .general
        info.jobName = name
        info.orientation = wide ? .landscape : .portrait
        let printer = UIPrintInteractionController.shared
        printer.printInfo = info
        printer.printFormatter = web.viewPrintFormatter()
        if traitCollection.userInterfaceIdiom == .pad {
            printer.present(from: CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1), in: view, animated: true, completionHandler: nil)
        } else {
            printer.present(animated: true, completionHandler: nil)
        }
    }

    /// The same password scrambling as in the browser
    nonisolated static func derive(secret: String, salt: String, iterations: Int) -> String? {
        guard salt.count % 2 == 0, (1...5_000_000).contains(iterations) else { return nil }
        var bytes: [UInt8] = []
        var i = salt.startIndex
        while i < salt.endIndex {
            let j = salt.index(i, offsetBy: 2)
            guard let b = UInt8(salt[i..<j], radix: 16) else { return nil }
            bytes.append(b)
            i = j
        }
        let password = Array(secret.utf8).map { Int8(bitPattern: $0) }
        var out = [UInt8](repeating: 0, count: 32)
        let done = CCKeyDerivationPBKDF(CCPBKDFAlgorithm(kCCPBKDF2), password, password.count, bytes, bytes.count, CCPseudoRandomAlgorithm(kCCPRFHmacAlgSHA256), UInt32(iterations), &out, out.count)
        return done == kCCSuccess ? out.map { String(format: "%02x", $0) }.joined() : nil
    }
}

extension WebController: WKURLSchemeHandler {
    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return }
        let found = url.path.isEmpty || url.path == "/"
        let body = found ? versions.page() : Data()
        let head = ["Content-Type": "text/html; charset=utf-8", "Content-Length": String(body.count), "Cache-Control": "no-store"]
        if let response = HTTPURLResponse(url: url, statusCode: found ? 200 : 404, httpVersion: "HTTP/1.1", headerFields: head) { task.didReceive(response) }
        task.didReceive(body)
        task.didFinish()
    }
    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

extension WebController: WKScriptMessageHandlerWithReply {
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, message.frameInfo.securityOrigin.protocol == "cinefile", let body = message.body as? [String: Any], let what = body["what"] as? String else { return replyHandler(nil, "Not allowed") }
        switch what {
        case "ready":
            versions.ready()
            replyHandler(true, nil)
        case "print":
            printPage(wide: body["wide"] as? Bool ?? true, name: body["name"] as? String ?? "CineFile")
            replyHandler(true, nil)
        case "derive":
            let secret = body["secret"] as? String ?? "", salt = body["salt"] as? String ?? "", turns = body["iterations"] as? Int ?? 0
            Task {
                let key = await Task.detached { WebController.derive(secret: secret, salt: salt, iterations: turns) }.value
                if let key { replyHandler(key, nil) } else { replyHandler(nil, "That didn't work") }
            }
        case "update":
            Task {
                do {
                    let changed = try await versions.update()
                    replyHandler(changed, nil)
                    if changed { web.load(URLRequest(url: Self.address)) }
                } catch { replyHandler(nil, error.localizedDescription) }
            }
        default:
            replyHandler(nil, "Unknown")
        }
    }
}

extension WebController: WKNavigationDelegate, WKUIDelegate {
    private static let outside: Set<String> = ["http", "https", "mailto", "tel", "webcal"]

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if action.shouldPerformDownload { return decisionHandler(.download) }
        guard let url = action.request.url, let scheme = url.scheme?.lowercased(), action.targetFrame?.isMainFrame == true, webView === web, scheme != "cinefile" else { return decisionHandler(.allow) }
        if Self.outside.contains(scheme) { UIApplication.shared.open(url) }
        decisionHandler(.cancel)
    }
    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { download.delegate = self }
    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) { download.delegate = self }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { webView.reload() }

    /// Links that open a new window: websites go to Safari, files made by CineFile open on top
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        guard let url = action.request.url, let scheme = url.scheme?.lowercased() else { return nil }
        if Self.outside.contains(scheme) { UIApplication.shared.open(url); return nil }
        guard scheme == "blob" else { return nil }
        let page = WKWebView(frame: .zero, configuration: configuration)
        let screen = UIViewController()
        screen.view = page
        screen.navigationItem.rightBarButtonItem = UIBarButtonItem(systemItem: .done, primaryAction: UIAction { [weak self] _ in self?.dismiss(animated: true) })
        present(UINavigationController(rootViewController: screen), animated: true)
        return page
    }
}

extension WebController: WKDownloadDelegate {
    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let file = folder.appendingPathComponent((suggestedFilename as NSString).lastPathComponent)
        saving[ObjectIdentifier(download)] = file
        completionHandler(file)
    }
    func downloadDidFinish(_ download: WKDownload) {
        guard let file = saving.removeValue(forKey: ObjectIdentifier(download)) else { return }
        let share = UIActivityViewController(activityItems: [file], applicationActivities: nil)
        share.popoverPresentationController?.sourceView = view
        share.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
        share.popoverPresentationController?.permittedArrowDirections = []
        (presentedViewController ?? self).present(share, animated: true)
    }
    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) { saving.removeValue(forKey: ObjectIdentifier(download)) }
}
