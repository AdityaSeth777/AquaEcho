package com.aquaecho.guide

import android.content.Context
import android.net.Uri
import com.google.android.gms.tasks.Tasks
import com.google.android.gms.wearable.DataEvent
import com.google.android.gms.wearable.DataEventBuffer
import com.google.android.gms.wearable.DataMapItem
import com.google.android.gms.wearable.Wearable
import com.google.android.gms.wearable.WearableListenerService
import java.io.File
import java.io.IOException
import java.util.concurrent.ExecutionException

/** Motion data from this phone's own watch. It stays here until the swimmer shares or deletes it. */
class WatchRecordings(context: Context) {
    private val folder = File(context.filesDir, "watch-recordings")
    /** Only the last part of the name counts, so a path can never point outside the folder. */
    fun file(name: String) = File(folder.apply { mkdirs() }, File(name).name)
    fun list(): List<String> = folder.listFiles { f -> f.extension == "csv" }.orEmpty().sortedBy { it.name }.map { Uri.fromFile(it).toString() }
    fun delete(uri: String) { Uri.parse(uri).lastPathSegment?.let { file(it).delete() } }
}

/** Runs even when the app is closed. Called away from the main thread. */
class WatchRecordingReceiver : WearableListenerService() {
    override fun onDataChanged(events: DataEventBuffer) {
        val client = Wearable.getDataClient(this)
        for (e in events) {
            if (e.type != DataEvent.TYPE_CHANGED) continue
            val item = e.dataItem.freeze()
            val asset = DataMapItem.fromDataItem(item).dataMap.getAsset("file") ?: continue
            try {
                val to = WatchRecordings(this).file(item.uri.lastPathSegment ?: continue)
                val part = File(to.path + ".part")
                Tasks.await(client.getFdForAsset(asset)).inputStream.use { from -> part.outputStream().use { from.copyTo(it) } }
                if (part.renameTo(to)) Tasks.await(client.deleteDataItems(item.uri))
            } catch (_: IOException) { } catch (_: ExecutionException) { } // It stays with Play services and can be sent again.
        }
    }
}
