package com.aquaecho.motion

import com.google.gson.Gson
import java.io.File
import kotlin.math.abs
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import org.junit.jupiter.api.DynamicTest
import org.junit.jupiter.api.TestFactory

class FixtureTest {
    private class Expected(
        val durations: List<Double>, val rests: List<Double>?, val strokes: List<Int>?,
        val veers: List<List<String>?>, val cues: List<String>,
    )

    private val dir = File(System.getProperty("fixtures"))
    private val names = dir.list()!!.filter { it.endsWith(".csv") }.map { it.removeSuffix(".csv") }.sorted()

    @Test fun fixturesExist() = assertTrue(names.size >= 8)

    @TestFactory fun fixtures() = names.map { DynamicTest.dynamicTest(it) { check(it) } }

    private fun check(name: String) {
        val want = Gson().fromJson(File(dir, "$name.json").readText(), Expected::class.java)
        val detector = SwimDetector()
        val cues = File(dir, "$name.csv").readLines().drop(1).flatMap { row ->
            val v = row.split(',').map(String::toDouble)
            detector.add(MotionSample(v[0], v[1], v[2], v[3])).map { it.id }
        }
        val got = detector.finish()
        assertEquals(want.durations.size, got.size)
        got.zip(want.durations).forEach { (g, w) -> assertTrue(abs(g.durationS - w) < 2.5, "${g.durationS} vs $w") }
        got.zip(want.rests.orEmpty()).forEach { (g, w) -> assertTrue(abs(g.restAfterS - w) < 2.5, "${g.restAfterS} vs $w") }
        got.zip(want.strokes.orEmpty()).forEach { (g, w) -> assertTrue(abs(g.strokes!! - w) <= 2, "${g.strokes} vs $w") }
        assertEquals(want.veers, got.map { l -> l.veers?.map { it.direction.id } })
        val distinct = cues.filter { it != "length" }.fold(listOf<String>()) { a, cue -> if (a.lastOrNull() == cue) a else a + cue }
        assertEquals(want.cues, distinct)
        assertEquals(want.durations.size - 1, cues.count { it == "length" })
    }
}
