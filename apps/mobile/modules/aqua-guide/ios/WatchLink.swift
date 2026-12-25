import Foundation
#if canImport(WatchConnectivity)
import WatchConnectivity

/// Hands a pairing token to this iPhone's own Apple Watch, and receives motion recordings from it.
final class WatchLink: NSObject, WCSessionDelegate {
  private var ready: CheckedContinuation<Void, Never>?

  private static let folder = URL.documentsDirectory.appending(path: "watch-recordings")

  /// Called at launch: files the watch sent while the app was closed arrive once this runs.
  func listen() {
    guard WCSession.isSupported() else { return }
    WCSession.default.delegate = self
    WCSession.default.activate()
  }

  func recordings() -> [String] {
    ((try? FileManager.default.contentsOfDirectory(at: Self.folder, includingPropertiesForKeys: nil)) ?? []).map(\.absoluteString).sorted()
  }
  func delete(recording uri: String) throws {
    guard let name = URL(string: uri)?.lastPathComponent else { return }
    try FileManager.default.removeItem(at: Self.folder.appending(path: name))
  }

  /// The system deletes its copy when this returns, so the file is moved straight away.
  func session(_ session: WCSession, didReceive file: WCSessionFile) {
    let to = Self.folder.appending(path: file.fileURL.lastPathComponent)
    try? FileManager.default.createDirectory(at: Self.folder, withIntermediateDirectories: true)
    try? FileManager.default.removeItem(at: to)
    try? FileManager.default.moveItem(at: file.fileURL, to: to)
  }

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
