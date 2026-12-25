import Foundation
import Testing
@testable import AquaMotion

struct Expected: Decodable { var durations: [Double]; var rests: [Double]?; var strokes: [Int]?; var veers: [[Direction]?]; var cues: [String] }

let fixtures = URL(fileURLWithPath: #filePath).appendingPathComponent("../../../../../../fixtures").standardized
let names = try! FileManager.default.contentsOfDirectory(atPath: fixtures.path).filter { $0.hasSuffix(".csv") }.map { String($0.dropLast(4)) }.sorted()

@Test func fixturesExist() { #expect(names.count >= 8) }

@Test(arguments: names) func matchesFixture(_ name: String) throws {
    let want = try JSONDecoder().decode(Expected.self, from: Data(contentsOf: fixtures.appendingPathComponent("\(name).json")))
    let rows = try String(contentsOf: fixtures.appendingPathComponent("\(name).csv"), encoding: .utf8).split(separator: "\n").dropFirst()
    var detector = SwimDetector()
    var cues: [String] = []
    for row in rows {
        let v = row.split(separator: ",").map { Double($0)! }
        cues += detector.add(MotionSample(t: v[0], yaw: v[1], accel: v[2], rotation: v[3])).map(\.rawValue)
    }
    let got = detector.finish()
    #expect(got.count == want.durations.count)
    for (g, w) in zip(got, want.durations) { #expect(abs(g.durationS - w) < 2.5, "\(g.durationS) vs \(w)") }
    for (g, w) in zip(got, want.rests ?? []) { #expect(abs(g.restAfterS - w) < 2.5, "\(g.restAfterS) vs \(w)") }
    for (g, w) in zip(got, want.strokes ?? []) { #expect(abs((g.strokes ?? 0) - w) <= 2, "\(g.strokes ?? 0) strokes vs \(w)") }
    #expect(got.map { $0.veers?.map(\.direction) } == want.veers)
    // Repeats while still off course are expected; what matters is the order of distinct cues.
    var distinct: [String] = []
    for cue in cues where cue != "length" && cue != distinct.last { distinct.append(cue) }
    #expect(distinct == want.cues)
    #expect(cues.filter { $0 == "length" }.count == want.durations.count - 1)
}

@Test func ignoresRepeatedAndBackwardsTimestamps() {
    var d = SwimDetector()
    for t in [0.0, 0.04, 0.04, 0.02] { _ = d.add(MotionSample(t: t, yaw: 0, accel: 0, rotation: 0)) }
    #expect(d.finish().isEmpty)
}
