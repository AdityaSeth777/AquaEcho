import Foundation
import HealthKit

/// Writes finished swims to Apple Health. It never reads health data.
struct HealthWriter {
  private let store = HKHealthStore()
  private let types: Set<HKSampleType> = [.workoutType(), HKQuantityType(.distanceSwimming)]

  var isAvailable: Bool { HKHealthStore.isHealthDataAvailable() }
  var isAllowed: Bool { isAvailable && types.allSatisfy { store.authorizationStatus(for: $0) == .sharingAuthorized } }
  func request() async throws { try await store.requestAuthorization(toShare: types, read: []) }

  /// The sync identifier makes Health replace an earlier copy instead of adding a second one.
  func save(id: String, start: Date, durationS: Double, distanceM: Double, poolLengthM: Double) async throws {
    let end = start.addingTimeInterval(durationS)
    let config = HKWorkoutConfiguration()
    config.activityType = .swimming
    config.swimmingLocationType = .pool
    config.lapLength = HKQuantity(unit: .meter(), doubleValue: poolLengthM)
    let builder = HKWorkoutBuilder(healthStore: store, configuration: config, device: .local())
    let sync: (String) -> [String: Any] = { [HKMetadataKeySyncIdentifier: $0, HKMetadataKeySyncVersion: 1] }
    try await builder.beginCollection(at: start)
    try await builder.addMetadata(sync("aquaecho-\(id)"))
    try await builder.addSamples([HKQuantitySample(type: HKQuantityType(.distanceSwimming), quantity: HKQuantity(unit: .meter(), doubleValue: distanceM),
                                                   start: start, end: end, metadata: sync("aquaecho-\(id)-distance"))])
    try await builder.endCollection(at: end)
    _ = try await builder.finishWorkout()
  }
}
