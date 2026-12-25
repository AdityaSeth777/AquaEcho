package com.aquaecho.device

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Handler
import android.os.HandlerThread
import com.aquaecho.motion.Cue
import com.aquaecho.motion.CueSettings
import com.aquaecho.motion.PoolSize
import com.aquaecho.motion.SwimRun
import java.io.File
import java.io.Writer
import java.time.Instant
import java.time.ZoneId
import java.util.Locale
import java.util.concurrent.CountDownLatch
import kotlin.math.atan2
import kotlin.math.sqrt
import org.json.JSONObject

/** Which way the device lies along the swimmer, as a column of Android's rotation matrix. */
enum class BodyAxis(internal val column: Int) {
    /** A watch: the axis across its screen runs along the forearm. */
    FOREARM(0),
    /** A phone at the waist, long side in line with the body. */
    LONG_SIDE(1),
}

/** Reads the motion sensors 50 times a second and runs the shared detector on them. Used by the phone and Wear OS apps. */
class SwimSensors(private val context: Context, private val axis: BodyAxis, private val source: String) {
    private val sensors = context.getSystemService(SensorManager::class.java)
    /** No magnetometer: steel in pool walls bends it. Slow drift is fine, as each length sets its own heading. */
    private val needed = listOf(Sensor.TYPE_GAME_ROTATION_VECTOR, Sensor.TYPE_LINEAR_ACCELERATION, Sensor.TYPE_GYROSCOPE)
        .map { sensors?.getDefaultSensor(it) }

    val isAvailable get() = needed.none { it == null }

    @Volatile private var active: Active? = null

    fun start(cues: CueSettings, record: Boolean, onCues: (List<Cue>) -> Unit, onLengths: (Int) -> Unit) {
        check(isAvailable) { "This device does not have the motion sensors guidance needs." }
        active?.stop()
        val file = if (record) File(context.cacheDir, "swim-${System.currentTimeMillis() / 1000}.csv") else null
        active = Active(SwimRun(cues), file, onCues, onLengths)
    }

    /** The lengths counted up to now. Call it only from onLengths, which runs where the detector does. */
    fun soFar(pool: PoolSize, appVersion: String): JSONObject? =
        active?.let { it.run.soFar(it.startedAt, ZoneId.systemDefault(), pool, source, appVersion) }

    /** Blocks briefly while waiting samples are used, so call it away from the main thread. */
    fun finish(pool: PoolSize, appVersion: String): Pair<JSONObject?, File?> {
        val a = active ?: return null to null
        active = null
        a.stop()
        return a.run.finish(a.startedAt, ZoneId.systemDefault(), pool, source, appVersion) to a.file
    }

    private inner class Active(val run: SwimRun, val file: File?, val onCues: (List<Cue>) -> Unit, val onLengths: (Int) -> Unit) : SensorEventListener {
        val startedAt: Instant = Instant.now()
        private val out: Writer? = file?.bufferedWriter()?.apply { write("t,yaw,accel,rotation,x,y,z\n") }
        /** One thread for everything: the detector is not thread-safe. */
        private val thread = HandlerThread("swim-sensors").apply { start() }
        private val matrix = FloatArray(9)
        private var accel = 0.0
        private var rotation = 0.0
        private var lengths = 0

        init {
            val handler = Handler(thread.looper)
            needed.forEach { sensors!!.registerListener(this, it, PERIOD_US, handler) }
        }

        fun stop() {
            sensors!!.unregisterListener(this)
            // Behind any samples still waiting, so none are lost.
            val drained = CountDownLatch(1)
            Handler(thread.looper).post { out?.close(); drained.countDown() }
            drained.await()
            thread.quitSafely()
        }

        override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit

        override fun onSensorChanged(e: SensorEvent) {
            when (e.sensor.type) {
                Sensor.TYPE_LINEAR_ACCELERATION -> { accel = size(e.values) / SensorManager.GRAVITY_EARTH; return }
                Sensor.TYPE_GYROSCOPE -> { rotation = size(e.values); return }
            }
            // The matrix turns device directions into level ones, so its columns are the device's axes seen from outside.
            SensorManager.getRotationMatrixFromVector(matrix, e.values)
            val x = matrix[axis.column].toDouble()
            val y = matrix[axis.column + 3].toDouble()
            val t = e.timestamp / 1e9
            val cues = run.add(t, x, y, accel, rotation)
            if (cues.isNotEmpty()) onCues(cues)
            if (run.lengthCount != lengths) { lengths = run.lengthCount; onLengths(lengths) }
            out?.write("%.4f,%.4f,%.4f,%.4f,%.4f,%.4f,%.4f\n".format(Locale.ROOT, t, atan2(y, x), accel, rotation, x, y, matrix[axis.column + 6]))
        }

        private fun size(v: FloatArray) = sqrt((v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).toDouble())
    }

    private companion object { const val PERIOD_US = 20_000 }
}
