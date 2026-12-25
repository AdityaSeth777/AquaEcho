import AquaMotion
import ExpoModulesCore

struct CueOptions: Record {
  @Field var vibration = true
  @Field var audio = true
  @Field var lengthTap = false
  @Field var veerThresholdDeg = 15.0
}
struct PoolOptions: Record {
  @Field var length = 25.0
  @Field var units = "metres"
}

public final class AquaGuideModule: Module {
  private let sensors = SwimSensors(axis: .longSide, source: "iphone")
  private let player = CuePlayer()
  private let health = HealthWriter()
  private let watch = WatchLink()

  public func definition() -> ModuleDefinition {
    Name("AquaGuide")
    Events("onProgress", "onCue", "onProblem")

    OnCreate { self.watch.listen() }
    OnDestroy { self.player.stop() }

    Function("isAvailable") { self.sensors.isAvailable }

    AsyncFunction("startSwim") { (o: CueOptions, record: Bool) in
      let cues = CueSettings(vibration: o.vibration, audio: o.audio, lengthTap: o.lengthTap, veerThresholdDeg: o.veerThresholdDeg)
      var cueFailed = false
      try self.sensors.start(cues: cues, record: record, onCues: { [weak self] list in
        guard let self else { return }
        // Two cues at once would blur into one rhythm. The last is the most recent.
        if let cue = list.last {
          do { try self.player.play(cue, vibration: cues.vibration, sound: cues.audio) } catch {
            if !cueFailed { cueFailed = true; self.sendEvent("onProblem", ["message": "Cues could not be played. Do not rely on guidance."]) }
          }
          self.sendEvent("onCue", ["cue": cue.rawValue])
        }
      }, onLengths: { [weak self] in self?.sendEvent("onProgress", ["lengths": $0]) },
      onProblem: { [weak self] in self?.sendEvent("onProblem", ["message": $0]) })
    }

    AsyncFunction("finishSwim") { (pool: PoolOptions, appVersion: String) async throws -> [String: Any?] in
      let done = await self.sensors.finish(pool: PoolSize(length: pool.length, units: pool.units), appVersion: appVersion)
      self.player.stop()
      let swim = try done.swim.map { String(decoding: try JSONEncoder().encode($0), as: UTF8.self) }
      return ["swim": swim, "recording": done.recording?.absoluteString]
    }

    AsyncFunction("playCue") { (id: String, vibration: Bool, audio: Bool) in
      if let cue = Cue(rawValue: id) { try self.player.play(cue, vibration: vibration, sound: audio) }
    }

    AsyncFunction("watchReachable") { () async -> Bool in await self.watch.isReachable() }
    AsyncFunction("sendWatchToken") { (token: String) async -> Bool in await self.watch.send(token: token) }

    AsyncFunction("watchRecordings") { () -> [String] in self.watch.recordings() }
    AsyncFunction("deleteWatchRecording") { (uri: String) in try self.watch.delete(recording: uri) }

    AsyncFunction("healthAvailable") { () -> Bool in self.health.isAvailable }
    AsyncFunction("healthAllowed") { () -> Bool in self.health.isAllowed }
    AsyncFunction("requestHealth") { () async throws in try await self.health.request() }
    AsyncFunction("saveToHealth") { (id: String, startedAt: String, durationS: Double, distanceM: Double, poolLengthM: Double) async throws in
      let parser = ISO8601DateFormatter()
      let fractional = ISO8601DateFormatter()
      fractional.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
      guard let start = parser.date(from: startedAt) ?? fractional.date(from: startedAt) else { return }
      try await self.health.save(id: id, start: start, durationS: durationS, distanceM: distanceM, poolLengthM: poolLengthM)
    }
  }
}
