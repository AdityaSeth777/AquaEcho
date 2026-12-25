import Foundation

/// Where a watch keeps what must survive a restart. The token belongs in the keychain.
public protocol WatchStore: Sendable {
    func token() -> String?
    func setToken(_ token: String?) throws
    func settings() -> Data?
    func setSettings(_ settings: Data?)
}

/// Whose watch this is. Everything works without it; pairing only adds uploads and the swimmer's own settings.
public actor WatchAccount {
    public enum State: Sendable, Equatable {
        case unpaired
        /// Paired, but the swimmer's settings have not arrived yet.
        case waiting
        case paired(SwimmerSettings)
    }
    private let api: WatchAPI
    private let queue: SwimQueue
    private let store: any WatchStore
    private var running: Task<State, Error>?

    public init(api: WatchAPI, queue: SwimQueue, store: any WatchStore) { self.api = api; self.queue = queue; self.store = store }

    public var state: State {
        guard store.token() != nil else { return .unpaired }
        guard let s = saved else { return .waiting }
        return .paired(s)
    }
    private var saved: SwimmerSettings? { store.settings().flatMap { try? JSONDecoder().decode(SwimmerSettings.self, from: $0) } }

    /// The last swimmer's settings go first, so their swims can never be sent with the new token.
    public func connect(token: String) throws {
        store.setSettings(nil)
        try store.setToken(token)
    }
    public func forget() throws { try store.setToken(nil); store.setSettings(nil) }

    /// Fetches settings and sends waiting swims. Without a network it changes nothing.
    /// Throws `unpaired` once when the watch has been removed from the account.
    public func sync() async throws -> State {
        if let running { return try await running.value }
        let task = Task { try await syncOnce() }
        running = task
        defer { running = nil }
        return try await task.value
    }

    private func syncOnce() async throws -> State {
        guard let token = store.token() else { return .unpaired }
        do {
            let fresh = try await api.settings(token: token)
            guard store.token() == token else { return state } // Paired again while waiting.
            store.setSettings(try JSONEncoder().encode(fresh))
            try queue.adopt(uid: fresh.uid)
            try await queue.flush(uid: fresh.uid, token: token, api: api)
        } catch APIError.unpaired {
            if store.token() == token { try forget() }
            throw APIError.unpaired
        } catch APIError.temporary {}
        return state
    }
}
