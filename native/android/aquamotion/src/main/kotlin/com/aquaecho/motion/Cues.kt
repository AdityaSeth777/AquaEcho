package com.aquaecho.motion

/** The same values as packages/core/src/cues.ts. [pattern] is milliseconds, alternating on and off. [pan] is -1 for the left ear. */
class CueStyle(val pattern: List<Int>, val pan: Int, val hz: Int, val label: String, val meaning: String)

val Cue.style: CueStyle
    get() = when (this) {
        Cue.VEER_LEFT -> CueStyle(listOf(700), -1, 330, "Veering left", "One long pulse. Steer right.")
        Cue.VEER_RIGHT -> CueStyle(listOf(200, 150, 200), 1, 494, "Veering right", "Two short pulses. Steer left.")
        Cue.ON_COURSE -> CueStyle(listOf(70), 0, 660, "Back on course", "One light tap.")
        Cue.LENGTH -> CueStyle(listOf(70), 0, 880, "Length counted", "One light tap at the turn, if you switch it on.")
        Cue.PAUSED -> CueStyle(List(7) { 90 }, 0, 220, "Guidance paused", "Four quick pulses. AquaEcho has lost track of your heading.")
    }
