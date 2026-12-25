import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

public enum APIError: Error, Equatable {
    /// Worth trying again later.
    case temporary
    case unpaired
    /// Deleted elsewhere, so there is nothing left to save.
    case gone
    /// Never accepted, however often it is sent.
    case refused(String)
}

/// The few calls a watch makes. `send` is replaceable so tests need no network.
public struct WatchAPI: Sendable {
    public typealias Send = @Sendable (URLRequest) async throws -> (Data, Int)
    let base: URL
    let send: Send

    public init(base: URL, send: @escaping Send = { request in
        let (data, response) = try await URLSession.shared.data(for: request)
        return (data, (response as? HTTPURLResponse)?.statusCode ?? 0)
    }) { self.base = base; self.send = send }

    public struct Pairing: Codable, Sendable { public var code: String, secret: String }
    private struct Token: Codable { var token: String? }
    private struct Failure: Codable { struct Detail: Codable { var message: String }; var error: Detail }

    private func call(_ method: String, _ path: String, token: String? = nil, body: Data? = nil) async throws -> Data {
        var r = URLRequest(url: base.appendingPathComponent(path), timeoutInterval: 20)
        r.httpMethod = method
        r.httpBody = body
        if body != nil { r.setValue("application/json", forHTTPHeaderField: "content-type") }
        if let token { r.setValue("Bearer \(token)", forHTTPHeaderField: "authorization") }
        let data: Data, status: Int
        do { (data, status) = try await send(r) } catch { throw APIError.temporary }
        switch status {
        case 200..<300: return data
        case 401: throw APIError.unpaired
        case 410: throw APIError.gone
        case 429, 500..., 0: throw APIError.temporary
        default: throw APIError.refused((try? JSONDecoder().decode(Failure.self, from: data))?.error.message ?? "Not accepted")
        }
    }

    public func startPairing(kind: String) async throws -> Pairing {
        try JSONDecoder().decode(Pairing.self, from: await call("POST", "pair/start", body: JSONEncoder().encode(["kind": kind])))
    }
    /// nil until someone approves the code on the phone or website.
    public func claim(_ p: Pairing) async throws -> String? {
        try JSONDecoder().decode(Token.self, from: await call("POST", "pair/claim", body: JSONEncoder().encode(p))).token
    }
    public func settings(token: String) async throws -> SwimmerSettings {
        try JSONDecoder().decode(SwimmerSettings.self, from: await call("GET", "v1/me", token: token))
    }
    public func upload(id: String, body: Data, token: String) async throws {
        _ = try await call("PUT", "v1/sessions/\(id)", token: token, body: body)
    }
}

/// Swims wait here, one file each, until the server has them. Every swimmer has their own folder,
/// so pairing with someone else can never send them another person's swims.
public struct SwimQueue: Sendable {
    let root: URL
    static let unpaired = "unpaired"
    public init(root: URL) { self.root = root }

    private func folder(_ uid: String?) -> URL { root.appendingPathComponent(uid ?? Self.unpaired, isDirectory: true) }
    private func files(_ uid: String?, _ ext: String) -> [URL] {
        ((try? FileManager.default.contentsOfDirectory(at: folder(uid), includingPropertiesForKeys: nil)) ?? [])
            .filter { $0.pathExtension == ext }.sorted { $0.lastPathComponent < $1.lastPathComponent }
    }

    private func write(_ swim: SwimPayload, _ uid: String?, _ id: UUID, _ ext: String) throws {
        try FileManager.default.createDirectory(at: folder(uid), withIntermediateDirectories: true)
        try JSONEncoder().encode(swim).write(to: folder(uid).appendingPathComponent("\(id.uuidString.lowercased()).\(ext)"), options: .atomic)
    }
    /// Replaces the draft with the same id, if there is one.
    public func add(_ swim: SwimPayload, uid: String?, id: UUID = UUID()) throws {
        try write(swim, uid, id, "json")
        try? FileManager.default.removeItem(at: folder(uid).appendingPathComponent(id.uuidString.lowercased() + ".draft"))
    }
    /// A swim still going on. It is not sent unless `recoverDrafts` finds it after a crash.
    public func saveDraft(_ swim: SwimPayload, uid: String?, id: UUID) throws { try write(swim, uid, id, "draft") }

    /// Call at launch, before any swim starts. Returns how many cut-off swims were saved.
    public func recoverDrafts() throws -> Int {
        let folders = (try? FileManager.default.contentsOfDirectory(at: root, includingPropertiesForKeys: nil)) ?? []
        var count = 0
        for f in folders.flatMap({ files($0.lastPathComponent, "draft") }) {
            let final = f.deletingPathExtension().appendingPathExtension("json")
            // Both exist only if the app stopped just after saving the finished swim, which is the better copy.
            if FileManager.default.fileExists(atPath: final.path) { try FileManager.default.removeItem(at: f) }
            else { try FileManager.default.moveItem(at: f, to: final); count += 1 }
        }
        return count
    }
    public func waiting(uid: String?) -> Int { files(uid, "json").count }
    public func refused(uid: String?) -> Int { files(uid, "refused").count }

    /// Swims recorded before any pairing belong to whoever pairs the watch first.
    public func adopt(uid: String) throws {
        try FileManager.default.createDirectory(at: folder(uid), withIntermediateDirectories: true)
        for f in files(nil, "json") { try FileManager.default.moveItem(at: f, to: folder(uid).appendingPathComponent(f.lastPathComponent)) }
    }

    /// Sends what it can. Throws `unpaired` when the watch has been cut off; swims stay in place.
    public func flush(uid: String, token: String, api: WatchAPI) async throws {
        for f in files(uid, "json") {
            do {
                try await api.upload(id: f.deletingPathExtension().lastPathComponent, body: Data(contentsOf: f), token: token)
                try FileManager.default.removeItem(at: f)
            } catch APIError.gone { try FileManager.default.removeItem(at: f)
            } catch APIError.refused { try FileManager.default.moveItem(at: f, to: f.deletingPathExtension().appendingPathExtension("refused"))
            } catch APIError.temporary { return }
        }
    }
}
