import ExpoModulesCore
import Foundation
import UIKit

struct BackupGoogleRequest: Record {
  @Field var id: String = ""
  @Field var method: String = ""
  @Field var url: String = ""
  @Field var token: String? = nil
  @Field var body: String? = nil
  @Field var contentType: String? = nil
  @Field var maximumBytes: Int = 0
  @Field var uploadLength: Double? = nil
  @Field var epoch: Double = -1
}

public final class TanikBackupGoogleModule: Module {
  public func definition() -> ModuleDefinition {
    Name("TanikBackupGoogle")
    Function("facts") { BackupGoogleSession.shared.facts() }
    Function("epoch") { Double(BackupGoogleSession.shared.epoch) }
    Function("cancelAttempt") { (nonce: String) in BackupGoogleSession.shared.cancelAttempt(nonce) }
    Function("currentAccount") { BackupGoogleSession.shared.currentAccount() }
    Function("invalidate") { (epoch: Double) in
      guard epoch.isFinite, epoch >= 0, epoch < 9_007_199_254_740_992, epoch.rounded() == epoch else { return false }
      return BackupGoogleSession.shared.invalidate(expected: UInt64(epoch))
    }
    Function("cancel") { (id: String) in BackupGoogleHttp.shared.cancel(id) }
    AsyncFunction("authenticate") { (nonce: String, audience: String, promise: Promise) in
      DispatchQueue.main.async {
        guard let presenter = self.appContext?.utilities?.currentViewController() else { self.unavailable(promise); return }
        BackupGoogleSession.shared.authenticate(nonce: nonce, audience: audience, presenter: presenter) { result in
          switch result { case .success(let value): promise.resolve(value); case .failure: self.unavailable(promise) }
        }
      }
    }
    AsyncFunction("authorize") { (accountId: String, interactive: Bool, promise: Promise) in
      DispatchQueue.main.async {
        BackupGoogleSession.shared.authorize(expected: accountId, interactive: interactive, presenter: interactive ? self.appContext?.utilities?.currentViewController() : nil) { promise.resolve($0) }
      }
    }
    AsyncFunction("signOut") { (accountId: String, promise: Promise) in
      DispatchQueue.main.async { do { try BackupGoogleSession.shared.signOut(expected: accountId); promise.resolve(nil) } catch { self.unavailable(promise) } }
    }
    AsyncFunction("revokeAccess") { (accountId: String, promise: Promise) in
      DispatchQueue.main.async { BackupGoogleSession.shared.revoke(expected: accountId) { if $0 { promise.resolve(nil) } else { self.unavailable(promise) } } }
    }
    AsyncFunction("request") { (input: BackupGoogleRequest, promise: Promise) in
      DispatchQueue.main.async {
        do { try BackupGoogleSession.shared.window() } catch { self.unavailable(promise); return }
        guard input.epoch.isFinite, input.epoch >= 0, input.epoch < 9_007_199_254_740_992, input.epoch.rounded() == input.epoch,
          input.epoch == Double(BackupGoogleSession.shared.epoch) else { self.unavailable(promise); return }
        let operation = UInt64(input.epoch)
        BackupGoogleHttp.shared.request(input, current: { BackupGoogleSession.shared.isCurrent(operation) }) { result in
          if let result = result { promise.resolve(result) } else { self.unavailable(promise) }
        }
      }
    }
    AsyncFunction("verifyRSA") { (key: String, data: String, signature: String, promise: Promise) in
      DispatchQueue.main.async {
        do { try BackupGoogleSession.shared.window() } catch { self.unavailable(promise); return }
        promise.resolve(BackupGoogleHttp.verifyRSA(key, data, signature))
      }
    }
  }
  private func unavailable(_ promise: Promise) { promise.reject("E_NATIVE_GOOGLE", "Native Google unavailable or uncertain") }
}

public final class TanikBackupGoogleAppDelegate: ExpoAppDelegateSubscriber {
  public func application(_ app: UIApplication, open url: URL, options: [UIApplication.OpenURLOptionsKey: Any] = [:]) -> Bool {
    BackupGoogleSession.shared.handles(url)
  }
}
