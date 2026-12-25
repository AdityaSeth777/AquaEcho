package com.aquaecho.wear

import com.google.android.gms.tasks.Task
import com.google.android.gms.tasks.Tasks
import com.google.android.gms.wearable.WearableListenerService

/** Receives a pairing token from this watch's own phone, so nobody has to type a code. */
class PhoneLink : WearableListenerService() {
    /** Answers "ok" only once the token is stored. Without that answer the phone cancels the pairing. */
    override fun onRequest(node: String, path: String, data: ByteArray): Task<ByteArray>? {
        if (path != "/token") return null
        val stored = (application as AquaApp).model.connect(data.decodeToString())
        return Tasks.forResult((if (stored) "ok" else "no").toByteArray())
    }
}
