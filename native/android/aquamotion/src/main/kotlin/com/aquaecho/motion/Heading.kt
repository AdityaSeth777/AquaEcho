package com.aquaecho.motion

import kotlin.math.atan2
import kotlin.math.sqrt

/**
 * Turns device orientation into the heading the detector needs. Keep in step with Heading.swift.
 *
 * Follows one axis of the device (the phone's long side, or the forearm for a watch) as seen from above.
 * Adding up gyroscope turns instead would miss a flip turn, which never rotates about the vertical.
 */
class HeadingTracker {
    private var heldT = Double.NEGATIVE_INFINITY
    private var heldYaw = 0.0

    /**
     * [x], [y]: the axis as a unit vector in a level frame whose third axis points up.
     * Returns null when there is no heading to trust; the detector treats the gap as lost guidance.
     */
    fun sample(t: Double, x: Double, y: Double, accel: Double, rotation: Double): MotionSample? {
        if (sqrt(x * x + y * y) >= MIN_HORIZONTAL) { heldT = t; heldYaw = atan2(y, x) }
        return if (t - heldT <= MAX_HOLD_S) MotionSample(t, heldYaw, accel, rotation) else null
    }

    private companion object {
        /** Near vertical, an axis has no usable heading. */
        const val MIN_HORIZONTAL = 0.35
        /** Strokes carry the arm through vertical, so a short gap is normal. A longer one is reported as lost. */
        const val MAX_HOLD_S = 1.0
    }
}
