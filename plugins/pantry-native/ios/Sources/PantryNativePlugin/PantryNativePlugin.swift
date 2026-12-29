import AVFoundation
import Capacitor
import Foundation
import UIKit

/// The iPhone versions of what the Android app does in Kotlin (MainActivity, BillingManager):
/// the Premium subscription, plus the camera permission and the clipboard. www/ios-bridge.js calls these.
@objc(PantryNativePlugin)
public class PantryNativePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "PantryNativePlugin"
    public let jsName = "PantryNativeIOS"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "cameraState", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "copyText", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "billingRefresh", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "billingBuy", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "billingRestore", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "manageSubscription", returnType: CAPPluginReturnPromise)
    ]

    private var premiumStore: Any? // PremiumStore, iOS 15 and newer

    override public func load() {
        if #available(iOS 15.0, *) {
            DispatchQueue.main.async { [weak self] in
                let store = PremiumStore { state in
                    self?.notifyListeners("billing", data: state, retainUntilConsumed: true)
                }
                self?.premiumStore = store
                store.start()
            }
        }
    }

    /// "blocked" means iOS would open a black camera, so the page explains how to turn it on instead.
    @objc func cameraState(_ call: CAPPluginCall) {
        let state: String
        switch AVCaptureDevice.authorizationStatus(for: .video) {
        case .authorized: state = "granted"
        case .notDetermined: state = "ask"
        default: state = "blocked"
        }
        call.resolve(["camera": state])
    }

    @objc func copyText(_ call: CAPPluginCall) {
        let text = call.getString("text") ?? ""
        DispatchQueue.main.async {
            UIPasteboard.general.string = text
            call.resolve()
        }
    }

    // MARK: - Premium

    private func withStore(_ call: CAPPluginCall, _ action: @escaping (Any) -> Void) {
        DispatchQueue.main.async {
            if let store = self.premiumStore {
                action(store)
            } else {
                self.notifyListeners("billing", data: [
                    "ready": false, "available": false, "premium": false, "pending": false, "trialDays": 0,
                    "message": "Premium needs iOS 15 or newer."
                ])
            }
            call.resolve()
        }
    }

    @objc func billingRefresh(_ call: CAPPluginCall) {
        withStore(call) { store in
            if #available(iOS 15.0, *) { (store as? PremiumStore)?.refresh() }
        }
    }

    @objc func billingBuy(_ call: CAPPluginCall) {
        withStore(call) { store in
            if #available(iOS 15.0, *) { (store as? PremiumStore)?.buy() }
        }
    }

    @objc func billingRestore(_ call: CAPPluginCall) {
        withStore(call) { store in
            if #available(iOS 15.0, *) { (store as? PremiumStore)?.restore() }
        }
    }

    @objc func manageSubscription(_ call: CAPPluginCall) {
        withStore(call) { store in
            if #available(iOS 15.0, *) { (store as? PremiumStore)?.manage() }
        }
    }
}
