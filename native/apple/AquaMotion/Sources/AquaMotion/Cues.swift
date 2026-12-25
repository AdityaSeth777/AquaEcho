import Foundation

extension Cue {
    /// Milliseconds, alternating on and off. The same values as packages/core/src/cues.ts.
    public var pattern: [Int] {
        switch self {
        case .veerLeft: [700]
        case .veerRight: [200, 150, 200]
        case .onCourse, .length: [70]
        case .paused: [90, 90, 90, 90, 90, 90, 90]
        }
    }
    /// -1 is the left ear, 1 the right.
    public var pan: Int { self == .veerLeft ? -1 : self == .veerRight ? 1 : 0 }
    public var hz: Double {
        switch self {
        case .veerLeft: 330
        case .veerRight: 494
        case .onCourse: 660
        case .length: 880
        case .paused: 220
        }
    }
    public var label: String {
        switch self {
        case .veerLeft: "Veering left"
        case .veerRight: "Veering right"
        case .onCourse: "Back on course"
        case .length: "Length counted"
        case .paused: "Guidance paused"
        }
    }
    public var meaning: String {
        switch self {
        case .veerLeft: "One long pulse. Steer right."
        case .veerRight: "Two short pulses. Steer left."
        case .onCourse: "One light tap."
        case .length: "One light tap at the turn, if you switch it on."
        case .paused: "Four quick pulses. AquaEcho has lost track of your heading."
        }
    }
    public static let all: [Cue] = [.veerLeft, .veerRight, .onCourse, .length, .paused]
}
