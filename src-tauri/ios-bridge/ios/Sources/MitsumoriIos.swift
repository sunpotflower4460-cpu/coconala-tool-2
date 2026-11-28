import StoreKit
import Tauri
import UIKit
import WebKit

private let fullVersionID = "com.mitsumoridesk.ios.full"

private struct StoreArgs: Decodable {
    enum Action: String, Decodable {
        case status, offer, purchase, restore
    }

    let action: Action
}

private struct StoreState: Encodable {
    let unlocked: Bool
    var price: String? = nil
    var outcome: String? = nil
}

private struct ShareArgs: Decodable {
    let filename: String
}

private final class A4Renderer: UIPrintPageRenderer {
    override var paperRect: CGRect {
        CGRect(x: 0, y: 0, width: 210 * 72 / 25.4, height: 297 * 72 / 25.4)
    }

    override var printableRect: CGRect {
        paperRect.insetBy(dx: 36, dy: 36)
    }
}

final class MitsumoriIos: Plugin {
    private weak var webView: WKWebView?
    private var transactionUpdates: Task<Void, Never>?

    override func load(webview: WKWebView) {
        self.webView = webview
        transactionUpdates?.cancel()
        transactionUpdates = Task {
            for await update in Transaction.updates {
                if case .verified(let transaction) = update, transaction.productID == fullVersionID {
                    await transaction.finish()
                }
            }
        }
    }

    deinit {
        transactionUpdates?.cancel()
    }

    private func unlocked() async -> Bool {
        for await result in Transaction.currentEntitlements {
            if case .verified(let transaction) = result,
                transaction.productID == fullVersionID,
                transaction.revocationDate == nil
            {
                return true
            }
        }
        return false
    }

    @objc func store(_ invoke: Invoke) {
        Task { @MainActor in
            do {
                let action = try invoke.parseArgs(StoreArgs.self).action
                switch action {
                case .status:
                    invoke.resolve(StoreState(unlocked: await unlocked()))
                case .restore:
                    try await AppStore.sync()
                    invoke.resolve(StoreState(unlocked: await unlocked()))
                case .offer, .purchase:
                    if await unlocked() {
                        invoke.resolve(StoreState(unlocked: true))
                        return
                    }
                    guard let product = try await Product.products(for: [fullVersionID]).first,
                        product.type == .nonConsumable
                    else {
                        invoke.reject("買い切り商品を読み込めませんでした。")
                        return
                    }
                    if action == .offer {
                        invoke.resolve(StoreState(unlocked: false, price: product.displayPrice))
                        return
                    }
                    switch try await product.purchase() {
                    case .success(.verified(let transaction)):
                        guard transaction.productID == fullVersionID, transaction.revocationDate == nil else {
                            invoke.reject("購入を確認できませんでした。")
                            return
                        }
                        await transaction.finish()
                        invoke.resolve(StoreState(unlocked: true))
                    case .success(.unverified):
                        invoke.reject("購入を確認できませんでした。")
                    case .pending:
                        invoke.resolve(StoreState(unlocked: false, outcome: "pending"))
                    case .userCancelled:
                        invoke.resolve(StoreState(unlocked: false, outcome: "cancelled"))
                    @unknown default:
                        invoke.reject("購入結果を確認できませんでした。")
                    }
                }
            } catch {
                invoke.reject("App Storeとの通信に失敗しました。接続を確認して再度お試しください。")
            }
        }
    }

    @objc func sharePdf(_ invoke: Invoke) {
        Task { @MainActor in
            guard let webView, let controller = manager.viewController,
                controller.presentedViewController == nil
            else {
                invoke.reject("共有画面を開けませんでした。")
                return
            }

            let filename = (try? invoke.parseArgs(ShareArgs.self).filename) ?? ""
            guard filename.range(of: #"^[A-Za-z0-9_-]{1,80}\.pdf$"#, options: .regularExpression) != nil else {
                invoke.reject("PDFのファイル名を作成できませんでした。")
                return
            }

            let renderer = A4Renderer()
            renderer.addPrintFormatter(webView.viewPrintFormatter(), startingAtPageAt: 0)
            let pageCount = renderer.numberOfPages
            guard pageCount > 0 else {
                invoke.reject("PDFに変換するページが見つかりませんでした。")
                return
            }
            renderer.prepare(forDrawingPages: NSRange(location: 0, length: pageCount))

            let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
            let file = directory.appendingPathComponent(filename)
            do {
                try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
                let pdf = UIGraphicsPDFRenderer(bounds: renderer.paperRect)
                try pdf.writePDF(to: file) { context in
                    for page in 0..<pageCount {
                        context.beginPage()
                        renderer.drawPage(at: page, in: renderer.paperRect)
                    }
                }
            } catch {
                try? FileManager.default.removeItem(at: directory)
                invoke.reject("PDFを作成できませんでした。")
                return
            }

            let activity = UIActivityViewController(activityItems: [file], applicationActivities: nil)
            activity.popoverPresentationController?.sourceView = webView
            activity.popoverPresentationController?.sourceRect = CGRect(
                x: webView.bounds.midX, y: webView.bounds.midY, width: 1, height: 1)
            activity.completionWithItemsHandler = { _, _, _, error in
                try? FileManager.default.removeItem(at: directory)
                if error == nil {
                    invoke.resolve()
                } else {
                    invoke.reject("PDFを共有できませんでした。")
                }
            }
            controller.present(activity, animated: true)
        }
    }
}

@_cdecl("init_plugin_mitsumori_ios")
func initPlugin() -> Plugin {
    MitsumoriIos()
}
