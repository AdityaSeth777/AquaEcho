import Foundation

/// Turns device orientation into the heading the detector needs. Keep in step with Heading.kt.
///
/// Follows one axis of the device (the phone's long side, or the forearm for a watch) as seen from above.
/// Adding up gyroscope turns instead would miss a flip turn, which never rotates about the vertical.
public struct HeadingTracker {
    /// Near vertical, an axis has no usable heading.
    static let minHorizontal = 0.35
    /// Strokes carry the arm through vertical, so a short gap is normal. A longer one is reported as lost.
    static let maxHoldS = 1.0

    private var held: (t: Double, yaw: Double)?
    public init() {}

    /// `x`, `y`: the axis as a unit vector in a level frame whose third axis points up.
    /// Returns nil when there is no heading to trust; the detector treats the gap as lost guidance.
    public mutating func sample(t: Double, x: Double, y: Double, accel: Double, rotation: Double) -> MotionSample? {
        if (x * x + y * y).squareRoot() >= Self.minHorizontal { held = (t, atan2(y, x)) }
        guard let held, t - held.t <= Self.maxHoldS else { return nil }
        return MotionSample(t: t, yaw: held.yaw, accel: accel, rotation: rotation)
    }
}
