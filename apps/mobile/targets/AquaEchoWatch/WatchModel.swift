import AquaMotion
import SwiftUI
import WatchKit

@MainActor @Observable final class WatchModel {
  enum Phase: Equatable { case ready, countdown(Int), swimming, saving, done(String) }

  private(set) var phase = Phase.ready
  private(set) var account = WatchAccount.State.unpaired
  private(set) var lengths = 0
  private(set) var lastCue: Cue?
  private(set) var waiting = 0
  private(set) var notice: String?
  /// For testing guidance. Off unless the swimmer turns it on.
  var record = UserDefaults.standard.bool(forKey: "record") { didSet { UserDefaults.standard.set(record, forKey: "record") } }
  var pool = PoolSize(length: 25, units: "metres")

  static let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "unknown"
  /// nil in a build made without a server address. Guidance still works.
  private let api = (Bundle.main.object(forInfoDictionaryKey: "AquaEchoAPI") as? String).flatMap { $0.isEmpty ? nil : URL(string: $0) }.map { WatchAPI(base: $0) }
  private let queue = SwimQueue(root: URL.applicationSupportDirectory.appending(path: "swims"))
  private let pairing: WatchAccount?
  private let sensors = SwimSensors(axis: .forearm, source: "apple-watch")
  private let workout = SwimWorkout()
  private var phone: PhoneLink?
  private var countdown: Task<Void, Never>?
  private var current: (id: UUID, uid: String?, pool: PoolSize)?

  var canPair: Bool { api != nil }
  var cues: CueSettings { if case .paired(let s) = account { s.cues } else { CueSettings() } }
  private var uid: String? { if case .paired(let s) = account { s.uid } else { nil } }

  init() {
    pairing = api.map { [queue] in WatchAccount(api: $0, queue: queue, store: DeviceStore()) }
    if let recovered = try? queue.recoverDrafts(), recovered > 0 { notice = "Your last swim was cut off. The lengths counted before that are saved." }
    phone = PhoneLink { [weak self] token in try await self?.connect(token) }
    Task {
      await workout.closeLeftover()
      await refresh()
    }
  }

  // MARK: Pairing and uploads

  private func connect(_ token: String) async throws {
    guard let pairing else { throw APIError.temporary }
    try await pairing.connect(token: token)
    notice = nil
    account = await pairing.state
    // The phone is waiting for an answer, so settings follow on their own.
    Task { await refresh() }
  }

  func refresh() async {
    guard let pairing else { return }
    let before = await pairing.state
    if case .paired = before, account != before { show(before) }
    do { show(try await pairing.sync()) } catch APIError.unpaired {
      account = .unpaired
      notice = "This watch was removed from your account. Swims stay on it until you pair again."
    } catch { notice = "Swims could not be sent. They are still on this watch." }
    waiting = queue.waiting(uid: uid)
  }

  private func show(_ state: WatchAccount.State) {
    // A pool chosen on the watch lasts until the profile itself changes.
    if case .paired(let new) = state {
      if case .paired(let old) = account, old.pool == new.pool {} else { pool = new.pool }
    }
    account = state
  }

  /// Shows a code, then waits until it is approved on the phone or website.
  func pair(show code: (String) -> Void) async throws {
    guard let api else { return }
    let p = try await api.startPairing(kind: "apple-watch")
    code(p.code)
    while true {
      try await Task.sleep(for: .seconds(5))
      do { if let token = try await api.claim(p) { return try await connect(token) } } catch APIError.temporary {}
    }
  }

  func unpair() async {
    try? await pairing?.forget()
    account = .unpaired
    waiting = queue.waiting(uid: nil)
  }

  // MARK: Swimming

  func start() {
    guard phase == .ready else { return }
    notice = nil
    (lengths, lastCue) = (0, nil)
    let swim = (id: UUID(), uid: uid, pool: pool), cues = cues
    current = swim
    phase = .countdown(10)
    countdown = Task {
      do {
        guard sensors.isAvailable else { throw SensorError() }
        try await workout.open(pool: swim.pool) { [weak self] in self?.sessionLost() }
        for left in stride(from: 10, to: 0, by: -1) {
          phase = .countdown(left)
          if [10, 5, 3, 2, 1].contains(left) { announce("\(left)") }
          if left <= 3 { Haptics.tick() }
          try await Task.sleep(for: .seconds(1))
        }
        try await workout.begin(id: swim.id)
        try Task.checkCancellation()
        try startSensors(swim, cues)
        phase = .swimming
        Haptics.start()
        announce("Go")
        // Stops water from tapping the screen. Holding the Digital Crown unlocks it.
        WKInterfaceDevice.current().enableWaterLock()
      } catch {
        try? await workout.close(save: false)
        phase = .ready
        if !(error is CancellationError) { notice = Self.explain(error) }
      }
    }
  }

  private func startSensors(_ swim: (id: UUID, uid: String?, pool: PoolSize), _ cues: CueSettings) throws {
    let (sensors, queue) = (sensors, queue)
    try sensors.start(cues: cues, record: record, onCues: { [weak self] list in
      // Two cues at once would blur into one rhythm. The last is the most recent.
      guard let cue = list.last else { return }
      Task { @MainActor in
        self?.lastCue = cue
        if cues.vibration { Haptics.play(cue) }
      }
    }, onLengths: { [weak self] n in
      if let swimSoFar = sensors.soFar(pool: swim.pool, appVersion: Self.version) { try? queue.saveDraft(swimSoFar, uid: swim.uid, id: swim.id) }
      Task { @MainActor in self?.lengths = n }
    }, onProblem: { [weak self] message in
      Task { @MainActor in
        self?.notice = message
        Haptics.play(.paused)
      }
    })
  }

  func cancel() { countdown?.cancel() }

  func finish(because reason: String? = nil) async {
    guard phase == .swimming, let swim = current else { return }
    phase = .saving
    let (result, recording) = await sensors.finish(pool: swim.pool, appVersion: Self.version)
    var message = "No whole length was counted, so there is nothing to save."
    if let result {
      do {
        try queue.add(result, uid: swim.uid, id: swim.id)
        message = "\(result.lengths.count) \(result.lengths.count == 1 ? "length" : "lengths") saved."
      } catch { message = "This swim could not be saved. The watch may be out of space." }
    }
    if let recording { do { try phone?.send(recording: recording) } catch { message += " The motion recording could not be kept." } }
    do { try await workout.close(save: result != nil) } catch { message += " It could not be added to Apple Health." }
    phase = .done([reason, message].compactMap { $0 }.joined(separator: " "))
    announce(message)
    await refresh()
  }

  func dismiss() { phase = .ready }

  /// The system ended the workout, so vibration stops too. Never let that pass in silence.
  private func sessionLost() {
    if phase == .swimming { Task { await finish(because: "The watch stopped the workout, so guidance ended.") } } else { countdown?.cancel() }
  }

  private struct SensorError: Error {}
  private static func explain(_ error: Error) -> String {
    switch error {
    case is SensorError: "This watch does not have the motion sensors guidance needs."
    case SwimWorkout.Problem.notAllowed:
      "AquaEcho needs permission to save workouts, because the watch only vibrates during one. Allow it in Settings, Health, Apps."
    default: "The workout could not start. End any other workout and try again."
    }
  }
}

@MainActor func announce(_ text: String) { AccessibilityNotification.Announcement(text).post() }
