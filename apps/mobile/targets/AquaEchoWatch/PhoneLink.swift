import Foundation
import WatchConnectivity

/// Receives a pairing token from this watch's own iPhone, so nobody has to type a code. Sends motion recordings back.
final class PhoneLink: NSObject, WCSessionDelegate, @unchecked Sendable {
  private let onToken: @Sendable (String) async throws -> Void

  init(onToken: @escaping @Sendable (String) async throws -> Void) {
    self.onToken = onToken
    super.init()
    guard WCSession.isSupported() else { return }
    WCSession.default.delegate = self
    WCSession.default.activate()
  }

  func session(_ session: WCSession, activationDidCompleteWith state: WCSessionActivationState, error: Error?) {
    if state == .activated { sendRecordings() }
  }

  private static let folder = URL.applicationSupportDirectory.appending(path: "recordings")

  /// Kept until the iPhone has it. watchOS sends it in the background, even if the app closes.
  func send(recording file: URL) throws {
    try FileManager.default.createDirectory(at: Self.folder, withIntermediateDirectories: true)
    try FileManager.default.moveItem(at: file, to: Self.folder.appending(path: file.lastPathComponent))
    sendRecordings()
  }

  private func sendRecordings() {
    guard WCSession.default.activationState == .activated else { return }
    let sending = Set(WCSession.default.outstandingFileTransfers.map(\.file.fileURL.lastPathComponent))
    let files = (try? FileManager.default.contentsOfDirectory(at: Self.folder, includingPropertiesForKeys: nil)) ?? []
    for f in files where !sending.contains(f.lastPathComponent) { WCSession.default.transferFile(f, metadata: nil) }
  }

  /// A failed one is tried again the next time the app opens.
  func session(_ session: WCSession, didFinish transfer: WCSessionFileTransfer, error: Error?) {
    if error == nil { try? FileManager.default.removeItem(at: transfer.file.fileURL) }
  }

  /// Answers "ok" only once the token is stored. Without that answer the phone cancels the pairing.
  func session(_ session: WCSession, didReceiveMessage message: [String: Any], replyHandler: @escaping ([String: Any]) -> Void) {
    guard let token = message["token"] as? String else { return replyHandler(["ok": false]) }
    Task {
      do { try await onToken(token); replyHandler(["ok": true]) } catch { replyHandler(["ok": false]) }
    }
  }
}
