import Foundation

// Host Foundation regression of the exact production exchange class, no SDK,
// credentials, network request, app binary, simulator or device required.
@main
enum ExchangeRegression {
  static func require(_ condition: @autoclosure () -> Bool, _ message: String) {
    guard condition() else { fatalError(message) }
  }
  static func read(_ stream: InputStream) -> Data {
    stream.open(); defer { stream.close() }
    var result = Data(), buffer = [UInt8](repeating: 0, count: 8192)
    while true {
      let count = stream.read(&buffer, maxLength: 8192)
      require(count >= 0, "stream read failed")
      if count == 0 { return result }
      result.append(contentsOf: buffer.prefix(count))
    }
  }
  static func main() {
    let session = URLSession(configuration: .ephemeral)
    defer { session.invalidateAndCancel() }
    // Tasks are delegate arguments only: never resume/start or contact this URL.
    let task = session.dataTask(with: URL(string: "https://invalid.example/synthetic")!)
    let bodies = [Data("--synthetic\r\nEncrypted multipart body\r\n--synthetic--".utf8),
      Data("{\"id\":\"synthetic-reserved-id\"}".utf8), Data(repeating: 0x61, count: 6 * 1024 * 1024)]
    for body in bodies {
      let exchange = BackupGoogleExchange(maximum: 1024, initialBody: InputStream(data: body), current: { true }, completion: { _ in })
      var supplied: InputStream?
      exchange.urlSession(session, task: task, needNewBodyStream: { supplied = $0 })
      require(supplied != nil, "initial multipart/initiation/media body missing")
      require(read(supplied!) == body, "initial body bytes changed or truncated")
      exchange.urlSession(session, task: task, needNewBodyStream: { require($0 == nil, "upload body replayed") })
      exchange.cancel()
    }
    for cancelFirst in [false, true] {
      var admitted = true, completions = 0
      let exchange = BackupGoogleExchange(maximum: 8, initialBody: InputStream(data: bodies[0]), current: { admitted }, completion: { result in
        require(result == nil, "cancelled exchange succeeded"); completions += 1
      })
      if cancelFirst { exchange.cancel() } else { admitted = false }
      exchange.urlSession(session, task: task, needNewBodyStream: { require($0 == nil, "stale/cancelled body dispatched") })
      admitted = true
      exchange.urlSession(session, task: task, needNewBodyStream: { require($0 == nil, "cancelled body resurrected") })
      exchange.cancel(); require(completions == 1, "completion was not exactly once")
    }
    let overflow = BackupGoogleExchange(maximum: 4, initialBody: InputStream(data: bodies[0]), current: { true }, completion: { _ in })
    overflow.urlSession(session, dataTask: task, didReceive: Data(repeating: 0x61, count: 5))
    overflow.urlSession(session, task: task, needNewBodyStream: { require($0 == nil, "failed exchange retained dispatchable body") })
    let empty = BackupGoogleExchange(maximum: 8, initialBody: nil, current: { true }, completion: { _ in })
    empty.urlSession(session, task: task, needNewBodyStream: { require($0 == nil, "bodyless request manufactured a stream") })
    empty.cancel()
    print("PASS: initial multipart/initiation/large media bytes, replay refusal, stale/cancelled admission, overflow and exactly-once completion")
  }
}
