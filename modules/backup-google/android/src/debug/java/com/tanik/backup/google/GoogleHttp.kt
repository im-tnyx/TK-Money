package com.tanik.backup.google

import java.io.ByteArrayOutputStream
import java.net.URI
import java.net.URLDecoder
import java.nio.ByteBuffer
import java.nio.charset.CodingErrorAction
import java.security.KeyFactory
import java.security.Signature
import java.security.interfaces.RSAPublicKey
import java.security.spec.X509EncodedKeySpec
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import android.util.Base64
import okhttp3.Call
import okhttp3.CookieJar
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.MediaType.Companion.toMediaTypeOrNull

/** Standard HTTPS streaming, fixed Google endpoints, finite allocation and independent native deadline. No redirects/retries/cookies. */
internal object GoogleHttp {
  private val pending = ConcurrentHashMap<String, Call>()
  fun cancel(id: String) { pending.remove(id)?.cancel() }
  fun cancelAll() { pending.keys.toList().forEach(::cancel) }
  fun request(id: String, method: String, rawUrl: String, token: String?, body: String?, contentType: String?, maximum: Int,
    uploadLength: Long?, current: () -> Boolean): Map<String, Any?> {
    val uri = URI(rawUrl)
    val keys = (uri.rawQuery ?: "").split('&').map { URLDecoder.decode(it.substringBefore('='), "UTF-8").lowercase() }
    check(uri.scheme == "https" && uri.host == "www.googleapis.com" && uri.port in listOf(-1, 443) && uri.userInfo == null &&
      uri.fragment == null && uri.normalize().path == uri.path && !uri.path.contains('\\') &&
      keys.none { it in listOf("access_token", "id_token", "refresh_token") })
    val drive = Regex("^/(upload/)?drive/v3/.*$").matches(uri.path)
    val certs = uri.path == "/oauth2/v3/certs" && uri.query == null
    val userinfo = uri.path == "/oauth2/v3/userinfo" && uri.query == null
    check((drive && method in listOf("GET", "POST", "PUT") && token != null) || ((certs || userinfo) && method == "GET" && body == null))
    check((certs && token == null) || (!certs && token != null))
    check(maximum in 1..(40 * 1024 * 1024) && (!certs || maximum <= 65536) && (!userinfo || maximum <= 16384))
    check(token == null || token.length in 1..4096 && token.all { it.code in 33..126 })
    check(contentType == null || contentType.length <= 512 && contentType.all { it.code in 32..126 })
    check(uploadLength == null || uploadLength in 0..(40L * 1024 * 1024))
    check(id.length <= 80 && current())
    val bytes = body?.toByteArray(Charsets.UTF_8); check(bytes == null || bytes.size <= 40 * 1024 * 1024)
    val attempted = AtomicBoolean(false)
    val client = OkHttpClient.Builder().followRedirects(false).followSslRedirects(false).retryOnConnectionFailure(false)
      .cookieJar(CookieJar.NO_COOKIES).cache(null).callTimeout(60, TimeUnit.SECONDS)
      .connectTimeout(30, TimeUnit.SECONDS).readTimeout(30, TimeUnit.SECONDS).writeTimeout(30, TimeUnit.SECONDS)
      .addNetworkInterceptor { chain ->
        // Refuse all automatic follow-ups, including Retry-After: 0 responses. No second HTTP write.
        check(attempted.compareAndSet(false, true) && current())
        chain.proceed(chain.request())
      }.build()
    val builder = Request.Builder().url(uri.toString())
    token?.let { builder.header("Authorization", "Bearer $it") }
    uploadLength?.let { builder.header("X-Upload-Content-Type", "application/octet-stream"); builder.header("X-Upload-Content-Length", it.toString()) }
    builder.method(method, if (method == "GET") null else (bytes ?: ByteArray(0)).toRequestBody(contentType?.toMediaTypeOrNull()))
    val call = client.newCall(builder.build()); check(pending.putIfAbsent(id, call) == null)
    fun admitted() { check(!call.isCanceled() && current()) { "Native Google request unavailable or uncertain" } }
    try {
      admitted(); return call.execute().use { response ->
      val status = response.code
      val declared = response.header("Content-Length")
      check(declared == null || Regex("^[0-9]+$").matches(declared) && (declared.toLongOrNull() ?: Long.MAX_VALUE) <= maximum)
      val output = ByteArrayOutputStream(minOf(maximum, 8192))
      val source = response.body?.byteStream()
      source?.use { stream -> val buffer = ByteArray(8192)
        while (true) { admitted(); val count = stream.read(buffer); if (count < 0) break
          check(output.size().toLong() + count <= maximum); output.write(buffer, 0, count) }
      }
      admitted()
      val decoder = Charsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT).onUnmappableCharacter(CodingErrorAction.REPORT)
      mapOf("status" to status, "body" to decoder.decode(ByteBuffer.wrap(output.toByteArray())).toString(),
        "location" to response.header("Location"), "retryAfter" to response.header("Retry-After"))
      }
    } finally { pending.remove(id); call.cancel(); client.dispatcher.executorService.shutdown(); client.connectionPool.evictAll() }
  }
  fun verifyRSA(publicKey: String, data: String, signature: String): Boolean {
    check(publicKey.length <= 2048 && data.length <= 24000 && signature.length <= 2048)
    val key = KeyFactory.getInstance("RSA").generatePublic(X509EncodedKeySpec(Base64.decode(publicKey, Base64.NO_WRAP))) as RSAPublicKey
    check(key.modulus.bitLength() in 2048..8192)
    return Signature.getInstance("SHA256withRSA").run {
      initVerify(key); update(Base64.decode(data, Base64.NO_WRAP)); verify(Base64.decode(signature, Base64.NO_WRAP))
    }
  }
}
