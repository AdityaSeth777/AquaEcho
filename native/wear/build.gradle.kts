plugins {
    id("com.android.application") version "9.2.1"
    id("org.jetbrains.kotlin.plugin.compose") version "2.5.0"
}
buildscript { dependencies { classpath("org.jetbrains.kotlin:kotlin-gradle-plugin:2.5.0") } }

android {
    namespace = "com.aquaecho.wear"
    compileSdk = 37
    defaultConfig {
        // The phone and watch can only talk when their id and signature are the same.
        applicationId = "com.aquaecho.app"
        minSdk = 30
        targetSdk = 36
        // Google Play needs a different number for each device type under one id, so watch builds start at a million.
        versionCode = 1_000_001
        versionName = "0.1.0"
        val api = providers.environmentVariable("EXPO_PUBLIC_API_URL").getOrElse("")
        buildConfigField("String", "API_URL", "\"$api\"")
    }
    signingConfigs.getByName("debug") {
        // The key the phone app's debug builds use. Expo prebuild creates it.
        val phone = file("../../apps/mobile/android/app/debug.keystore")
        if (phone.exists()) { storeFile = phone; storePassword = "android"; keyAlias = "androiddebugkey"; keyPassword = "android" }
    }
    buildFeatures { compose = true; buildConfig = true }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    // Shared with the phone app, so watch and phone behave the same.
    sourceSets.getByName("main").kotlin.directories += listOf("../android/aquamotion/src/main/kotlin", "../android/device")
}

dependencies {
    implementation("androidx.wear.compose:compose-material3:1.7.2")
    implementation("androidx.wear.compose:compose-foundation:1.7.2")
    implementation("androidx.activity:activity-compose:1.13.1")
    implementation("androidx.core:core-ktx:1.20.0")
    implementation("androidx.wear:wear-ongoing:1.1.1")
    implementation("com.google.android.gms:play-services-wearable:20.0.1")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-play-services:1.10.2")
}
