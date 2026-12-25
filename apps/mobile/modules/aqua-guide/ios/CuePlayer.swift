import AquaMotion
import AVFoundation
import CoreHaptics

/// Plays a cue's rhythm as vibration, and as a tone when earphones are connected.
final class CuePlayer {
  private var haptics: CHHapticEngine?
  private let audio = AVAudioEngine()
  private let player = AVAudioPlayerNode()
  private let format = AVAudioFormat(standardFormatWithSampleRate: 44_100, channels: 2)!

  init() {
    audio.attach(player)
    audio.connect(player, to: audio.mainMixerNode, format: format)
  }

  /// Safe to call before every cue: calls and other apps can stop both engines at any time.
  func play(_ cue: Cue, vibration: Bool, sound: Bool) throws {
    var problem: Error?
    // One failing must not silence the other.
    if sound, hasEarphones { do { try playSound(cue) } catch { problem = error } }
    if vibration { do { try vibrate(cue) } catch { problem = error } }
    if let problem { throw problem }
  }

  func stop() {
    player.stop()
    audio.stop()
    haptics?.stop()
    haptics = nil
    try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
  }

  /// The loudspeaker is no use under water and disturbs others.
  private var hasEarphones: Bool {
    let speakers: Set<AVAudioSession.Port> = [.builtInSpeaker, .builtInReceiver]
    return AVAudioSession.sharedInstance().currentRoute.outputs.contains { !speakers.contains($0.portType) }
  }

  private func vibrate(_ cue: Cue) throws {
    guard CHHapticEngine.capabilitiesForHardware().supportsHaptics else { return }
    if haptics == nil {
      haptics = try CHHapticEngine()
      haptics?.playsHapticsOnly = true
    }
    try haptics?.start()
    var events: [CHHapticEvent] = [], at = 0.0
    for (i, ms) in cue.pattern.enumerated() {
      let seconds = Double(ms) / 1000
      if i % 2 == 0 {
        events.append(CHHapticEvent(eventType: .hapticContinuous, parameters: [
          CHHapticEventParameter(parameterID: .hapticIntensity, value: 1),
          CHHapticEventParameter(parameterID: .hapticSharpness, value: 0.6),
        ], relativeTime: at, duration: seconds))
      }
      at += seconds
    }
    try haptics?.makePlayer(with: CHHapticPattern(events: events, parameters: [])).start(atTime: CHHapticTimeImmediate)
  }

  private func playSound(_ cue: Cue) throws {
    let session = AVAudioSession.sharedInstance()
    try session.setCategory(.playback, options: .mixWithOthers)
    try session.setActive(true)
    if !audio.isRunning { try audio.start() }
    let total = cue.pattern.reduce(0, +)
    let frames = AVAudioFrameCount(Double(total) / 1000 * format.sampleRate)
    guard let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: frames), let channels = buffer.floatChannelData else { return }
    buffer.frameLength = frames
    let left: Float = cue.pan > 0 ? 0 : 1, right: Float = cue.pan < 0 ? 0 : 1
    var frame = 0
    for (i, ms) in cue.pattern.enumerated() {
      let count = min(Int(Double(ms) / 1000 * format.sampleRate), Int(frames) - frame)
      for n in 0..<count {
        // Short fades stop the tone clicking.
        let fade = min(1, Float(min(n, count - n)) / 220)
        let value = i % 2 == 0 ? Float(sin(2 * .pi * cue.hz * Double(n) / format.sampleRate)) * 0.8 * fade : 0
        channels[0][frame + n] = value * left
        channels[1][frame + n] = value * right
      }
      frame += count
    }
    player.scheduleBuffer(buffer, at: nil, options: .interrupts)
    player.play()
  }
}
