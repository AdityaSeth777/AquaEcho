package com.aquaecho.device

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioDeviceInfo
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioTrack
import android.os.Build
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import com.aquaecho.motion.Cue
import com.aquaecho.motion.style
import kotlin.math.PI
import kotlin.math.min
import kotlin.math.sin

/** Plays a cue's rhythm as vibration, and as a tone when earphones are connected. */
class CuePlayer(context: Context) {
    private val vibrator: Vibrator? =
        if (Build.VERSION.SDK_INT >= 31) context.getSystemService(VibratorManager::class.java)?.defaultVibrator
        else @Suppress("DEPRECATION") context.getSystemService(Vibrator::class.java)
    private val audio = context.getSystemService(AudioManager::class.java)
    private var track: AudioTrack? = null

    @Synchronized fun play(cue: Cue, vibration: Boolean, sound: Boolean) {
        // Android's pattern starts with a pause.
        if (vibration) vibrate(VibrationEffect.createWaveform(longArrayOf(0) + cue.style.pattern.map { it.toLong() }, -1))
        if (sound && hasEarphones()) playSound(cue)
    }

    @Synchronized fun stop() {
        vibrator?.cancel()
        track?.release()
        track = null
    }

    /** One pulse, for the countdown. */
    fun tap(ms: Long) = vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE))

    private fun vibrate(effect: VibrationEffect) {
        // As an accessibility cue it still plays when the phone is set to silent.
        if (Build.VERSION.SDK_INT >= 33) vibrator?.vibrate(effect, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_ACCESSIBILITY))
        else @Suppress("DEPRECATION") vibrator?.vibrate(effect, AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANCE_ACCESSIBILITY).build())
    }

    /** The loudspeaker is no use under water and disturbs others. */
    private fun hasEarphones() = audio?.getDevices(AudioManager.GET_DEVICES_OUTPUTS).orEmpty().any { it.type in EARPHONES }

    private fun playSound(cue: Cue) {
        val style = cue.style
        val samples = ShortArray(style.pattern.sumOf { it * RATE / 1000 } * 2)
        var frame = 0
        style.pattern.forEachIndexed { i, ms ->
            val count = ms * RATE / 1000
            if (i % 2 == 0) for (n in 0 until count) {
                val fade = min(1.0, min(n, count - n) / 220.0) // Short fades stop the tone clicking.
                val v = (sin(2 * PI * style.hz * n / RATE) * 26_000 * fade).toInt().toShort()
                if (style.pan <= 0) samples[(frame + n) * 2] = v
                if (style.pan >= 0) samples[(frame + n) * 2 + 1] = v
            }
            frame += count
        }
        track?.release()
        track = AudioTrack.Builder()
            .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANCE_ACCESSIBILITY).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
            .setAudioFormat(AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(RATE).setChannelMask(AudioFormat.CHANNEL_OUT_STEREO).build())
            .setTransferMode(AudioTrack.MODE_STATIC).setBufferSizeInBytes(samples.size * 2).build()
            .apply { write(samples, 0, samples.size); play() }
    }

    private companion object {
        const val RATE = 44_100
        val EARPHONES = setOf(
            AudioDeviceInfo.TYPE_WIRED_HEADPHONES, AudioDeviceInfo.TYPE_WIRED_HEADSET, AudioDeviceInfo.TYPE_USB_HEADSET,
            AudioDeviceInfo.TYPE_BLUETOOTH_A2DP, AudioDeviceInfo.TYPE_BLE_HEADSET,
        )
    }
}
