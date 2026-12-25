import Foundation
#if canImport(WatchConnectivity)
import WatchConnectivity

/// Hands a pairing token to this iPhone's own Apple Watch.
final class WatchLink: NSObject, WCSessionDelegate {
  private var ready: CheckedContinuation<Void, Never>?

  private func activate() async {
    let session = WCSession.default
    guard session.activationState != .activated else { return }
    session.delegate = self
    await withCheckedContinuation { c in
      DispatchQueue.main.async { self.ready?.resume(); self.ready = c; session.activate() }
    }
  }

  func isReachable() async -> Bool {
    guard WCSession.isSupported() else { return false }
    await activate()
    return WCSession.default.isPaired && WCSession.default.isReachable
  }

  /// True only once the watch says it has stored the token.
  func send(token: String) async -> Bool {
    guard await isReachable() else { return false }
    return await withCheckedContinuation { done in
      WCSession.default.sendMessage(["token": token], replyHandler: { done.resume(returning: $0["ok"] as? Bool ?? false) },
                                    errorHandler: { _ in done.resume(returning: false) })
    }
  }

  func session(_ session: WCSession, activationDidCompleteWith state: WCSessionActivationState, error: Error?) {
    DispatchQueue.main.async { self.ready?.resume(); self.ready = nil }
  }
  func sessionDidBecomeInactive(_ session: WCSession) {}
  func sessionDidDeactivate(_ session: WCSession) { session.activate() }
}
#endif
