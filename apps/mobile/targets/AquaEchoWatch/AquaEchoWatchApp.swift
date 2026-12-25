import AquaMotion
import SwiftUI

@main struct AquaEchoWatchApp: App {
  @State private var model = WatchModel()
  @Environment(\.scenePhase) private var scene

  var body: some Scene {
    WindowGroup {
      Group {
        switch model.phase {
        case .ready: NavigationStack { HomeView() }
        case .countdown(let left): CountdownView(left: left)
        case .swimming: SwimmingView()
        case .saving: ProgressView("Saving")
        case .done(let message): DoneView(message: message)
        }
      }
      .environment(model)
      .tint(.signal)
    }
    .onChange(of: scene) { if scene == .active, model.phase == .ready { Task { await model.refresh() } } }
  }
}

extension Color { static let signal = Color(red: 1, green: 212 / 255, blue: 0) }

/// Yellow with black text: 14 to 1 contrast.
struct SignalButton: ButtonStyle {
  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .font(.title3.weight(.heavy))
      .frame(maxWidth: .infinity, minHeight: 64)
      .foregroundStyle(configuration.isPressed ? Color.signal : .black)
      .background(configuration.isPressed ? Color.black : .signal, in: RoundedRectangle(cornerRadius: 16))
      .overlay(RoundedRectangle(cornerRadius: 16).stroke(Color.signal, lineWidth: 3))
  }
}

struct HomeView: View {
  @Environment(WatchModel.self) private var model
  @AppStorage("understood") private var understood = false
  @State private var explaining = false

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 12) {
        Button("Start swim") { if understood { model.start() } else { explaining = true } }.buttonStyle(SignalButton())
        if let notice = model.notice { Text(notice).fontWeight(.bold) }
        if !model.cues.vibration { Text("Vibration is off in your settings, so this watch gives no cues.").fontWeight(.bold) }
        NavigationLink("Pool: \(model.pool.name)") { PoolView() }
        NavigationLink("Practise the cues") { PractiseView() }
        Toggle("Record motion for testing", isOn: Bindable(model).record).accessibilityHint("Sends the recording to your iPhone only")
        NavigationLink("Your account") { AccountView() }
        if model.waiting > 0 { Text("\(model.waiting) \(model.waiting == 1 ? "swim" : "swims") waiting to upload") }
      }
    }
    .navigationTitle("AquaEcho")
    .sheet(isPresented: $explaining) {
      ScrollView {
        VStack(alignment: .leading, spacing: 12) {
          Text("Before you swim").font(.headline).accessibilityAddTraits(.isHeader)
          Text("AquaEcho does not detect walls, lane ropes or other swimmers. Swim with your tapper, coach or lifeguard as usual.").fontWeight(.bold)
          Text("Guidance has not been tested in a pool yet, so treat it as an experiment.")
          Button("I understand") { understood = true; explaining = false; model.start() }.buttonStyle(SignalButton())
        }
      }
    }
  }
}

struct CountdownView: View {
  @Environment(WatchModel.self) private var model
  let left: Int
  var body: some View {
    VStack {
      Text("\(left)").font(.system(size: 90, weight: .heavy)).minimumScaleFactor(0.5).accessibilityLabel("Starting in \(left)")
      Button("Cancel") { model.cancel() }
    }
  }
}

struct SwimmingView: View {
  @Environment(WatchModel.self) private var model
  @State private var asking = false
  var body: some View {
    ScrollView {
      VStack(spacing: 8) {
        VStack {
          Text("\(model.lengths)").font(.system(size: 80, weight: .heavy)).minimumScaleFactor(0.5)
          Text(model.lengths == 1 ? "length" : "lengths").font(.title3)
        }.accessibilityElement(children: .combine)
        if let notice = model.notice { Text(notice).fontWeight(.bold) }
        Text(model.lastCue.map { "Last cue: \($0.label)" } ?? "No cues yet")
        Button("Finish") { asking = true }.buttonStyle(SignalButton())
      }
    }
    .confirmationDialog("Finish this swim?", isPresented: $asking, titleVisibility: .visible) {
      Button("Finish swim") { Task { await model.finish() } }
      Button("Keep swimming", role: .cancel) {}
    }
  }
}

struct DoneView: View {
  @Environment(WatchModel.self) private var model
  let message: String
  var body: some View {
    ScrollView {
      VStack(spacing: 12) {
        Text(message).font(.title3.weight(.bold))
        Button("Done") { model.dismiss() }.buttonStyle(SignalButton())
      }
    }
  }
}

struct PoolView: View {
  @Environment(WatchModel.self) private var model
  private static let usual = [PoolSize(length: 25, units: "metres"), PoolSize(length: 50, units: "metres"), PoolSize(length: 25, units: "yards")]
  var body: some View {
    let all = Self.usual.contains(model.pool) ? Self.usual : [model.pool] + Self.usual
    List(all, id: \.name) { p in
      Button { model.pool = p } label: {
        HStack { Text(p.name); Spacer(); if p == model.pool { Image(systemName: "checkmark").accessibilityHidden(true) } }
      }.accessibilityAddTraits(p == model.pool ? .isSelected : [])
    }.navigationTitle("Pool length")
  }
}
extension PoolSize { var name: String { "\(length.formatted()) \(units)" } }

struct PractiseView: View {
  var body: some View {
    List(Cue.all, id: \.self) { cue in
      Button { Haptics.play(cue) } label: {
        VStack(alignment: .leading) { Text(cue.label).fontWeight(.bold); Text(cue.meaning) }
      }.accessibilityHint("Plays the vibration")
    }.navigationTitle("Cues")
  }
}

struct AccountView: View {
  @Environment(WatchModel.self) private var model
  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 12) {
        switch model.account {
        case .paired(let s): Text("Paired with \(s.displayName)").font(.headline); UnpairButton()
        case .waiting: Text("Paired. Your settings arrive when the watch is online."); UnpairButton()
        case .unpaired where model.canPair:
          Text("In the AquaEcho phone app, open Settings and choose Connect my watch. Or use a code.")
          NavigationLink("Show a code") { CodeView() }
        case .unpaired: Text("This test build has no server address, so it cannot pair. Swims stay on the watch.")
        }
      }
    }.navigationTitle("Account")
  }
}

private struct UnpairButton: View {
  @Environment(WatchModel.self) private var model
  @State private var asking = false
  var body: some View {
    Button("Unpair", role: .destructive) { asking = true }
      .confirmationDialog("Unpair this watch?", isPresented: $asking, titleVisibility: .visible) {
        Button("Unpair", role: .destructive) { Task { await model.unpair() } }
      } message: { Text("Swims still waiting stay on the watch until the same person pairs again. Also remove the watch in your account on the phone or website.") }
  }
}

struct CodeView: View {
  @Environment(WatchModel.self) private var model
  @State private var code: String?
  @State private var problem: String?
  @State private var attempt = 0
  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 12) {
        if model.account != .unpaired { Text("Paired.").font(.title3.weight(.bold)) } else if let problem {
          Text(problem).fontWeight(.bold)
          Button("Get a new code") { attempt += 1 }.buttonStyle(SignalButton())
        } else if let code {
          Text(code.prefix(4) + " " + code.suffix(4)).font(.system(.title2, design: .monospaced).weight(.heavy)).minimumScaleFactor(0.6).lineLimit(1).speechSpellsOutCharacters()
          Text("Enter this in AquaEcho on your phone or the website, under Settings, Watches. Keep this screen open.")
        } else { ProgressView("Getting a code") }
      }
    }
    .task(id: attempt) {
      (code, problem) = (nil, nil)
      do { try await model.pair { code = $0 } } catch is CancellationError {} catch APIError.refused(let message) { problem = message } catch {
        problem = "Could not reach AquaEcho. Check the watch is online."
      }
    }
  }
}
