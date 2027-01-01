import Foundation

/** Foundation-only exchange; the SDK transport and host regression runner use this same class. */
final class BackupGoogleExchange: NSObject, URLSessionDataDelegate, URLSessionTaskDelegate, @unchecked Sendable {
  private let maximum: Int
  private let current: () -> Bool
  private let completion: ([String: Any]?) -> Void
  private let lock = NSRecursiveLock()
  private var finished = false
  private var bytes = Data()
  private var response: HTTPURLResponse?
  private var session: URLSession?
  private let hasUploadBody: Bool
  private var initialBody: InputStream?
  init(maximum: Int, initialBody: InputStream?, current: @escaping () -> Bool, completion: @escaping ([String: Any]?) -> Void) {
    self.maximum = maximum; self.initialBody = initialBody; self.hasUploadBody = initialBody != nil; self.current = current; self.completion = completion
  }
  func start(_ request: URLRequest) {
    lock.lock(); defer { lock.unlock() }
    guard !finished && current() else { finish(nil); return }
    let config = URLSessionConfiguration.ephemeral
    config.urlCache = nil; config.httpCookieStorage = nil; config.urlCredentialStorage = nil; config.httpShouldSetCookies = false
    config.timeoutIntervalForRequest = 30; config.timeoutIntervalForResource = 60; config.waitsForConnectivity = false
    session = URLSession(configuration: config, delegate: self, delegateQueue: nil)
    let task: URLSessionTask = hasUploadBody ? session!.uploadTask(withStreamedRequest: request) : session!.dataTask(with: request)
    task.resume()
  }
  func cancel() { lock.lock(); defer { lock.unlock() }; finish(nil) }
  private func finish(_ result: [String: Any]?) {
    guard !finished else { return }; finished = true; initialBody?.close(); initialBody = nil; bytes.removeAll(); session?.invalidateAndCancel(); session = nil; completion(result)
  }
  func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive response: URLResponse, completionHandler: @escaping (URLSession.ResponseDisposition) -> Void) {
    lock.lock(); defer { lock.unlock() }
    guard !finished, current(), let http = response as? HTTPURLResponse, response.expectedContentLength <= Int64(maximum) else { completionHandler(.cancel); finish(nil); return }
    self.response = http; completionHandler(.allow)
  }
  func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
    lock.lock(); defer { lock.unlock() }
    guard !finished, current(), data.count <= maximum - bytes.count else { finish(nil); return }; bytes.append(data)
  }
  func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
    lock.lock(); defer { lock.unlock() }
    guard !finished else { return }
    guard error == nil, current(), let response = response, let body = String(data: bytes, encoding: .utf8) else { finish(nil); return }
    var result: [String: Any] = ["status": response.statusCode, "body": body]
    if let location = response.value(forHTTPHeaderField: "Location") { result["location"] = location }
    if let retryAfter = response.value(forHTTPHeaderField: "Retry-After") { result["retryAfter"] = retryAfter }; finish(result)
  }
  func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) { completionHandler(nil) }
  // Streamed uploads ask the delegate for their INITIAL body too. Transfer it once;
  // a redirect, authentication challenge or retry must never obtain a replay.
  func urlSession(_ session: URLSession, task: URLSessionTask, needNewBodyStream completionHandler: @escaping (InputStream?) -> Void) {
    lock.lock(); defer { lock.unlock() }
    guard !finished, current() else { completionHandler(nil); finish(nil); return }
    let stream = initialBody; initialBody = nil
    completionHandler(stream)
  }
  func urlSession(_ session: URLSession, task: URLSessionTask, didReceive challenge: URLAuthenticationChallenge, completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void) {
    completionHandler(challenge.protectionSpace.authenticationMethod == NSURLAuthenticationMethodServerTrust ? .performDefaultHandling : .cancelAuthenticationChallenge, nil)
  }
}
