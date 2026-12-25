import AquaMotion
import HealthKit

/// The pool-swim workout. watchOS only lets an app read sensors and vibrate with the screen off while one is running.
@MainActor final class SwimWorkout: NSObject {
  private let store = HKHealthStore()
  private var session: HKWorkoutSession?
  private var builder: HKLiveWorkoutBuilder?
  private var onLost: (() -> Void)?

  private static let types: Set<HKSampleType> = [
    .workoutType(), HKQuantityType(.distanceSwimming), HKQuantityType(.swimmingStrokeCount), HKQuantityType(.activeEnergyBurned),
  ]

  enum Problem: Error { case notAllowed }

  /// Starts the session, so the watch stays awake through the countdown. Nothing is recorded until `begin`.
  func open(pool: PoolSize, onLost: @escaping () -> Void) async throws {
    guard HKHealthStore.isHealthDataAvailable() else { throw Problem.notAllowed }
    try await store.requestAuthorization(toShare: Self.types, read: [])
    guard store.authorizationStatus(for: .workoutType()) == .sharingAuthorized else { throw Problem.notAllowed }

    let config = HKWorkoutConfiguration()
    config.activityType = .swimming
    config.swimmingLocationType = .pool
    config.lapLength = HKQuantity(unit: pool.units == "yards" ? .yard() : .meter(), doubleValue: pool.length)
    let session = try HKWorkoutSession(healthStore: store, configuration: config)
    let builder = session.associatedWorkoutBuilder()
    builder.dataSource = HKLiveWorkoutDataSource(healthStore: store, workoutConfiguration: config)
    session.delegate = self
    self.onLost = onLost
    (self.session, self.builder) = (session, builder)
    session.startActivity(with: Date())
  }

  func begin(id: UUID) async throws {
    guard let builder else { return }
    try await builder.beginCollection(at: Date())
    try await builder.addMetadata([HKMetadataKeySyncIdentifier: "aquaecho-\(id.uuidString.lowercased())", HKMetadataKeySyncVersion: 1])
  }

  /// Apple Health gets the workout only when AquaEcho saved a swim too.
  func close(save: Bool) async throws {
    guard let session, let builder else { return }
    (self.session, self.builder, onLost) = (nil, nil, nil)
    session.end()
    guard save else { return builder.discardWorkout() }
    try await builder.endCollection(at: Date())
    _ = try await builder.finishWorkout()
  }

  /// After a crash watchOS hands the old session back. Its guidance is gone, so it only needs closing.
  func closeLeftover() async {
    guard session == nil, let old = try? await store.recoverActiveWorkoutSession() else { return }
    let builder = old.associatedWorkoutBuilder()
    old.end()
    try? await builder.endCollection(at: Date())
    _ = try? await builder.finishWorkout()
  }

  private func lost(_ s: ObjectIdentifier) {
    guard let session, ObjectIdentifier(session) == s else { return }
    onLost?()
  }
}

extension SwimWorkout: HKWorkoutSessionDelegate {
  nonisolated func workoutSession(_ s: HKWorkoutSession, didChangeTo to: HKWorkoutSessionState, from: HKWorkoutSessionState, date: Date) {
    let id = ObjectIdentifier(s)
    if to == .ended || to == .stopped { Task { @MainActor in self.lost(id) } }
  }
  nonisolated func workoutSession(_ s: HKWorkoutSession, didFailWithError error: Error) {
    let id = ObjectIdentifier(s)
    Task { @MainActor in self.lost(id) }
  }
}
