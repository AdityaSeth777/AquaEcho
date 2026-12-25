package com.aquaecho.wear

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.wear.ongoing.OngoingActivity

/** Keeps the watch reading sensors and vibrating while its screen is off. The swim itself is in [WatchModel]. */
class SwimService : Service() {
    private var awake: PowerManager.WakeLock? = null

    override fun onBind(intent: Intent?) = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        getSystemService(NotificationManager::class.java)
            .createNotificationChannel(NotificationChannel(CHANNEL, "Swim in progress", NotificationManager.IMPORTANCE_LOW))
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        val notification = NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_mark).setContentTitle("AquaEcho swim").setContentText("Guidance is on")
            .setContentIntent(open).setOngoing(true).setCategory(NotificationCompat.CATEGORY_WORKOUT)
        // Puts a way back to the swim on the watch face.
        OngoingActivity.Builder(this, ID, notification).setStaticIcon(R.drawable.ic_mark).setTouchIntent(open).build().apply(this)
        ServiceCompat.startForeground(this, ID, notification.build(), if (Build.VERSION.SDK_INT >= 34) ServiceInfo.FOREGROUND_SERVICE_TYPE_HEALTH else 0)
        if (awake == null) {
            // Let go after four hours, in case a swim is never finished.
            awake = getSystemService(PowerManager::class.java).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "aquaecho:swim").apply { acquire(4 * 60 * 60 * 1000L) }
        }
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        awake?.takeIf { it.isHeld }?.release()
        super.onDestroy()
    }

    private companion object {
        const val CHANNEL = "swim"
        const val ID = 1
    }
}
