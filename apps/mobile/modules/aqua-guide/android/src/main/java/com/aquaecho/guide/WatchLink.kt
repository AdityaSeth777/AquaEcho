package com.aquaecho.guide

import android.content.Context
import com.google.android.gms.common.api.ApiException
import com.google.android.gms.wearable.CapabilityClient
import com.google.android.gms.wearable.Wearable
import kotlinx.coroutines.tasks.await

/** Hands a pairing token to this phone's own Wear OS watch. */
class WatchLink(private val context: Context) {
    /** The watch app declares this capability in its resources. */
    private suspend fun node(): String? = try {
        Wearable.getCapabilityClient(context).getCapability("aquaecho_watch", CapabilityClient.FILTER_REACHABLE).await()
            .nodes.let { all -> (all.firstOrNull { it.isNearby } ?: all.firstOrNull())?.id }
    } catch (_: ApiException) { null } // No Google Play services, or no Wear OS app on this phone.

    suspend fun isReachable() = node() != null

    /** True only once the watch says it has stored the token. */
    suspend fun send(token: String): Boolean {
        val node = node() ?: return false
        return try {
            Wearable.getMessageClient(context).sendRequest(node, "/token", token.toByteArray()).await().contentEquals("ok".toByteArray())
        } catch (_: ApiException) { false }
    }
}
