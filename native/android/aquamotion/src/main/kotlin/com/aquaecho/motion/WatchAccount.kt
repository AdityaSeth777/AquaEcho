package com.aquaecho.motion

/** Where a watch keeps what must survive a restart. */
interface WatchStore {
    var token: String?
    var settings: String?
}

/** Whose watch this is. Everything works without it; pairing only adds uploads and the swimmer's own settings. */
class WatchAccount(private val api: WatchApi, private val queue: SwimQueue, private val store: WatchStore) {
    sealed interface State {
        data object Unpaired : State
        /** Paired, but the swimmer's settings have not arrived yet. */
        data object Waiting : State
        data class Paired(val swimmer: SwimmerSettings) : State
    }
    private val syncing = Any()

    val state: State
        @Synchronized get() = when {
            store.token == null -> State.Unpaired
            else -> store.settings?.let { State.Paired(SwimmerSettings.parse(it)) } ?: State.Waiting
        }

    /** The last swimmer's settings go first, so their swims can never be sent with the new token. */
    @Synchronized fun connect(token: String) { store.settings = null; store.token = token }
    @Synchronized fun forget() { store.token = null; store.settings = null }

    /**
     * Fetches settings and sends waiting swims. Without a network it changes nothing.
     * Throws [ApiException.Unpaired] once when the watch has been removed from the account.
     */
    fun sync(): State = synchronized(syncing) {
        val token = store.token ?: return State.Unpaired
        try {
            val fresh = api.settings(token)
            synchronized(this) {
                if (store.token != token) return state // Paired again while waiting.
                store.settings = fresh.toJson()
                queue.adopt(fresh.uid)
            }
            queue.flush(fresh.uid, token, api)
        } catch (e: ApiException.Unpaired) {
            synchronized(this) { if (store.token == token) forget() }
            throw e
        } catch (_: ApiException.Temporary) { }
        state
    }
}
