#if os(iOS) || os(watchOS)
import CoreMotion
import Foundation

/// Which way the device lies along the swimmer.
public enum BodyAxis: Sendable {
  /// A phone at the waist, long side in line with the body.
  case longSide
  /// A watch: the axis across its screen runs along the forearm.
  case forearm
}

/// Reads the motion sensors 50 times a second and runs the shared detector on them.
public final class SwimSensors: @unchecked Sendable {
  private let axis: BodyAxis
  private let source: String
  private let motion = CMMotionManager()
  /// One at a time: the detector is not thread-safe.
  private let queue: OperationQueue = {
    let q = OperationQueue()
    q.maxConcurrentOperationCount = 1
    q.qualityOfService = .userInitiated
    return q
  }()
  private var run: SwimRun?
  private var startedAt = Date()
  private var recording: FileHandle?
  private var recordingURL: URL?
  private var lengths = 0

  public init(axis: BodyAxis, source: String) { self.axis = axis; self.source = source }

  public var isAvailable: Bool { motion.isDeviceMotionAvailable }

  public func start(cues: CueSettings, record: Bool, onCues: @escaping ([Cue]) -> Void, onLengths: @escaping (Int) -> Void, onProblem: @escaping (String) -> Void) throws {
    motion.stopDeviceMotionUpdates()
    startedAt = Date()
    lengths = 0
    run = SwimRun(settings: cues)
    (recording, recordingURL) = (nil, nil)
    if record {
      let url = FileManager.default.temporaryDirectory.appendingPathComponent("swim-\(Int(startedAt.timeIntervalSince1970)).csv")
      try Data("t,yaw,accel,rotation,x,y,z\n".utf8).write(to: url)
      recording = try FileHandle(forWritingTo: url)
      try recording?.seekToEnd()
      recordingURL = url
    }
    motion.deviceMotionUpdateInterval = 1 / 50
    // No magnetometer: steel in pool walls bends it. Slow drift is fine, as each length sets its own heading.
    motion.startDeviceMotionUpdates(using: .xArbitraryZVertical, to: queue) { [weak self] sample, error in
      guard let self else { return }
      if error != nil {
        self.motion.stopDeviceMotionUpdates()
        return onProblem("Motion sensors stopped. Guidance is off.")
      }
      guard let sample else { return }
      // The matrix turns level directions into device ones, so its rows are the device's axes seen from outside.
      let m = sample.attitude.rotationMatrix
      let (x, y, z) = self.axis == .longSide ? (m.m21, m.m22, m.m23) : (m.m11, m.m12, m.m13)
      let (a, r) = (sample.userAcceleration, sample.rotationRate)
      let accel = (a.x * a.x + a.y * a.y + a.z * a.z).squareRoot()
      let rotation = (r.x * r.x + r.y * r.y + r.z * r.z).squareRoot()
      let cues = self.run?.add(t: sample.timestamp, x: x, y: y, accel: accel, rotation: rotation) ?? []
      if !cues.isEmpty { onCues(cues) }
      if let n = self.run?.lengthCount, n != self.lengths { self.lengths = n; onLengths(n) }
      if let recording = self.recording {
        let row = String(format: "%.4f,%.4f,%.4f,%.4f,%.4f,%.4f,%.4f\n", sample.timestamp, atan2(y, x), accel, rotation, x, y, z)
        try? recording.write(contentsOf: Data(row.utf8))
      }
    }
  }

  /// The lengths counted up to now. Call it only from `onLengths`, which runs where the detector does.
  public func soFar(pool: PoolSize, appVersion: String) -> SwimPayload? {
    run?.soFar(startedAt: startedAt, pool: pool, source: source, appVersion: appVersion)
  }

  public func finish(pool: PoolSize, appVersion: String) async -> (swim: SwimPayload?, recording: URL?) {
    motion.stopDeviceMotionUpdates()
    return await withCheckedContinuation { done in
      // Behind any samples still waiting, so none are lost.
      queue.addOperation {
        try? self.recording?.close()
        let swim = self.run?.finish(startedAt: self.startedAt, pool: pool, source: self.source, appVersion: appVersion)
        let url = self.recordingURL
        (self.run, self.recording, self.recordingURL) = (nil, nil, nil)
        done.resume(returning: (swim, url))
      }
    }
  }
}
#endif
