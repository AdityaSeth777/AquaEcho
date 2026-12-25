import Foundation

/// One reading, already reduced to what detection needs. Keep in step with SwimDetector.kt.
public struct MotionSample: Sendable, Equatable {
    public var t: Double
    /// Radians, positive anticlockwise seen from above (towards the swimmer's left).
    public var yaw: Double
    /// Magnitude in g, gravity removed.
    public var accel: Double
    /// Magnitude in rad/s.
    public var rotation: Double
    public init(t: Double, yaw: Double, accel: Double, rotation: Double) {
        self.t = t; self.yaw = yaw; self.accel = accel; self.rotation = rotation
    }
}

public enum Direction: String, Sendable, Codable { case left, right }
public enum Cue: String, Sendable { case veerLeft = "veer-left", veerRight = "veer-right", onCourse = "on-course", length, paused }

public struct Veer: Sendable, Equatable { public var atS: Double; public var direction: Direction; public var degrees: Double }

public struct SwimLength: Sendable, Equatable {
    public var durationS: Double
    public var restAfterS: Double
    /// nil when not measured.
    public var strokes: Int?
    public var veers: [Veer]?
}

public struct DetectorConfig: Sendable {
    public var veerThresholdDeg = 15.0
    /// Long enough to average out whole stroke cycles.
    public var headingWindowS = 2.5
    /// Ignore the glide after each turn before fixing the length's heading.
    public var settleS = 3.0
    public var sustainS = 1.0
    public var repeatCueS = 4.0
    public var minLengthS = 8.0
    public var maxGapS = 0.5
    /// Below this, headings in the window disagree too much to trust. 0 to 1.
    public var minAgreement = 0.6
    public init() {}
}

/// Turns motion samples into lengths and cues. Pure logic: no sensors, clocks or threads.
public struct SwimDetector {
    public static let version = "1"

    private let c: DetectorConfig
    private var window: [(t: Double, x: Double, y: Double)] = []
    private var lastT: Double?

    private var lengthStart = 0.0
    private var reference: Double?
    private var trusted = true
    private var lowAgreementSince: Double?

    private var turnSince: Double?
    private var veerSince: Double?
    private var recoverSince: Double?
    private var veering: Direction?
    private var lastCueT = 0.0
    private var veers: [Veer] = []

    private var stillSince: Double?
    private var rest: (start: Double, end: Double?)?

    private var accelMean = 0.0
    private var strokeHigh = false
    private var lastStrokeT = -Double.infinity
    /// Times, not a count: a turn is confirmed late, and strokes since then belong to the next length.
    private var strokeTimes: [Double] = []

    public private(set) var lengths: [SwimLength] = []

    public init(config: DetectorConfig = DetectorConfig()) { c = config }

    public mutating func add(_ s: MotionSample) -> [Cue] {
        guard let last = lastT else {
            lastT = s.t; lengthStart = s.t; accelMean = s.accel
            return []
        }
        guard s.t > last else { return [] }
        lastT = s.t
        var cues: [Cue] = []
        if s.t - last > c.maxGapS { window.removeAll(); distrust(&cues) }

        trackStillness(s)
        countStrokes(s)

        window.append((s.t, cos(s.yaw), sin(s.yaw)))
        window.removeAll { s.t - $0.t > c.headingWindowS }
        guard let first = window.first, s.t - first.t > c.headingWindowS * 0.8 else { return cues }
        let x = window.reduce(0) { $0 + $1.x } / Double(window.count)
        let y = window.reduce(0) { $0 + $1.y } / Double(window.count)
        let heading = atan2(y, x)
        let elapsed = s.t - lengthStart

        guard let reference else {
            if elapsed >= c.settleS + c.headingWindowS, (x * x + y * y).squareRoot() >= c.minAgreement { self.reference = heading }
            return cues
        }
        let off = degrees(heading - reference)

        // A turn swings the heading round, so agreement always drops briefly. Check for one first.
        if abs(off) > 120, elapsed > c.minLengthS {
            let since = turnSince ?? s.t
            turnSince = since
            if s.t - since >= c.sustainS {
                finishLength(turnT: since - c.headingWindowS / 2)
                cues.append(.length)
            }
            return cues
        }
        turnSince = nil

        if (x * x + y * y).squareRoot() < c.minAgreement {
            let since = lowAgreementSince ?? s.t
            lowAgreementSince = since
            if s.t - since > c.headingWindowS { distrust(&cues) }
            veerSince = nil
            return cues
        }
        lowAgreementSince = nil
        if trusted, abs(off) < 90 { trackVeer(off, s.t, &cues) }
        return cues
    }

    /// Call once when the swimmer stops. Drops a trailing fragment too short to be a length.
    public mutating func finish() -> [SwimLength] {
        guard let end = lastT else { return lengths }
        let stop = (rest != nil && rest?.end == nil) ? rest!.start : end
        if stop - lengthStart > c.minLengthS { closeLength(end: stop, restAfter: 0) }
        return lengths
    }

    private mutating func trackVeer(_ off: Double, _ t: Double, _ cues: inout [Cue]) {
        if let side = veering {
            if abs(off) > c.veerThresholdDeg {
                recoverSince = nil
                veers[veers.count - 1].degrees = max(veers[veers.count - 1].degrees, abs(off))
                if t - lastCueT >= c.repeatCueS { lastCueT = t; cues.append(side == .left ? .veerLeft : .veerRight) }
            } else if abs(off) < c.veerThresholdDeg / 2 {
                let since = recoverSince ?? t
                recoverSince = since
                if t - since >= c.sustainS { veering = nil; recoverSince = nil; veerSince = nil; cues.append(.onCourse) }
            }
            return
        }
        guard abs(off) > c.veerThresholdDeg else { veerSince = nil; return }
        let since = veerSince ?? t
        veerSince = since
        guard t - since >= c.sustainS else { return }
        let side: Direction = off > 0 ? .left : .right
        veering = side; lastCueT = t
        veers.append(Veer(atS: since - lengthStart, direction: side, degrees: abs(off)))
        cues.append(side == .left ? .veerLeft : .veerRight)
    }

    /// Stops guidance until the next length and marks this one's veering as not measured.
    private mutating func distrust(_ cues: inout [Cue]) {
        if trusted { cues.append(.paused) }
        trusted = false; veering = nil; veerSince = nil; recoverSince = nil
    }

    private mutating func trackStillness(_ s: MotionSample) {
        if s.accel < 0.1 && s.rotation < 0.3 {
            let since = stillSince ?? s.t
            stillSince = since
            if s.t - since >= 3, rest == nil || rest?.end != nil { rest = (since, nil) }
        } else {
            stillSince = nil
            if let r = rest, r.end == nil { rest = (r.start, s.t) }
        }
    }

    private mutating func countStrokes(_ s: MotionSample) {
        accelMean += (s.accel - accelMean) * 0.02
        if s.accel > accelMean + 0.12, !strokeHigh, s.t - lastStrokeT > 0.6 {
            strokeHigh = true; lastStrokeT = s.t; strokeTimes.append(s.t)
        } else if s.accel < accelMean { strokeHigh = false }
    }

    private mutating func finishLength(turnT: Double) {
        // A stop only counts as rest at the wall if the turn follows it straight away.
        if let r = rest, let end = r.end, r.start - lengthStart > c.minLengthS, turnT - end < 6 {
            closeLength(end: r.start, restAfter: end - r.start)
            lengthStart = end
        } else {
            closeLength(end: turnT, restAfter: 0)
            lengthStart = turnT
        }
    }

    private mutating func closeLength(end: Double, restAfter: Double) {
        let strokes = strokeTimes.filter { $0 <= end }.count
        strokeTimes.removeAll { $0 <= end + restAfter }
        lengths.append(SwimLength(durationS: end - lengthStart, restAfterS: restAfter,
                                  strokes: strokes > 0 ? strokes : nil, veers: trusted && reference != nil ? veers : nil))
        reference = nil; trusted = true; turnSince = nil; lowAgreementSince = nil
        veering = nil; veerSince = nil; recoverSince = nil; veers = []; rest = nil
    }

    private func degrees(_ a: Double) -> Double { atan2(sin(a), cos(a)) * 180 / .pi }
}
