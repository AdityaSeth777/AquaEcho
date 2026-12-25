import Foundation

public struct PoolSize: Codable, Sendable, Equatable {
    public var length: Double
    public var units: String
    public init(length: Double, units: String) { self.length = length; self.units = units }
}
public struct CueSettings: Codable, Sendable, Equatable {
    public var vibration = true, audio = true, lengthTap = false, veerThresholdDeg = 15.0
    public init(vibration: Bool = true, audio: Bool = true, lengthTap: Bool = false, veerThresholdDeg: Double = 15) {
        self.vibration = vibration; self.audio = audio; self.lengthTap = lengthTap; self.veerThresholdDeg = veerThresholdDeg
    }
}
/// The parts of the profile a watch needs. Unknown fields are ignored.
public struct SwimmerSettings: Codable, Sendable, Equatable {
    public var uid: String, displayName: String, pool: PoolSize, cues: CueSettings
    public init(uid: String, displayName: String, pool: PoolSize, cues: CueSettings) {
        self.uid = uid; self.displayName = displayName; self.pool = pool; self.cues = cues
    }
}

/// One swim from start to finish: feeds the detector and decides which cues the swimmer asked for.
public struct SwimRun {
    private var heading = HeadingTracker()
    private var detector: SwimDetector
    private let settings: CueSettings
    private var firstT: Double?
    private var lastT = 0.0
    public private(set) var lengthCount = 0

    public init(settings: CueSettings) {
        self.settings = settings
        var c = DetectorConfig()
        c.veerThresholdDeg = settings.veerThresholdDeg
        detector = SwimDetector(config: c)
    }

    /// `x`, `y` are described at `HeadingTracker.sample`. Returns the cues to play now.
    public mutating func add(t: Double, x: Double, y: Double, accel: Double, rotation: Double) -> [Cue] {
        firstT = firstT ?? t
        lastT = t
        guard let s = heading.sample(t: t, x: x, y: y, accel: accel, rotation: rotation) else { return [] }
        let cues = detector.add(s)
        lengthCount = detector.lengths.count
        return cues.filter { $0 != .length || settings.lengthTap }
    }

    /// nil when no whole length was swum, so there is nothing to save.
    public mutating func finish(startedAt: Date, timeZone: TimeZone = .current, pool: PoolSize, source: String, appVersion: String) -> SwimPayload? {
        let all = detector.finish()
        return payload(all, startedAt, timeZone, pool, source, appVersion)
    }

    /// The whole lengths counted up to now, kept in case the watch stops before the swimmer finishes.
    public func soFar(startedAt: Date, timeZone: TimeZone = .current, pool: PoolSize, source: String, appVersion: String) -> SwimPayload? {
        payload(detector.lengths, startedAt, timeZone, pool, source, appVersion)
    }

    private func payload(_ lengths: [SwimLength], _ startedAt: Date, _ timeZone: TimeZone, _ pool: PoolSize, _ source: String, _ appVersion: String) -> SwimPayload? {
        guard !lengths.isEmpty, let firstT else { return nil }
        return SwimPayload(startedAt: startedAt, timeZone: timeZone, durationS: lastT - firstT, pool: pool, stroke: "freestyle",
                           source: source, appVersion: appVersion, lengths: lengths)
    }
}

/// What the API accepts at PUT /v1/sessions/:id. Checked against the server's schema through fixtures/payload.json.
public struct SwimPayload: Codable, Sendable, Equatable {
    public struct VeerItem: Codable, Sendable, Equatable { public var atS: Double, direction: String, degrees: Double }
    public struct Item: Codable, Sendable, Equatable {
        public var durationS: Double, restAfterS: Double, strokes: Int?, veers: [VeerItem]?
        /// The server needs an explicit null for "not measured". Swift would leave the field out.
        public func encode(to encoder: Encoder) throws {
            var c = encoder.container(keyedBy: CodingKeys.self)
            try c.encode(durationS, forKey: .durationS); try c.encode(restAfterS, forKey: .restAfterS)
            try c.encode(strokes, forKey: .strokes); try c.encode(veers, forKey: .veers)
        }
    }
    public var startedAt: String, localDate: String, localHour: Int, durationS: Double, pool: PoolSize, stroke: String
    public var source: String, appVersion: String, algorithmVersion: String, lengths: [Item]

    public init(startedAt: Date, timeZone: TimeZone, durationS: Double, pool: PoolSize, stroke: String, source: String, appVersion: String, lengths: [SwimLength]) {
        let utc = ISO8601DateFormatter()
        utc.formatOptions = [.withInternetDateTime]
        self.startedAt = utc.string(from: startedAt)
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = timeZone
        let d = calendar.dateComponents([.year, .month, .day, .hour], from: startedAt)
        localDate = String(format: "%04d-%02d-%02d", d.year!, d.month!, d.day!)
        localHour = d.hour!
        self.pool = pool; self.stroke = stroke; self.source = source; self.appVersion = appVersion
        algorithmVersion = SwimDetector.version
        // The server's limits: 1000 lengths, 20 veers and 500 strokes each.
        let items = lengths.prefix(1000).map { l in
            Item(durationS: round2(l.durationS), restAfterS: round2(l.restAfterS), strokes: l.strokes.map { min($0, 500) },
                 veers: l.veers?.prefix(20).map { VeerItem(atS: round2(max(0, $0.atS)), direction: $0.direction.rawValue, degrees: round2($0.degrees)) })
        }
        self.lengths = Array(items)
        self.durationS = round2(max(durationS, items.reduce(0) { $0 + $1.durationS + $1.restAfterS }))
    }
}
private func round2(_ v: Double) -> Double { (v * 100).rounded() / 100 }
