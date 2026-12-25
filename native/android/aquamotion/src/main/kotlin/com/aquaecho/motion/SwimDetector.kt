package com.aquaecho.motion

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * One reading, already reduced to what detection needs. Keep in step with SwimDetector.swift.
 *
 * [yaw] is in radians, positive anticlockwise seen from above. Android's azimuth runs clockwise, so negate it.
 * [accel] is a magnitude in g without gravity, and [rotation] a magnitude in rad/s.
 */
data class MotionSample(val t: Double, val yaw: Double, val accel: Double, val rotation: Double)

enum class Direction(val id: String) { LEFT("left"), RIGHT("right") }

enum class Cue(val id: String) {
    VEER_LEFT("veer-left"), VEER_RIGHT("veer-right"), ON_COURSE("on-course"), LENGTH("length"), PAUSED("paused")
}

data class Veer(val atS: Double, val direction: Direction, val degrees: Double)

/** [strokes] and [veers] are null when not measured. */
data class SwimLength(val durationS: Double, val restAfterS: Double, val strokes: Int?, val veers: List<Veer>?)

data class DetectorConfig(
    val veerThresholdDeg: Double = 15.0,
    /** Long enough to average out whole stroke cycles. */
    val headingWindowS: Double = 2.5,
    /** Ignore the glide after each turn before fixing the length's heading. */
    val settleS: Double = 3.0,
    val sustainS: Double = 1.0,
    val repeatCueS: Double = 4.0,
    val minLengthS: Double = 8.0,
    val maxGapS: Double = 0.5,
    /** Below this, headings in the window disagree too much to trust. 0 to 1. */
    val minAgreement: Double = 0.6,
)

/** Turns motion samples into lengths and cues. Pure logic: no sensors, clocks or threads. */
class SwimDetector(private val c: DetectorConfig = DetectorConfig()) {
    private class Point(val t: Double, val x: Double, val y: Double)
    private class Rest(val start: Double, var end: Double? = null)

    private val window = ArrayDeque<Point>()
    private var lastT: Double? = null

    private var lengthStart = 0.0
    private var reference: Double? = null
    private var trusted = true
    private var lowAgreementSince: Double? = null

    private var turnSince: Double? = null
    private var veerSince: Double? = null
    private var recoverSince: Double? = null
    private var veering: Direction? = null
    private var lastCueT = 0.0
    private val veers = mutableListOf<Veer>()

    private var stillSince: Double? = null
    private var rest: Rest? = null

    private var accelMean = 0.0
    private var strokeHigh = false
    private var lastStrokeT = Double.NEGATIVE_INFINITY
    /** Times, not a count: a turn is confirmed late, and strokes since then belong to the next length. */
    private val strokeTimes = mutableListOf<Double>()

    private val done = mutableListOf<SwimLength>()
    val lengths: List<SwimLength> get() = done

    fun add(s: MotionSample): List<Cue> {
        val last = lastT
        if (last == null) {
            lastT = s.t; lengthStart = s.t; accelMean = s.accel
            return emptyList()
        }
        if (s.t <= last) return emptyList()
        lastT = s.t
        val cues = mutableListOf<Cue>()
        if (s.t - last > c.maxGapS) { window.clear(); distrust(cues) }

        trackStillness(s)
        countStrokes(s)

        window.addLast(Point(s.t, cos(s.yaw), sin(s.yaw)))
        while (s.t - window.first().t > c.headingWindowS) window.removeFirst()
        if (s.t - window.first().t <= c.headingWindowS * 0.8) return cues
        val x = window.sumOf { it.x } / window.size
        val y = window.sumOf { it.y } / window.size
        val heading = atan2(y, x)
        val agreement = sqrt(x * x + y * y)
        val elapsed = s.t - lengthStart

        val ref = reference
        if (ref == null) {
            if (elapsed >= c.settleS + c.headingWindowS && agreement >= c.minAgreement) reference = heading
            return cues
        }
        val off = degrees(heading - ref)

        // A turn swings the heading round, so agreement always drops briefly. Check for one first.
        if (abs(off) > 120 && elapsed > c.minLengthS) {
            val since = turnSince ?: s.t
            turnSince = since
            if (s.t - since >= c.sustainS) {
                finishLength(since - c.headingWindowS / 2)
                cues += Cue.LENGTH
            }
            return cues
        }
        turnSince = null

        if (agreement < c.minAgreement) {
            val since = lowAgreementSince ?: s.t
            lowAgreementSince = since
            if (s.t - since > c.headingWindowS) distrust(cues)
            veerSince = null
            return cues
        }
        lowAgreementSince = null
        if (trusted && abs(off) < 90) trackVeer(off, s.t, cues)
        return cues
    }

    /** Call once when the swimmer stops. Drops a trailing fragment too short to be a length. */
    fun finish(): List<SwimLength> {
        val end = lastT ?: return lengths
        val stop = rest?.takeIf { it.end == null }?.start ?: end
        if (stop - lengthStart > c.minLengthS) closeLength(stop, 0.0)
        return lengths
    }

    private fun cueFor(side: Direction) = if (side == Direction.LEFT) Cue.VEER_LEFT else Cue.VEER_RIGHT

    private fun trackVeer(off: Double, t: Double, cues: MutableList<Cue>) {
        val side = veering
        if (side != null) {
            if (abs(off) > c.veerThresholdDeg) {
                recoverSince = null
                veers[veers.lastIndex] = veers.last().let { it.copy(degrees = max(it.degrees, abs(off))) }
                if (t - lastCueT >= c.repeatCueS) { lastCueT = t; cues += cueFor(side) }
            } else if (abs(off) < c.veerThresholdDeg / 2) {
                val since = recoverSince ?: t
                recoverSince = since
                if (t - since >= c.sustainS) { veering = null; recoverSince = null; veerSince = null; cues += Cue.ON_COURSE }
            }
            return
        }
        if (abs(off) <= c.veerThresholdDeg) { veerSince = null; return }
        val since = veerSince ?: t
        veerSince = since
        if (t - since < c.sustainS) return
        val new = if (off > 0) Direction.LEFT else Direction.RIGHT
        veering = new; lastCueT = t
        veers += Veer(since - lengthStart, new, abs(off))
        cues += cueFor(new)
    }

    /** Stops guidance until the next length and marks this one's veering as not measured. */
    private fun distrust(cues: MutableList<Cue>) {
        if (trusted) cues += Cue.PAUSED
        trusted = false; veering = null; veerSince = null; recoverSince = null
    }

    private fun trackStillness(s: MotionSample) {
        if (s.accel < 0.1 && s.rotation < 0.3) {
            val since = stillSince ?: s.t
            stillSince = since
            if (s.t - since >= 3 && rest.let { it == null || it.end != null }) rest = Rest(since)
        } else {
            stillSince = null
            rest?.let { if (it.end == null) it.end = s.t }
        }
    }

    private fun countStrokes(s: MotionSample) {
        accelMean += (s.accel - accelMean) * 0.02
        if (s.accel > accelMean + 0.12 && !strokeHigh && s.t - lastStrokeT > 0.6) {
            strokeHigh = true; lastStrokeT = s.t; strokeTimes += s.t
        } else if (s.accel < accelMean) strokeHigh = false
    }

    private fun finishLength(turnT: Double) {
        // A stop only counts as rest at the wall if the turn follows it straight away.
        val r = rest
        val end = r?.end
        if (r != null && end != null && r.start - lengthStart > c.minLengthS && turnT - end < 6) {
            closeLength(r.start, end - r.start)
            lengthStart = end
        } else {
            closeLength(turnT, 0.0)
            lengthStart = turnT
        }
    }

    private fun closeLength(end: Double, restAfter: Double) {
        val strokes = strokeTimes.count { it <= end }
        strokeTimes.removeAll { it <= end + restAfter }
        done += SwimLength(end - lengthStart, restAfter, strokes.takeIf { it > 0 }, if (trusted && reference != null) veers.toList() else null)
        reference = null; trusted = true; turnSince = null; lowAgreementSince = null
        veering = null; veerSince = null; recoverSince = null; veers.clear(); rest = null
    }

    private fun degrees(a: Double) = atan2(sin(a), cos(a)) * 180 / PI

    companion object { const val VERSION = "1" }
}
