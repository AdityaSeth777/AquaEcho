import AquaMotion
import WatchKit

/// watchOS offers set taps, not custom vibration, so each cue keeps its rhythm and uses the nearest tap for each pulse.
@MainActor enum Haptics {
  private static var playing: Task<Void, Never>?

  static func play(_ cue: Cue) {
    playing?.cancel()
    playing = Task {
      for (i, ms) in cue.pattern.enumerated() {
        if i % 2 == 0 { tap(ms) }
        do { try await Task.sleep(for: .milliseconds(ms)) } catch { return }
      }
    }
  }

  static func start() { WKInterfaceDevice.current().play(.start) }
  static func tick() { WKInterfaceDevice.current().play(.click) }

  private static func tap(_ ms: Int) {
    WKInterfaceDevice.current().play(ms >= 400 ? .notification : ms >= 150 ? .start : .click)
  }
}
