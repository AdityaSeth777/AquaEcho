import Foundation
import Testing
@testable import AquaMotion

private func json(_ name: String) throws -> [String: Any] {
    try JSONSerialization.jsonObject(with: Data(contentsOf: fixtures.appendingPathComponent(name))) as! [String: Any]
}

private func expectNone(_ s: MotionSample?) { #expect(s == nil) }
private func expectLeft(_ s: MotionSample?) { #expect(abs((s?.yaw ?? 0) - .pi / 2) < 1e-9) }

struct SwimTests {
    func payload() throws -> (SwimPayload, NSDictionary) {
        let f = try json("payload.json"), i = f["input"] as! [String: Any]
        let lengths = (i["lengths"] as! [[String: Any]]).map { l in
            SwimLength(durationS: l["durationS"] as! Double, restAfterS: l["restAfterS"] as! Double, strokes: l["strokes"] as? Int,
                       veers: (l["veers"] as? [[String: Any]])?.map { Veer(atS: $0["atS"] as! Double, direction: Direction(rawValue: $0["direction"] as! String)!, degrees: $0["degrees"] as! Double) })
        }
        let p = SwimPayload(startedAt: Date(timeIntervalSince1970: i["startedAt"] as! Double), timeZone: TimeZone(identifier: i["timeZone"] as! String)!,
                            durationS: i["durationS"] as! Double, pool: PoolSize(length: 25, units: "metres"), stroke: "freestyle", source: "device", appVersion: "1.0", lengths: lengths)
        return (p, f["expected"] as! NSDictionary)
    }

    @Test func payloadIsWhatTheServerExpects() throws {
        let (p, expected) = try payload()
        #expect(try JSONSerialization.jsonObject(with: JSONEncoder().encode(p)) as? NSDictionary == expected)
    }

    @Test func cuesMatchTheWebsite() throws {
        let all = try json("cues.json")
        #expect(all.count == Cue.all.count)
        for c in Cue.all {
            let e = all[c.rawValue] as! [String: Any]
            #expect(c.pattern == e["pattern"] as? [Int]); #expect(c.pan == e["pan"] as? Int); #expect(c.hz == e["hz"] as? Double)
            #expect(c.label == e["label"] as? String); #expect(c.meaning == e["meaning"] as? String)
        }
    }

    @Test func headingHoldsThroughVerticalThenGivesUp() {
        var h = HeadingTracker()
        expectNone(h.sample(t: 0, x: 0, y: 0.1, accel: 0, rotation: 0))
        expectLeft(h.sample(t: 1, x: 0, y: 1, accel: 0, rotation: 0))
        expectLeft(h.sample(t: 1.9, x: 0.1, y: 0, accel: 0, rotation: 0))
        expectNone(h.sample(t: 2.1, x: 0.1, y: 0, accel: 0, rotation: 0))
    }

    /// Two straight lengths joined by a flip turn, where the axis reverses by passing through vertical.
    @Test func flipTurnCountsAsATurn() throws {
        var run = SwimRun(settings: CueSettings(lengthTap: true)), cues: [Cue] = []
        for i in 0...2000 {
            let t = Double(i) / 50, flip = min(max((t - 20) / 0.8, 0), 1) * .pi
            cues += run.add(t: t, x: cos(flip), y: 0, accel: 0.3, rotation: 1)
        }
        #expect(cues == [.length])
        #expect(run.soFar(startedAt: Date(), pool: PoolSize(length: 25, units: "metres"), source: "iphone", appVersion: "1")?.lengths.count == 1)
        let saved = run.finish(startedAt: Date(), pool: PoolSize(length: 25, units: "metres"), source: "iphone", appVersion: "1")
        let p = try #require(saved)
        #expect(p.lengths.count == 2)
        #expect(abs(p.lengths[0].durationS - 20.4) < 1.5)
        #expect(p.lengths.map { $0.veers?.count } == [0, 0])
    }

    @Test func standingAroundSavesNothing() {
        var run = SwimRun(settings: CueSettings())
        for i in 0..<100 { _ = run.add(t: Double(i) / 50, x: 1, y: 0, accel: 0, rotation: 0) }
        let saved = run.finish(startedAt: Date(), pool: PoolSize(length: 25, units: "metres"), source: "iphone", appVersion: "1")
        #expect(saved == nil)
    }

    @Test func queueKeepsSwimsUntilSentAndNeverMixesPeople() async throws {
        let q = SwimQueue(root: FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString))
        defer { try? FileManager.default.removeItem(at: q.root) }
        let swim = try payload().0
        func api(_ status: Int) -> WatchAPI { WatchAPI(base: URL(string: "https://x.test")!) { _ in (Data("{}".utf8), status) } }
        try q.add(swim, uid: nil)
        try q.adopt(uid: "asha")
        try q.add(swim, uid: "asha")
        #expect(q.waiting(uid: "asha") == 2)
        try await q.flush(uid: "ben", token: "t", api: api(201))
        try await q.flush(uid: "asha", token: "t", api: api(503))
        #expect(q.waiting(uid: "asha") == 2)
        do { try await q.flush(uid: "asha", token: "t", api: api(401)); Issue.record("should report unpaired") } catch { #expect(error as? APIError == .unpaired) }
        #expect(q.waiting(uid: "asha") == 2)
        try await q.flush(uid: "asha", token: "t", api: api(201))
        #expect(q.waiting(uid: "asha") == 0)
        try q.add(swim, uid: "asha")
        try await q.flush(uid: "asha", token: "t", api: api(422))
        #expect(q.waiting(uid: "asha") == 0); #expect(q.refused(uid: "asha") == 1)
    }

    @Test func aSwimCutOffByACrashIsKeptOnce() throws {
        let q = SwimQueue(root: FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString))
        defer { try? FileManager.default.removeItem(at: q.root) }
        let swim = try payload().0, (finished, cutOff) = (UUID(), UUID())
        #expect(try q.recoverDrafts() == 0)
        try q.saveDraft(swim, uid: "asha", id: finished)
        try q.add(swim, uid: "asha", id: finished)
        try q.saveDraft(swim, uid: nil, id: cutOff)
        #expect(q.waiting(uid: nil) == 0)
        #expect(try q.recoverDrafts() == 1)
        #expect(q.waiting(uid: nil) == 1); #expect(q.waiting(uid: "asha") == 1)
        #expect(try q.recoverDrafts() == 0)
    }

    @Test func accountFollowsPairing() async throws {
        let q = SwimQueue(root: FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString))
        defer { try? FileManager.default.removeItem(at: q.root) }
        let server = FakeServer(), store = MemoryStore()
        let account = WatchAccount(api: WatchAPI(base: URL(string: "https://x.test")!) { await server.answer($0) }, queue: q, store: store)
        #expect(try await account.sync() == .unpaired)
        try q.add(try payload().0, uid: nil)
        try await account.connect(token: "t1")
        await server.set(503)
        #expect(try await account.sync() == .waiting)
        await server.set(200)
        let asha = SwimmerSettings(uid: "asha", displayName: "Asha", pool: PoolSize(length: 25, units: "metres"), cues: CueSettings())
        #expect(try await account.sync() == .paired(asha))
        #expect(await server.puts == 1); #expect(q.waiting(uid: nil) == 0)
        await server.set(503)
        #expect(try await account.sync() == .paired(asha))
        await server.set(401)
        do { _ = try await account.sync(); Issue.record("should report unpaired") } catch { #expect(error as? APIError == .unpaired) }
        #expect(await account.state == .unpaired)
    }

    /// Runs only when a local API is up: AQUAECHO_API=http://127.0.0.1:8787
    @Test(.enabled(if: ProcessInfo.processInfo.environment["AQUAECHO_API"] != nil)) func pairingAgainstTheRealAPI() async throws {
        let base = URL(string: ProcessInfo.processInfo.environment["AQUAECHO_API"]!)!
        let api = WatchAPI(base: base)
        let p = try await api.startPairing(kind: "apple-watch")
        #expect(p.code.count == 8)
        let token = try await api.claim(p)
        #expect(token == nil)
        do { _ = try await api.settings(token: "aqd_wrong"); Issue.record("should be refused") } catch { #expect(error as? APIError == .unpaired) }
    }
}

private actor FakeServer {
    private var status = 200
    private(set) var puts = 0
    func set(_ s: Int) { status = s }
    func answer(_ r: URLRequest) -> (Data, Int) {
        if r.httpMethod == "PUT" { puts += 1 }
        return (Data(#"{"uid":"asha","displayName":"Asha","pool":{"length":25,"units":"metres"},"cues":{"vibration":true,"audio":true,"lengthTap":false,"veerThresholdDeg":15},"role":"swimmer"}"#.utf8), status)
    }
}
private final class MemoryStore: WatchStore, @unchecked Sendable {
    private var t: String?, s: Data?
    func token() -> String? { t }
    func setToken(_ token: String?) { t = token }
    func settings() -> Data? { s }
    func setSettings(_ settings: Data?) { s = settings }
}
