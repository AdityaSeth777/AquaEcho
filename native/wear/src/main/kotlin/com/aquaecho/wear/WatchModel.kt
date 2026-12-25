package com.aquaecho.wear

import android.app.Application
import android.content.Context
import android.content.Intent
import androidx.core.content.edit
import com.aquaecho.device.BodyAxis
import com.aquaecho.device.CuePlayer
import com.aquaecho.device.SwimSensors
import com.aquaecho.motion.ApiException
import com.aquaecho.motion.Cue
import com.aquaecho.motion.CueSettings
import com.aquaecho.motion.PoolSize
import com.aquaecho.motion.SwimQueue
import com.aquaecho.motion.WatchAccount
import com.aquaecho.motion.WatchApi
import com.aquaecho.motion.WatchStore
import java.io.File
import java.io.IOException
import java.util.UUID
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

sealed interface Phase {
    data object Ready : Phase
    data class Countdown(val left: Int) : Phase
    data object Swimming : Phase
    data object Saving : Phase
    data class Done(val message: String) : Phase
}

data class Ui(
    val phase: Phase = Phase.Ready,
    val account: WatchAccount.State = WatchAccount.State.Unpaired,
    val pool: PoolSize = PoolSize(25.0, "metres"),
    val lengths: Int = 0,
    val lastCue: Cue? = null,
    val waiting: Int = 0,
    val notice: String? = null,
    /** For testing guidance. Off unless the swimmer turns it on. */
    val record: Boolean = false,
) {
    val swimmer get() = (account as? WatchAccount.State.Paired)?.swimmer
    val cues get() = swimmer?.cues ?: CueSettings()
}

class WatchModel(private val app: Application) {
    private class Swim(val id: UUID, val uid: String?, val pool: PoolSize, val cues: CueSettings)

    private val scope = MainScope()
    private val state = MutableStateFlow(Ui())
    val ui: StateFlow<Ui> = state

    /** null in a build made without a server address. Guidance still works. */
    private val api = BuildConfig.API_URL.takeIf { it.isNotEmpty() }?.let(::WatchApi)
    val canPair get() = api != null
    private val queue = SwimQueue(File(app.filesDir, "swims"))
    private val prefs = app.getSharedPreferences("watch", Context.MODE_PRIVATE)
    private val pairing = api?.let {
        WatchAccount(it, queue, object : WatchStore {
            override var token: String?
                get() = prefs.getString("token", null)
                set(v) = prefs.edit(commit = true) { putString("token", v) }
            override var settings: String?
                get() = prefs.getString("settings", null)
                set(v) = prefs.edit(commit = true) { putString("settings", v) }
        })
    }
    private val sensors = SwimSensors(app, BodyAxis.FOREARM, "wear-os")
    private val player = CuePlayer(app)
    private val recordings = Recordings(app)
    private var swim: Swim? = null
    private var countdown: Job? = null

    /** Whether the safety notice has been read on this watch. */
    var understood: Boolean
        get() = prefs.getBoolean("understood", false)
        set(v) = prefs.edit { putBoolean("understood", v) }

    fun setRecord(on: Boolean) {
        prefs.edit { putBoolean("record", on) }
        state.update { it.copy(record = on) }
    }

    init {
        state.update { it.copy(record = prefs.getBoolean("record", false)) }
        val recovered = try { queue.recoverDrafts() } catch (_: IOException) { 0 }
        if (recovered > 0) notify("Your last swim was cut off. The lengths counted before that are saved.")
        pairing?.let { show(it.state) }
        refresh()
    }

    private fun notify(message: String?) = state.update { it.copy(notice = message) }
    /** A pool chosen on the watch lasts until the profile itself changes. */
    private fun show(account: WatchAccount.State) = state.update { old ->
        val new = (account as? WatchAccount.State.Paired)?.swimmer?.pool
        old.copy(account = account, pool = if (new != null && new != old.swimmer?.pool) new else old.pool)
    }
    fun choosePool(pool: PoolSize) = state.update { it.copy(pool = pool) }

    // Pairing and uploads

    /** Safe to call from any thread. */
    fun connect(token: String): Boolean {
        val account = pairing ?: return false
        account.connect(token)
        notify(null)
        show(account.state)
        refresh() // The phone is waiting for an answer, so settings follow on their own.
        return true
    }

    fun refresh() { scope.launch { sync(); recordings.send() } }

    private suspend fun sync() {
        val account = pairing ?: return
        withContext(Dispatchers.IO) {
            try { show(account.sync()) } catch (_: ApiException.Unpaired) {
                show(WatchAccount.State.Unpaired)
                notify("This watch was removed from your account. Swims stay on it until you pair again.")
            } catch (_: ApiException) { notify("Swims could not be sent. They are still on this watch.")
            } catch (_: IOException) { notify("Swims could not be sent. They are still on this watch.") }
            countWaiting()
        }
    }
    private fun countWaiting() = state.update { it.copy(waiting = queue.waiting(it.swimmer?.uid)) }

    /** Shows a code, then waits until it is approved on the phone or website. */
    suspend fun pair(show: (String) -> Unit) {
        val api = api ?: return
        val p = withContext(Dispatchers.IO) { api.startPairing("wear-os") }
        show(p.code)
        while (true) {
            delay(5_000)
            val token = withContext(Dispatchers.IO) { try { api.claim(p) } catch (_: ApiException.Temporary) { null } }
            if (token != null) { connect(token); return }
        }
    }

    fun unpair() {
        pairing?.forget()
        show(WatchAccount.State.Unpaired)
        countWaiting()
    }

    // Swimming

    fun start() {
        val now = state.value
        if (now.phase != Phase.Ready) return
        if (!sensors.isAvailable) return notify("This watch does not have the motion sensors guidance needs.")
        val next = Swim(UUID.randomUUID(), now.swimmer?.uid, now.pool, now.cues)
        swim = next
        state.update { it.copy(phase = Phase.Countdown(COUNTDOWN_S), lengths = 0, lastCue = null, notice = null) }
        // Started while the app is on screen, because Android does not allow it later.
        app.startForegroundService(Intent(app, SwimService::class.java))
        countdown = scope.launch {
            try {
                for (left in COUNTDOWN_S downTo 1) {
                    state.update { it.copy(phase = Phase.Countdown(left)) }
                    if (left <= 3) player.tap(70)
                    delay(1_000)
                }
                startSensors(next, now.record)
                state.update { it.copy(phase = Phase.Swimming) }
                player.tap(400)
            } catch (e: Exception) {
                stopService()
                state.update { it.copy(phase = Phase.Ready) }
                if (e is CancellationException) throw e
                notify("Guidance could not start. Restart the watch and try again.")
            }
        }
    }

    private fun startSensors(s: Swim, record: Boolean) = sensors.start(s.cues, record, onCues = { list ->
        // Two cues at once would blur into one rhythm. The last is the most recent.
        val cue = list.last()
        state.update { it.copy(lastCue = cue) }
        try { player.play(cue, s.cues.vibration, s.cues.audio) } catch (_: RuntimeException) { notify("Cues could not be played. Do not rely on guidance.") }
    }, onLengths = { n ->
        try { sensors.soFar(s.pool, VERSION)?.let { queue.saveDraft(it, s.uid, s.id) } } catch (_: IOException) { } // The full swim is saved at the end.
        state.update { it.copy(lengths = n) }
    })

    fun cancel() { countdown?.cancel() }

    fun finish() {
        val s = swim ?: return
        if (state.value.phase != Phase.Swimming) return
        state.update { it.copy(phase = Phase.Saving) }
        scope.launch {
            val message = withContext(Dispatchers.IO) {
                val (result, recording) = sensors.finish(s.pool, VERSION)
                recording?.let { recordings.add(it) }
                if (result == null) "No whole length was counted, so there is nothing to save."
                else try {
                    queue.add(result, s.uid, s.id)
                    val n = result.getJSONArray("lengths").length()
                    "$n ${if (n == 1) "length" else "lengths"} saved."
                } catch (_: IOException) { "This swim could not be saved. The watch may be out of space." }
            }
            player.stop()
            stopService()
            state.update { it.copy(phase = Phase.Done(message)) }
            sync()
            recordings.send()
        }
    }

    fun dismiss() = state.update { it.copy(phase = Phase.Ready) }
    fun practise(cue: Cue) = player.play(cue, vibration = true, sound = false)
    private fun stopService() { app.stopService(Intent(app, SwimService::class.java)) }

    private companion object {
        const val COUNTDOWN_S = 10
        const val VERSION = BuildConfig.VERSION_NAME
    }
}
