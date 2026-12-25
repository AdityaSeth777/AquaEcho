plugins { kotlin("jvm") version "2.5.0" }

// Plain JVM library: it has no Android dependencies, so its tests run anywhere.
kotlin { compilerOptions { jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17 } }
java { targetCompatibility = JavaVersion.VERSION_17; sourceCompatibility = JavaVersion.VERSION_17 }

dependencies {
    // Built into Android, so it is only needed to compile and to test here.
    compileOnly("org.json:json:20250517")
    testImplementation("org.json:json:20250517")
    testImplementation(kotlin("test-junit5"))
    testImplementation("org.junit.jupiter:junit-jupiter:6.1.3")
    testRuntimeOnly("org.junit.platform:junit-platform-launcher")
    testImplementation("com.google.code.gson:gson:2.13.2")
}

tasks.test {
    useJUnitPlatform()
    val fixtures = rootDir.resolve("../../fixtures")
    inputs.dir(fixtures)
    systemProperty("fixtures", fixtures.path)
    testLogging { events("passed", "failed"); exceptionFormat = org.gradle.api.tasks.testing.logging.TestExceptionFormat.FULL }
}
