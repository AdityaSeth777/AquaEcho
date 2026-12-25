package com.aquaecho.guide

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Bundle

/** Opens the privacy page. The address comes from app.config, through a string resource. */
class PrivacyActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val id = resources.getIdentifier("aquaecho_privacy_url", "string", packageName)
        if (id != 0) try { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(getString(id)))) } catch (_: ActivityNotFoundException) { }
        finish()
    }
}
