package com.aquaecho.motion

import com.sun.net.httpserver.HttpServer
import java.io.File
import java.net.InetSocketAddress
import java.nio.file.Files
import java.time.Instant
import java.time.ZoneId
import java.util.UUID
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue
import org.json.JSONObject
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable

class SwimTest {
    private val metres = PoolSize(25.0, "metres")
    private val utc = ZoneId.of("UTC")
    private fun json(name: String) = JSONObject(File(System.getProperty("fixtures"), name).readText())
    private fun <T> org.json.JSONArray.map(f: (JSONObject) -> T) = (0 until length()).map { f(getJSONObject(it)) }

    private fun payload(): Pair<JSONObject, JSONObject> {
        val f = json("payload.json")
        val i = f.getJSONObject("input")
        val lengths = i.getJSONArray("lengths").map { l ->
            SwimLength(l.getDouble("durationS"), l.getDouble("restAfterS"), if (l.isNull("strokes")) null else l.getInt("strokes"),
                if (l.isNull("veers")) null else l.getJSONArray("veers").map { v -> Veer(v.getDouble("atS"), Direction.entries.first { it.id == v.getString("direction") }, v.getDouble("degrees")) })
        }
        return swimPayload(Instant.ofEpochSecond(i.getLong("startedAt")), ZoneId.of(i.getString("timeZone")), i.getDouble("durationS"), metres, "freestyle", "device", "1.0", lengths) to f.getJSONObject("expected")
    }

    @Test fun payloadIsWhatTheServerExpects() {
        val (got, want) = payload()
        // Read back from text, so 25 and 25.0 compare as the server would see them.
        assertTrue(JSONObject(got.toString()).similar(want), got.toString(2))
    }

    @Test fun cuesMatchTheWebsite() {
        val all = json("cues.json")
        assertEquals(all.length(), Cue.entries.size)
        for (c in Cue.entries) {
            val e = all.getJSONObject(c.id)
            val s = c.style
            assertEquals(e.getJSONArray("pattern").toList(), s.pattern)
            assertEquals(listOf(e.getInt("pan"), e.getInt("hz"), e.getString("label"), e.getString("meaning")), listOf(s.pan, s.hz, s.label, s.meaning))
        }
    }

    @Test fun headingHoldsThroughVerticalThenGivesUp() {
        val h = HeadingTracker()
        assertNull(h.sample(0.0, 0.0, 0.1, 0.0, 0.0))
        assertEquals(PI / 2, h.sample(1.0, 0.0, 1.0, 0.0, 0.0)!!.yaw, 1e-9)
        assertEquals(PI / 2, h.sample(1.9, 0.1, 0.0, 0.0, 0.0)!!.yaw, 1e-9)
        assertNull(h.sample(2.1, 0.1, 0.0, 0.0, 0.0))
    }

    /** Two straight lengths joined by a flip turn, where the axis reverses by passing through vertical. */
    @Test fun flipTurnCountsAsATurn() {
        val run = SwimRun(CueSettings(lengthTap = true))
        val cues = (0..2000).flatMap { i ->
            val t = i / 50.0
            run.add(t, cos(((t - 20) / 0.8).coerceIn(0.0, 1.0) * PI), 0.0, 0.3, 1.0)
        }
        assertEquals(listOf(Cue.LENGTH), cues)
        assertEquals(1, run.soFar(Instant.now(), utc, metres, "android", "1")?.getJSONArray("lengths")?.length())
        val lengths = assertNotNull(run.finish(Instant.now(), utc, metres, "android", "1")).getJSONArray("lengths")
        assertEquals(2, lengths.length())
        assertTrue(abs(lengths.getJSONObject(0).getDouble("durationS") - 20.4) < 1.5)
        assertEquals(listOf(0, 0), lengths.map { it.getJSONArray("veers").length() })
    }

    @Test fun standingAroundSavesNothing() {
        val run = SwimRun(CueSettings())
        repeat(100) { run.add(it / 50.0, 1.0, 0.0, 0.0, 0.0) }
        assertNull(run.finish(Instant.now(), utc, metres, "android", "1"))
    }

    @Test fun settingsSurviveSaving() {
        val s = SwimmerSettings("asha", "Asha", PoolSize(33.3, "yards"), CueSettings(false, true, true, 25.0))
        assertEquals(s, SwimmerSettings.parse(s.toJson()))
    }

    @Test fun queueKeepsSwimsUntilSentAndNeverMixesPeople() {
        val dir = Files.createTempDirectory("queue").toFile()
        var status = 201
        val requests = mutableListOf<String>()
        val server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
        server.createContext("/") { x -> requests += "${x.requestMethod} ${x.requestHeaders.getFirst("authorization")}"; x.requestBody.readAllBytes(); x.sendResponseHeaders(status, 2); x.responseBody.use { it.write("{}".toByteArray()) } }
        server.start()
        try {
            val q = SwimQueue(dir)
            val api = WatchApi("http://127.0.0.1:${server.address.port}")
            val swim = payload().first
            q.add(swim, null)
            q.adopt("asha")
            q.add(swim, "asha")
            q.flush("ben", "t", api)
            assertEquals(emptyList(), requests)
            status = 503; q.flush("asha", "t", api)
            assertEquals(2, q.waiting("asha"))
            status = 401; assertFailsWith<ApiException.Unpaired> { q.flush("asha", "t", api) }
            assertEquals(2, q.waiting("asha"))
            status = 201; q.flush("asha", "t", api)
            assertEquals(0, q.waiting("asha"))
            assertEquals("PUT Bearer t", requests.last())
            q.add(swim, "asha")
            status = 422; q.flush("asha", "t", api)
            assertEquals(0 to 1, q.waiting("asha") to q.refused("asha"))
            server.stop(0)
            q.add(swim, "asha"); q.flush("asha", "t", api)
            assertEquals(1, q.waiting("asha"))
        } finally { server.stop(0); dir.deleteRecursively() }
    }

    @Test fun aSwimCutOffByACrashIsKeptOnce() {
        val dir = Files.createTempDirectory("queue").toFile()
        try {
            val q = SwimQueue(dir)
            val swim = payload().first
            val (finished, cutOff) = UUID.randomUUID() to UUID.randomUUID()
            assertEquals(0, q.recoverDrafts())
            q.saveDraft(swim, "asha", finished)
            q.add(swim, "asha", finished)
            q.saveDraft(swim, null, cutOff)
            assertEquals(0, q.waiting(null))
            assertEquals(1, q.recoverDrafts())
            assertEquals(1 to 1, q.waiting(null) to q.waiting("asha"))
            assertEquals(0, q.recoverDrafts())
        } finally { dir.deleteRecursively() }
    }

    @Test fun accountFollowsPairing() {
        val dir = Files.createTempDirectory("queue").toFile()
        var status = 200
        var puts = 0
        val asha = SwimmerSettings("asha", "Asha", metres, CueSettings())
        val server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
        server.createContext("/") { x ->
            if (x.requestMethod == "PUT") puts++
            x.requestBody.readAllBytes()
            val body = asha.toJson().toByteArray()
            x.sendResponseHeaders(status, body.size.toLong()); x.responseBody.use { it.write(body) }
        }
        server.start()
        try {
            val q = SwimQueue(dir)
            val store = object : WatchStore { override var token: String? = null; override var settings: String? = null }
            val account = WatchAccount(WatchApi("http://127.0.0.1:${server.address.port}"), q, store)
            assertEquals(WatchAccount.State.Unpaired, account.sync())
            q.add(payload().first, null)
            account.connect("t1")
            status = 503; assertEquals(WatchAccount.State.Waiting, account.sync())
            status = 200; assertEquals(WatchAccount.State.Paired(asha), account.sync())
            assertEquals(1 to 0, puts to q.waiting(null))
            status = 503; assertEquals(WatchAccount.State.Paired(asha), account.sync())
            status = 401; assertFailsWith<ApiException.Unpaired> { account.sync() }
            assertEquals(WatchAccount.State.Unpaired, account.state)
        } finally { server.stop(0); dir.deleteRecursively() }
    }

    /** Runs only when a local API is up: AQUAECHO_API=http://127.0.0.1:8787 */
    @Test @EnabledIfEnvironmentVariable(named = "AQUAECHO_API", matches = ".+")
    fun pairingAgainstTheRealApi() {
        val api = WatchApi(System.getenv("AQUAECHO_API"))
        val p = api.startPairing("wear-os")
        assertEquals(8, p.code.length)
        assertNull(api.claim(p))
        assertFailsWith<ApiException.Unpaired> { api.settings("aqd_wrong") }
    }
}
