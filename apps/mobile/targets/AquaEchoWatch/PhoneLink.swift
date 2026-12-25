import Foundation
import WatchConnectivity

/// Receives a pairing token from this watch's own iPhone, so nobody has to type a code.
final class PhoneLink: NSObject, WCSessionDelegate, @unchecked Sendable {
  private let onToken: @Sendable (String) async throws -> Void

  init(onToken: @escaping @Sendable (String) async throws -> Void) {
    self.onToken = onToken
    super.init()
    guard WCSession.isSupported() else { return }
    WCSession.default.delegate = self
    WCSession.default.activate()
  }

  func session(_ session: WCSession, activationDidCompleteWith state: WCSessionActivationState, error: Error?) {}

  /// Answers "ok" only once the token is stored. Without that answer the phone cancels the pairing.
  func session(_ session: WCSession, didReceiveMessage message: [String: Any], replyHandler: @escaping ([String: Any]) -> Void) {
    guard let token = message["token"] as? String else { return replyHandler(["ok": false]) }
    Task {
      do { try await onToken(token); replyHandler(["ok": true]) } catch { replyHandler(["ok": false]) }
    }
  }
}
