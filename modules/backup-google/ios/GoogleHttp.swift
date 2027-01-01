import Foundation
import Security

/** Native streaming transport for Drive/JWKS/userinfo. This does not substitute an unbounded data(for:)/response.text call. */
final class BackupGoogleHttp {
  static let shared = BackupGoogleHttp()
  private let lock = NSLock()
  private var pending: [String: BackupGoogleExchange] = [:]
  func cancel(_ id: String) { lock.lock(); let exchange = pending.removeValue(forKey: id); lock.unlock(); exchange?.cancel() }
  func cancelAll() { lock.lock(); let exchanges = Array(pending.values); pending.removeAll(); lock.unlock(); exchanges.forEach { $0.cancel() } }
  func request(_ input: BackupGoogleRequest, current: @escaping () -> Bool, completion: @escaping ([String: Any]?) -> Void) {
    guard let url = URL(string: input.url), url.scheme == "https", url.host == "www.googleapis.com", url.user == nil, url.password == nil,
      url.port == nil || url.port == 443, url.fragment == nil, !url.path.contains("\\"),
      !url.path.split(separator: "/").contains(where: { $0 == "." || $0 == ".." }),
      let components = URLComponents(url: url, resolvingAgainstBaseURL: false),
      !(components.queryItems ?? []).contains(where: { ["access_token", "id_token", "refresh_token"].contains($0.name.lowercased()) }),
      input.maximumBytes > 0, input.maximumBytes <= 40 * 1024 * 1024, input.id.utf8.count <= 80,
      input.method != "GET" || input.body == nil, current() else { completion(nil); return }
    let drive = url.path.hasPrefix("/drive/v3/") || url.path.hasPrefix("/upload/drive/v3/")
    let certs = url.path == "/oauth2/v3/certs" && url.query == nil
    let userinfo = url.path == "/oauth2/v3/userinfo" && url.query == nil
    guard (drive && ["GET", "POST", "PUT"].contains(input.method) && input.token != nil) || ((certs || userinfo) && input.method == "GET" && input.body == nil),
      (certs && input.token == nil) || (!certs && input.token != nil), !certs || input.maximumBytes <= 65536, !userinfo || input.maximumBytes <= 16384,
      input.token.map({ !$0.isEmpty && $0.utf8.count <= 4096 && $0.utf8.allSatisfy { $0 >= 33 && $0 <= 126 } }) ?? true,
      input.contentType.map({ $0.utf8.count <= 512 && $0.utf8.allSatisfy { $0 >= 32 && $0 <= 126 } }) ?? true,
      input.body.map({ $0.utf8.count <= 40 * 1024 * 1024 }) ?? true,
      input.uploadLength.map({ $0 >= 0 && $0 <= 40 * 1024 * 1024 && $0.rounded() == $0 }) ?? true else { completion(nil); return }
    var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 60)
    request.httpMethod = input.method
    if let token = input.token { request.setValue("Bearer " + token, forHTTPHeaderField: "Authorization") }
    if let type = input.contentType { request.setValue(type, forHTTPHeaderField: "Content-Type") }
    if let size = input.uploadLength { request.setValue("application/octet-stream", forHTTPHeaderField: "X-Upload-Content-Type"); request.setValue(String(Int(size)), forHTTPHeaderField: "X-Upload-Content-Length") }
    if let body = input.body { let data = Data(body.utf8); request.httpBodyStream = InputStream(data: data); request.setValue(String(data.count), forHTTPHeaderField: "Content-Length") }
    let exchange = BackupGoogleExchange(maximum: input.maximumBytes, initialBody: request.httpBodyStream, current: current) { [weak self] response in
      self?.lock.lock(); self?.pending.removeValue(forKey: input.id); self?.lock.unlock(); completion(response)
    }
    lock.lock(); guard pending[input.id] == nil else { lock.unlock(); completion(nil); return }; pending[input.id] = exchange; lock.unlock()
    exchange.start(request)
  }
  static func verifyRSA(_ publicKey: String, _ data: String, _ signature: String) -> Bool {
    guard publicKey.utf8.count <= 2048, data.utf8.count <= 24000, signature.utf8.count <= 2048,
      let der = Data(base64Encoded: publicKey), let message = Data(base64Encoded: data), let sig = Data(base64Encoded: signature),
      let key = SecKeyCreateWithData(der as CFData, [kSecAttrKeyType: kSecAttrKeyTypeRSA, kSecAttrKeyClass: kSecAttrKeyClassPublic] as CFDictionary, nil),
      let attrs = SecKeyCopyAttributes(key) as? [CFString: Any], let bits = attrs[kSecAttrKeySizeInBits] as? Int, (2048...8192).contains(bits),
      SecKeyIsAlgorithmSupported(key, .verify, .rsaSignatureMessagePKCS1v15SHA256) else { return false }
    return SecKeyVerifySignature(key, .rsaSignatureMessagePKCS1v15SHA256, message as CFData, sig as CFData, nil)
  }
}
