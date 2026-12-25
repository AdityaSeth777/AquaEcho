package com.aquaecho.wear

import android.content.Context
import android.os.ParcelFileDescriptor
import com.google.android.gms.common.api.ApiException
import com.google.android.gms.wearable.Asset
import com.google.android.gms.wearable.PutDataMapRequest
import com.google.android.gms.wearable.Wearable
import java.io.File
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext

/** Sends motion recordings to this watch's own phone, and nowhere else. */
class Recordings(private val context: Context) {
    private val folder = File(context.filesDir, "recordings")
    private val sending = Mutex()

    fun add(file: File) {
        file.copyTo(File(folder, file.name), overwrite = true)
        file.delete()
    }

    /** Google Play services takes its own copy and delivers it when the phone is next in reach. */
    suspend fun send() = sending.withLock {
        withContext(Dispatchers.IO) {
            for (f in folder.listFiles().orEmpty()) {
                try {
                    ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY).use { fd ->
                        val item = PutDataMapRequest.create("/recording/${f.name}").apply { dataMap.putAsset("file", Asset.createFromFd(fd)) }
                        Wearable.getDataClient(context).putDataItem(item.asPutDataRequest()).await()
                    }
                    f.delete()
                } catch (_: ApiException) { return@withContext } // Tried again the next time the app opens.
            }
        }
    }
}
