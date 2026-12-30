import SwiftUI

@main
struct CineFileApp: App {
    var body: some Scene {
        WindowGroup { WebScreen().ignoresSafeArea() }
    }
}

struct WebScreen: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> WebController { WebController() }
    func updateUIViewController(_ controller: WebController, context: Context) {}
}
