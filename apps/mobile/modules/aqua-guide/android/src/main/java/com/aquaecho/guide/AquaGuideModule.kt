package com.aquaecho.guide

import android.net.Uri
import com.aquaecho.device.BodyAxis
import com.aquaecho.device.CuePlayer
import com.aquaecho.device.SwimSensors
import com.aquaecho.motion.Cue
import com.aquaecho.motion.CueSettings
import com.aquaecho.motion.PoolSize
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import java.time.Instant

class CueOptions : Record {
    @Field val vibration: Boolean = true
    @Field val audio: Boolean = true
    @Field val lengthTap: Boolean = false
    @Field val veerThresholdDeg: Double = 15.0
}
class PoolOptions : Record {
    @Field val length: Double = 25.0
    @Field val units: String = "metres"
}

class AquaGuideModule : Module() {
    private val context get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()
    private val sensors by lazy { SwimSensors(context, BodyAxis.LONG_SIDE, "android") }
    private val player by lazy { CuePlayer(context) }
    private val health by lazy { HealthWriter(context) }
    private val recordings by lazy { WatchRecordings(context) }
    private val watch by lazy { WatchLink(context) }

    override fun definition() = ModuleDefinition {
        Name("AquaGuide")
        Events("onProgress", "onCue", "onProblem")

        Function("isAvailable") { sensors.isAvailable }

        AsyncFunction("startSwim") { o: CueOptions, record: Boolean ->
            var cueFailed = false
            sensors.start(CueSettings(o.vibration, o.audio, o.lengthTap, o.veerThresholdDeg), record, onCues = { list ->
                // Two cues at once would blur into one rhythm. The last is the most recent.
                val cue = list.last()
                try { player.play(cue, o.vibration, o.audio) } catch (_: RuntimeException) {
                    if (!cueFailed) { cueFailed = true; sendEvent("onProblem", mapOf("message" to "Cues could not be played. Do not rely on guidance.")) }
                }
                sendEvent("onCue", mapOf("cue" to cue.id))
            }, onLengths = { sendEvent("onProgress", mapOf("lengths" to it)) })
        }

        AsyncFunction("finishSwim") { pool: PoolOptions, appVersion: String ->
            val (swim, recording) = sensors.finish(PoolSize(pool.length, pool.units), appVersion)
            player.stop()
            mapOf("swim" to swim?.toString(), "recording" to recording?.let { Uri.fromFile(it).toString() })
        }

        AsyncFunction("playCue") { id: String, vibration: Boolean, audio: Boolean ->
            Cue.entries.firstOrNull { it.id == id }?.let { player.play(it, vibration, audio) }
            Unit
        }

        AsyncFunction("watchReachable") Coroutine { -> watch.isReachable() }
        AsyncFunction("sendWatchToken") Coroutine { token: String -> watch.send(token) }

        AsyncFunction("watchRecordings") { recordings.list() }
        AsyncFunction("deleteWatchRecording") { uri: String -> recordings.delete(uri) }

        AsyncFunction("healthAvailable") { health.isAvailable }
        AsyncFunction("healthAllowed") Coroutine { -> health.isAllowed() }
        AsyncFunction("requestHealth") { appContext.throwingActivity.startActivity(health.permissionScreen()) }
        AsyncFunction("saveToHealth") Coroutine { id: String, startedAt: String, durationS: Double, distanceM: Double, _: Double ->
            health.save(id, Instant.parse(startedAt), durationS, distanceM)
        }

        OnDestroy { player.stop() }
    }
}
