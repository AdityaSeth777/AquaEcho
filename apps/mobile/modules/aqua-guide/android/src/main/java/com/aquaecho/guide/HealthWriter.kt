package com.aquaecho.guide

import android.content.Context
import android.content.Intent
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.DistanceRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.records.metadata.Device
import androidx.health.connect.client.records.metadata.Metadata
import androidx.health.connect.client.units.Length
import java.time.Instant
import java.time.ZoneId

/** Writes finished swims to Health Connect. It never reads health data. */
class HealthWriter(private val context: Context) {
    private val permissions = setOf(
        HealthPermission.getWritePermission(ExerciseSessionRecord::class),
        HealthPermission.getWritePermission(DistanceRecord::class),
    )
    val isAvailable get() = HealthConnectClient.getSdkStatus(context) == HealthConnectClient.SDK_AVAILABLE
    private val client by lazy { HealthConnectClient.getOrCreate(context) }

    suspend fun isAllowed() = isAvailable && client.permissionController.getGrantedPermissions().containsAll(permissions)
    fun permissionScreen(): Intent = PermissionController.createRequestPermissionResultContract().createIntent(context, permissions)

    /** The client record id makes Health Connect replace an earlier copy instead of adding a second one. */
    suspend fun save(id: String, start: Instant, durationS: Double, distanceM: Double) {
        val end = start.plusMillis((durationS * 1000).toLong())
        val zone = ZoneId.systemDefault().rules
        val device = Device(type = Device.TYPE_UNKNOWN)
        client.insertRecords(listOf<Record>(
            ExerciseSessionRecord(
                startTime = start, startZoneOffset = zone.getOffset(start), endTime = end, endZoneOffset = zone.getOffset(end),
                exerciseType = ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_POOL, title = "AquaEcho swim",
                metadata = Metadata.activelyRecorded(device, "aquaecho-$id", 1),
            ),
            DistanceRecord(
                startTime = start, startZoneOffset = zone.getOffset(start), endTime = end, endZoneOffset = zone.getOffset(end),
                distance = Length.meters(distanceM), metadata = Metadata.activelyRecorded(device, "aquaecho-$id-distance", 1),
            ),
        ))
    }
}
