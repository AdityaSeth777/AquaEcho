package com.aquaecho.motion

import java.time.Instant
import java.time.ZoneId
import java.time.temporal.ChronoUnit
import kotlin.math.max
import kotlin.math.min
import kotlin.math.round
import org.json.JSONArray
import org.json.JSONObject

data class PoolSize(val length: Double, val units: String)
data class CueSettings(val vibration: Boolean = true, val audio: Boolean = true, val lengthTap: Boolean = false, val veerThresholdDeg: Double = 15.0)

/** The parts of the profile a watch needs. */
data class SwimmerSettings(val uid: String, val displayName: String, val pool: PoolSize, val cues: CueSettings) {
    fun toJson(): String = JSONObject()
        .put("uid", uid).put("displayName", displayName)
        .put("pool", JSONObject().put("length", pool.length).put("units", pool.units))
        .put("cues", JSONObject().put("vibration", cues.vibration).put("audio", cues.audio).put("lengthTap", cues.lengthTap).put("veerThresholdDeg", cues.veerThresholdDeg))
        .toString()

    companion object {
        fun parse(json: String): SwimmerSettings {
            val o = JSONObject(json)
            val pool = o.getJSONObject("pool")
            val c = o.getJSONObject("cues")
            return SwimmerSettings(
                o.getString("uid"), o.getString("displayName"), PoolSize(pool.getDouble("length"), pool.getString("units")),
                CueSettings(c.getBoolean("vibration"), c.getBoolean("audio"), c.getBoolean("lengthTap"), c.getDouble("veerThresholdDeg")),
            )
        }
    }
}

/** One swim from start to finish: feeds the detector and decides which cues the swimmer asked for. */
class SwimRun(private val settings: CueSettings) {
    private val heading = HeadingTracker()
    private val detector = SwimDetector(DetectorConfig(veerThresholdDeg = settings.veerThresholdDeg))
    private var firstT: Double? = null
    private var lastT = 0.0
    val lengthCount get() = detector.lengths.size

    /** [x], [y] are described at [HeadingTracker.sample]. Returns the cues to play now. */
    fun add(t: Double, x: Double, y: Double, accel: Double, rotation: Double): List<Cue> {
        if (firstT == null) firstT = t
        lastT = t
        val s = heading.sample(t, x, y, accel, rotation) ?: return emptyList()
        return detector.add(s).filter { it != Cue.LENGTH || settings.lengthTap }
    }

    /** null when no whole length was swum, so there is nothing to save. */
    fun finish(startedAt: Instant, zone: ZoneId, pool: PoolSize, source: String, appVersion: String): JSONObject? =
        payload(detector.finish(), startedAt, zone, pool, source, appVersion)

    /** The whole lengths counted up to now, kept in case the watch stops before the swimmer finishes. */
    fun soFar(startedAt: Instant, zone: ZoneId, pool: PoolSize, source: String, appVersion: String): JSONObject? =
        payload(detector.lengths, startedAt, zone, pool, source, appVersion)

    private fun payload(lengths: List<SwimLength>, startedAt: Instant, zone: ZoneId, pool: PoolSize, source: String, appVersion: String): JSONObject? {
        val first = firstT
        if (lengths.isEmpty() || first == null) return null
        return swimPayload(startedAt, zone, lastT - first, pool, "freestyle", source, appVersion, lengths)
    }
}

private fun round2(v: Double) = round(v * 100) / 100

/** What the API accepts at PUT /v1/sessions/:id. Checked against the server's schema through fixtures/payload.json. */
fun swimPayload(startedAt: Instant, zone: ZoneId, durationS: Double, pool: PoolSize, stroke: String, source: String, appVersion: String, lengths: List<SwimLength>): JSONObject {
    val local = startedAt.atZone(zone)
    var sum = 0.0
    val items = JSONArray()
    // The server's limits: 1000 lengths, 20 veers and 500 strokes each.
    for (l in lengths.take(1000)) {
        val duration = round2(l.durationS)
        val rest = round2(l.restAfterS)
        sum += duration + rest
        // The server needs an explicit null for "not measured".
        val veers = l.veers?.take(20)?.fold(JSONArray()) { a, v ->
            a.put(JSONObject().put("atS", round2(max(0.0, v.atS))).put("direction", v.direction.id).put("degrees", round2(v.degrees)))
        }
        items.put(JSONObject().put("durationS", duration).put("restAfterS", rest).put("strokes", l.strokes?.let { min(it, 500) } ?: JSONObject.NULL).put("veers", veers ?: JSONObject.NULL))
    }
    return JSONObject()
        .put("startedAt", startedAt.truncatedTo(ChronoUnit.SECONDS).toString())
        .put("localDate", local.toLocalDate().toString()).put("localHour", local.hour)
        .put("durationS", round2(max(durationS, sum)))
        .put("pool", JSONObject().put("length", pool.length).put("units", pool.units))
        .put("stroke", stroke).put("source", source).put("appVersion", appVersion).put("algorithmVersion", SwimDetector.VERSION)
        .put("lengths", items)
}
