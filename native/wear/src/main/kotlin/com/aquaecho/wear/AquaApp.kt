package com.aquaecho.wear

import android.app.Application

class AquaApp : Application() {
    /** One for the whole app: a swim outlives its screen. */
    val model by lazy { WatchModel(this) }
}
