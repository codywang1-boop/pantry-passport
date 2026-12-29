import Foundation
import StoreKit
import UIKit

/// Pantry Passport Premium: an auto-renewing App Store subscription, the iPhone version of BillingManager.kt.
///
/// App Store Connect must have an auto-renewable subscription with the ID below (1 month) and, for the free
/// trial, an introductory offer of the type "Free". Price, trial length and who may still get the trial are
/// read from the App Store, never hard-coded.
@available(iOS 15.0, *)
final class PremiumStore {
    static let productID = "pantry_premium"

    private let onChange: ([String: Any]) -> Void
    private var product: Product?
    private var trialDays = 0
    private var premium = false
    private var pending = false
    private var updates: Task<Void, Never>?

    init(onChange: @escaping ([String: Any]) -> Void) {
        self.onChange = onChange
    }

    deinit { updates?.cancel() }

    func start() {
        // Renewals, Ask to Buy approvals, other devices, refunds.
        updates = Task { @MainActor [weak self] in
            for await result in StoreKit.Transaction.updates {
                if case .verified(let transaction) = result { await transaction.finish() }
                await self?.reload()
            }
        }
        refresh()
    }

    func refresh() {
        Task { @MainActor in await self.reload() }
    }

    func buy() {
        Task { @MainActor in
            if self.product == nil { await self.reload() }
            guard let product = self.product else { return } // reload() already set the message
            do {
                switch try await product.purchase() {
                case .success(.verified(let transaction)):
                    await transaction.finish()
                    self.pending = false
                    await self.reload()
                case .success(.unverified):
                    self.publish("Apple couldn’t confirm this subscription. Please try again.")
                case .pending:
                    self.pending = true
                    self.publish("")
                case .userCancelled:
                    self.publish("")
                @unknown default:
                    self.publish("")
                }
            } catch {
                self.publish("The purchase didn’t go through. Please try again.")
            }
        }
    }

    func restore() {
        Task { @MainActor in
            do {
                try await AppStore.sync()
                await self.reload()
                if !self.premium { self.publish("No active subscription found for this Apple Account.") }
            } catch {
                self.publish("Restore was cancelled or couldn’t reach the App Store.")
            }
        }
    }

    /// Apple's own "Manage subscription" window.
    func manage() {
        Task { @MainActor in
            let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
            guard let scene = scenes.first(where: { $0.activationState == .foregroundActive }) ?? scenes.first else { return }
            try? await AppStore.showManageSubscriptions(in: scene)
            await self.reload()
        }
    }

    @MainActor private func reload() async {
        // Expired and refunded subscriptions are not in currentEntitlements. It also works offline.
        var active = false
        for await result in StoreKit.Transaction.currentEntitlements {
            if case .verified(let transaction) = result,
               transaction.productID == Self.productID, transaction.revocationDate == nil {
                active = true
            }
        }
        premium = active
        if active { pending = false }
        var text = ""
        if product == nil {
            do {
                product = try await Product.products(for: [Self.productID]).first
                if product == nil && !active { text = "Premium isn’t available yet. Please try again later." }
            } catch {
                if !active { text = "Can’t reach the App Store right now. Check your connection and try again." }
            }
        }
        trialDays = 0
        if let plan = product?.subscription, let offer = plan.introductoryOffer, offer.paymentMode == .freeTrial,
           await plan.isEligibleForIntroOffer {
            trialDays = Self.days(offer.period) * offer.periodCount
        }
        publish(text)
    }

    private static func days(_ period: Product.SubscriptionPeriod) -> Int {
        switch period.unit {
        case .day: return period.value
        case .week: return period.value * 7
        case .month: return period.value * 30
        case .year: return period.value * 365
        @unknown default: return 0
        }
    }

    @MainActor private func publish(_ text: String) {
        var state: [String: Any] = [
            "ready": product != nil, "available": true, "premium": premium,
            "pending": pending, "trialDays": trialDays, "message": text
        ]
        if let product = product { state["price"] = product.displayPrice }
        onChange(state)
    }
}
