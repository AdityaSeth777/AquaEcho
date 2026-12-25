package com.aquaecho.motion

import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URI
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.util.UUID
import org.json.JSONException
import org.json.JSONObject

sealed class ApiException(message: String) : Exception(message) {
    /** Worth trying again later. */
    class Temporary : ApiException("Try again later")
    class Unpaired : ApiException("This watch is no longer paired")
    /** Deleted elsewhere, so there is nothing left to save. */
    class Gone : ApiException("Deleted")
    /** Never accepted, however often it is sent. */
    class Refused(message: String) : ApiException(message)
}

data class Pairing(val code: String, val secret: String)

/** The few calls a watch makes. They block, so call them away from the main thread. */
class WatchApi(private val base: String) {
    private fun call(method: String, path: String, token: String? = null, body: String? = null): String {
        val status: Int
        val text: String
        try {
            val c = URI("$base/$path").toURL().openConnection() as HttpURLConnection
            try {
                c.requestMethod = method
                c.connectTimeout = 20_000
                c.readTimeout = 20_000
                token?.let { c.setRequestProperty("authorization", "Bearer $it") }
                if (body != null) {
                    c.doOutput = true
                    c.setRequestProperty("content-type", "application/json")
                    c.outputStream.use { it.write(body.toByteArray()) }
                }
                status = c.responseCode
                text = (if (status < 400) c.inputStream else c.errorStream)?.use { it.readBytes().decodeToString() }.orEmpty()
            } finally { c.disconnect() }
        } catch (_: IOException) { throw ApiException.Temporary() }
        when (status) {
            in 200..299 -> return text
            401 -> throw ApiException.Unpaired()
            410 -> throw ApiException.Gone()
            429, in 500..599 -> throw ApiException.Temporary()
            else -> throw ApiException.Refused(try { JSONObject(text).getJSONObject("error").getString("message") } catch (_: JSONException) { "Not accepted" })
        }
    }

    fun startPairing(kind: String) = JSONObject(call("POST", "pair/start", body = JSONObject().put("kind", kind).toString()))
        .let { Pairing(it.getString("code"), it.getString("secret")) }

    /** null until someone approves the code on the phone or website. */
    fun claim(p: Pairing): String? = JSONObject(call("POST", "pair/claim", body = JSONObject().put("code", p.code).put("secret", p.secret).toString()))
        .let { if (it.isNull("token")) null else it.getString("token") }

    fun settings(token: String) = SwimmerSettings.parse(call("GET", "v1/me", token))
    fun upload(id: String, body: String, token: String) { call("PUT", "v1/sessions/$id", token, body) }
}

/**
 * Swims wait here, one file each, until the server has them. Every swimmer has their own folder,
 * so pairing with someone else can never send them another person's swims.
 */
class SwimQueue(private val root: File) {
    private fun folder(uid: String?) = File(root, uid ?: "unpaired")
    private fun files(uid: String?, ext: String) = folder(uid).listFiles { f -> f.extension == ext }.orEmpty().sortedBy { it.name }

    private fun write(swim: JSONObject, uid: String?, id: UUID, ext: String) {
        val dir = folder(uid).apply { mkdirs() }
        // Written whole, then renamed, so a crash cannot leave half a swim.
        val part = File(dir, "$id.part").apply { writeText(swim.toString()) }
        Files.move(part.toPath(), File(dir, "$id.$ext").toPath(), StandardCopyOption.ATOMIC_MOVE)
    }
    /** Replaces the draft with the same id, if there is one. */
    fun add(swim: JSONObject, uid: String?, id: UUID = UUID.randomUUID()) {
        write(swim, uid, id, "json")
        File(folder(uid), "$id.draft").delete()
    }
    /** A swim still going on. It is not sent unless [recoverDrafts] finds it after a crash. */
    fun saveDraft(swim: JSONObject, uid: String?, id: UUID) = write(swim, uid, id, "draft")

    /** Call at launch, before any swim starts. Returns how many cut-off swims were saved. */
    fun recoverDrafts(): Int = root.listFiles().orEmpty().flatMap { files(it.name, "draft") }.count { f ->
        val final = File(f.parentFile, "${f.nameWithoutExtension}.json")
        // Both exist only if the app stopped just after saving the finished swim, which is the better copy.
        if (final.exists()) { f.delete(); false } else { Files.move(f.toPath(), final.toPath()); true }
    }
    fun waiting(uid: String?) = files(uid, "json").size
    fun refused(uid: String?) = files(uid, "refused").size

    /** Swims recorded before any pairing belong to whoever pairs the watch first. */
    fun adopt(uid: String) {
        val dir = folder(uid).apply { mkdirs() }
        files(null, "json").forEach { Files.move(it.toPath(), File(dir, it.name).toPath()) }
    }

    /** Sends what it can. Throws [ApiException.Unpaired] when the watch has been cut off; swims stay in place. */
    fun flush(uid: String, token: String, api: WatchApi) {
        for (f in files(uid, "json")) {
            try {
                api.upload(f.nameWithoutExtension, f.readText(), token)
                f.delete()
            } catch (_: ApiException.Gone) { f.delete()
            } catch (_: ApiException.Refused) { Files.move(f.toPath(), File(f.parentFile, "${f.nameWithoutExtension}.refused").toPath())
            } catch (_: ApiException.Temporary) { return }
        }
    }
}
