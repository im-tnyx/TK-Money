import Foundation
import UIKit
import GoogleSignIn
import AppAuth

struct BackupGoogleUnavailable: Error {}

/** SDK-owned Keychain session; application-owned refresh-token persistence and automatic sign-in restoration are absent. */
final class BackupGoogleSession {
  static let shared = BackupGoogleSession()
  static let driveScope = "https://www.googleapis.com/auth/drive.appdata"
  private let lock = NSLock()
  private var generation: UInt64 = 0
  private var subject: String?
  private var challenge: String?
  private var cancelled: [String] = []
  private var busy = false
  private var callbackEpoch: UInt64?
  private var observation: NSKeyValueObservation?
  private var foreground = false
  private var notifications: [NSObjectProtocol] = []
  private func locked<T>(_ work: () -> T) -> T { lock.lock(); defer { lock.unlock() }; return work() }
  var epoch: UInt64 { locked { generation } }
  func currentAccount() -> String? { locked { subject } }
  func facts() -> [String: Any]? {
    #if DEBUG
    let bundle = Bundle.main
    guard bundle.bundleIdentifier == "com.tanik", bundle.object(forInfoDictionaryKey: "TanikBackupGoogleDevelopment") as? Bool == true,
      let client = bundle.object(forInfoDictionaryKey: "GIDClientID") as? String,
      let audience = bundle.object(forInfoDictionaryKey: "GIDServerClientID") as? String,
      client.range(of: "^[A-Za-z0-9_-]+\\.apps\\.googleusercontent\\.com$", options: .regularExpression) != nil,
      audience.range(of: "^[A-Za-z0-9_-]+\\.apps\\.googleusercontent\\.com$", options: .regularExpression) != nil,
      let entries = bundle.object(forInfoDictionaryKey: "CFBundleURLTypes") as? [[String: Any]],
      entries.contains(where: { ($0["CFBundleURLSchemes"] as? [String])?.contains(client.components(separatedBy: ".").reversed().joined(separator: ".")) == true }) else { return nil }
    return ["version": 1, "development": true, "platform": "ios", "applicationId": "com.tanik", "nativeClientId": client, "audience": audience]
    #else
    return nil
    #endif
  }
  @discardableResult func invalidate(expected: UInt64? = nil) -> Bool {
    let changed = locked { () -> Bool in
      if let expected = expected, generation != expected { return false }
      generation += 1; subject = nil; challenge = nil; if !busy { callbackEpoch = nil }; return true
    }
    if changed { BackupGoogleHttp.shared.cancelAll() }; return changed
  }
  func cancelAttempt(_ nonce: String) {
    guard nonce.range(of: "^[a-f0-9]{64}$", options: .regularExpression) != nil else { return }
    let owned = locked { () -> UInt64? in
      cancelled.append(nonce); if cancelled.count > 64 { cancelled.removeFirst(cancelled.count - 64) }; return challenge == nonce ? generation : nil
    }
    if let owned = owned { invalidate(expected: owned) }
  }
  func isCurrent(_ operation: UInt64) -> Bool { locked { generation == operation && foreground } }
  @MainActor func window() throws {
    guard facts() != nil, UIApplication.shared.applicationState == .active else { throw BackupGoogleUnavailable() }
    locked { foreground = true }
    if notifications.isEmpty {
      notifications.append(NotificationCenter.default.addObserver(forName: UIApplication.willResignActiveNotification, object: nil, queue: .main) { _ in
        self.locked { self.foreground = false }; BackupGoogleHttp.shared.cancelAll()
      })
      notifications.append(NotificationCenter.default.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { _ in
        self.locked { self.foreground = true }
      })
    }
  }
  @MainActor private func check(_ operation: UInt64, _ expected: String? = nil) throws {
    try window()
    guard epoch == operation else { throw BackupGoogleUnavailable() }
    if let expected = expected {
      guard currentAccount() == expected, let user = GIDSignIn.sharedInstance.currentUser, user.userID == expected,
        user.configuration.clientID == facts()?["nativeClientId"] as? String,
        user.configuration.serverClientID == facts()?["audience"] as? String else { throw BackupGoogleUnavailable() }
    }
  }
  private func begin(reset: Bool) throws -> UInt64 {
    let available = locked { if busy { return false }; busy = true; return true }
    guard available else { throw BackupGoogleUnavailable() }
    if reset { invalidate() }
    return epoch
  }
  private func end() { locked { busy = false; callbackEpoch = nil } }
  private func beginAuthentication(_ nonce: String) throws -> UInt64 {
    let operation = locked { () -> UInt64? in
      guard !busy, !cancelled.contains(nonce) else { return nil }
      busy = true; generation += 1; subject = nil; challenge = nonce; callbackEpoch = generation; return generation
    }
    guard let operation = operation else { throw BackupGoogleUnavailable() }
    BackupGoogleHttp.shared.cancelAll(); return operation
  }
  @MainActor private func afterConsent(_ operation: UInt64, expected: String? = nil, attempt: Int = 0,
    ready: @escaping () -> Void, unavailable: @escaping () -> Void) {
    guard epoch == operation, facts() != nil, attempt < 625 else { unavailable(); return }
    guard UIApplication.shared.applicationState == .active else {
      DispatchQueue.main.asyncAfter(deadline: .now() + 0.016) {
        self.afterConsent(operation, expected: expected, attempt: attempt + 1, ready: ready, unavailable: unavailable)
      }
      return
    }
    do { try check(operation, expected); ready() } catch { unavailable() }
  }
  @MainActor func handles(_ url: URL) -> Bool {
    guard let client = facts()?["nativeClientId"] as? String, url.absoluteString.utf8.count <= 16384,
      locked({ busy && callbackEpoch != nil }), url.scheme == client.components(separatedBy: ".").reversed().joined(separator: "."),
      url.host == nil, url.path == "/oauth2callback", url.user == nil, url.password == nil, url.port == nil, url.fragment == nil else { return false }
    // Google's SDK, not this adapter, validates the native authorization state/PKCE callback.
    return GIDSignIn.sharedInstance.handle(url)
  }
  @MainActor func authenticate(nonce: String, audience: String, presenter: UIViewController,
    completion: @escaping (Result<[String: Any], Error>) -> Void) {
    do {
      try window()
      guard audience == facts()?["audience"] as? String, nonce.range(of: "^[a-f0-9]{64}$", options: .regularExpression) != nil,
        let client = facts()?["nativeClientId"] as? String else { throw BackupGoogleUnavailable() }
      let operation = try beginAuthentication(nonce)
      if observation == nil {
        // GIDSignIn writes currentUser through its KVO setter. Invalidate synchronously on a different SDK identity.
        observation = GIDSignIn.sharedInstance.observe(\.currentUser, options: [.new]) { [weak self] _, change in
          guard let self = self, let current = self.currentAccount(), (change.newValue ?? nil)?.userID != current else { return }
          self.invalidate()
        }
      }
      GIDSignIn.sharedInstance.configuration = GIDConfiguration(clientID: client, serverClientID: audience)
      locked { callbackEpoch = operation }
      GIDSignIn.sharedInstance.signIn(withPresenting: presenter, hint: nil, additionalScopes: [], nonce: nonce) { result, error in
        DispatchQueue.main.async {
          self.afterConsent(operation, ready: {
          defer { self.end() }
          do {
            try self.check(operation)
            if let error = error as NSError?, error.domain == kGIDSignInErrorDomain && error.code == GIDSignInError.canceled.rawValue {
              completion(.success(["status": "cancelled", "epoch": Double(operation)])); return
            }
            guard error == nil, let user = result?.user, let id = user.userID, let token = user.idToken?.tokenString,
              token.utf8.count <= 16384, GIDSignIn.sharedInstance.currentUser?.userID == id else { throw BackupGoogleUnavailable() }
            let bound = self.locked { () -> Bool in guard self.generation == operation else { return false }; self.subject = id; return true }
            guard bound else { throw BackupGoogleUnavailable() }
            completion(.success(["status": "authenticated", "idToken": token, "epoch": Double(operation)]))
          } catch { completion(.failure(BackupGoogleUnavailable())) }
          }, unavailable: { self.end(); completion(.failure(BackupGoogleUnavailable())) })
        }
      }
    } catch { completion(.failure(BackupGoogleUnavailable())) }
  }
  @MainActor private func grant(_ user: GIDGoogleUser) -> [String: Any]? {
    let scopes = user.grantedScopes ?? []
    guard let id = user.userID, scopes.contains(Self.driveScope), scopes.contains("openid"),
      let expiry = user.accessToken.expirationDate, expiry.timeIntervalSinceNow > 30 else { return nil }
    return ["accountId": id, "accessToken": user.accessToken.tokenString, "grantedScopes": scopes, "expiresAt": floor(expiry.timeIntervalSince1970 * 1000)]
  }
  @MainActor func authorize(expected: String, interactive: Bool, presenter: UIViewController?, completion: @escaping ([String: Any]?) -> Void) {
    do {
      try check(epoch, expected); let operation = try begin(reset: false)
      guard let user = GIDSignIn.sharedInstance.currentUser else { end(); completion(nil); return }
      let scopes = user.grantedScopes ?? []
      if !scopes.contains(Self.driveScope) || !scopes.contains("openid") {
        guard interactive, let presenter = presenter else { end(); completion(nil); return }
        locked { callbackEpoch = operation }
        user.addScopes([Self.driveScope, "openid"], presenting: presenter) { result, error in
          DispatchQueue.main.async {
            self.afterConsent(operation, expected: expected, ready: {
            defer { self.end() }
            guard error == nil, (try? self.check(operation, expected)) != nil, let result = result, result.user.userID == expected else { completion(nil); return }
            completion(self.grant(result.user))
            }, unavailable: { self.end(); completion(nil) })
          }
        }
      } else if let value = grant(user) { end(); completion(value) }
      else {
        // GIDGoogleUser.refreshTokensIfNeeded can present EMM remediation UI. Do not call it here.
        // AppAuth's token-request-only API has no presenting controller, external user agent, restore or consent path.
        refresh(user: user, operation: operation, expected: expected, completion: completion)
      }
    } catch { completion(nil) }
  }
  @MainActor private func refresh(user: GIDGoogleUser, operation: UInt64, expected: String, completion: @escaping ([String: Any]?) -> Void) {
    let refresh = user.refreshToken.tokenString
    guard !refresh.isEmpty, user.refreshToken.expirationDate.map({ $0.timeIntervalSinceNow > 0 }) ?? true else { end(); completion(nil); return }
    let service = OIDServiceConfiguration(authorizationEndpoint: URL(string: "https://accounts.google.com/o/oauth2/v2/auth")!, tokenEndpoint: URL(string: "https://oauth2.googleapis.com/token")!)
    let request = OIDTokenRequest(configuration: service, grantType: OIDGrantTypeRefreshToken, authorizationCode: nil,
      redirectURL: nil, clientID: user.configuration.clientID, clientSecret: nil, scope: nil, refreshToken: refresh, codeVerifier: nil,
      additionalParameters: ["audience": user.configuration.serverClientID ?? user.configuration.clientID])
    var finished = false
    DispatchQueue.main.asyncAfter(deadline: .now() + 60) {
      if !finished { finished = true; self.invalidate(); self.end(); completion(nil) }
    }
    OIDAuthorizationService.perform(request) { response, error in
      DispatchQueue.main.async {
        guard !finished else { return }; finished = true; defer { self.end() }
        guard error == nil, (try? self.check(operation, expected)) != nil, let response = response,
          let token = response.accessToken, let expiry = response.accessTokenExpirationDate, expiry.timeIntervalSinceNow > 30,
          response.tokenType?.lowercased() == "bearer",
          response.refreshToken == nil || response.refreshToken == refresh else { completion(nil); return }
        // RFC 6749 §6: omitted scope retains the original ACTUAL grant. Rotation requiring SDK persistence defers to explicit reauthorization.
        let scopes = response.scope.map { $0.split(separator: " ").map(String.init) } ?? (user.grantedScopes ?? [])
        guard scopes.contains(Self.driveScope), scopes.contains("openid") else { completion(nil); return }
        completion(["accountId": expected, "accessToken": token, "grantedScopes": scopes, "expiresAt": floor(expiry.timeIntervalSince1970 * 1000)])
      }
    }
  }
  @MainActor func signOut(expected: String) throws {
    try check(epoch, expected); _ = try begin(reset: false); defer { end() }
    invalidate(); GIDSignIn.sharedInstance.signOut()
  }
  @MainActor func revoke(expected: String, completion: @escaping (Bool) -> Void) {
    do {
      try check(epoch, expected); _ = try begin(reset: false); invalidate()
      GIDSignIn.sharedInstance.disconnect { error in DispatchQueue.main.async { self.end(); completion(error == nil) } }
    } catch { completion(false) }
  }
}
