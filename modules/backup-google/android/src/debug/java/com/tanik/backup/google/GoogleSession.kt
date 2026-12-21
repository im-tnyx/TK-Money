package com.tanik.backup.google

import android.accounts.Account
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.util.Base64
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import com.google.android.gms.auth.api.identity.AuthorizationRequest
import com.google.android.gms.auth.api.identity.AuthorizationResult
import com.google.android.gms.auth.api.identity.Identity
import com.google.android.gms.auth.api.identity.RevokeAccessRequest
import com.google.android.gms.common.api.Scope
import com.google.android.gms.tasks.Task
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicLong
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.delay
import kotlinx.coroutines.withTimeout
import org.json.JSONObject

/** Process-wide SDK state: no token/JWT/email persistence in app preferences, no automatic session restoration. */
internal object GoogleSession {
  const val driveScope = "https://www.googleapis.com/auth/drive.appdata"
  val generation = AtomicLong(0)
  private val busy = AtomicBoolean(false)
  @Volatile private var accountId: String? = null
  @Volatile private var email: String? = null
  private var runtimeOwner: String? = null
  private var challenge: String? = null
  private val cancelled = LinkedHashSet<String>()
  private var resolution: Pair<Int, CompletableDeferred<Intent?>>? = null
  private var requestCode = 32400

  fun facts(context: Context): Map<String, Any>? {
    val info = context.packageManager.getApplicationInfo(context.packageName, PackageManager.GET_META_DATA)
    val meta = info.metaData ?: return null
    val audience = meta.getString("com.tanik.backup.GOOGLE_AUDIENCE") ?: return null
    val client = meta.getString("com.tanik.backup.GOOGLE_CLIENT") ?: return null
    val pattern = Regex("^[A-Za-z0-9_-]+\\.apps\\.googleusercontent\\.com$")
    if (context.packageName != "com.tanik" || info.flags and ApplicationInfo.FLAG_DEBUGGABLE == 0 ||
      !meta.getBoolean("com.tanik.backup.GOOGLE_DEVELOPMENT", false) || !pattern.matches(audience) || !pattern.matches(client)) return null
    return mapOf("version" to 1, "development" to true, "platform" to "android", "applicationId" to context.packageName,
      "audience" to audience, "nativeClientId" to client)
  }
  fun currentAccount() = accountId
  fun invalidate(expected: Long? = null): Boolean {
    synchronized(this) {
      if (expected != null && generation.get() != expected) return false
      generation.incrementAndGet(); accountId = null; email = null; runtimeOwner = null; challenge = null
      resolution?.second?.cancel(); resolution = null
      GoogleHttp.cancelAll(); return true
    }
  }
  fun retire(owner: String) { synchronized(this) { if (runtimeOwner == owner) invalidate() } }
  fun cancelAttempt(nonce: String) { synchronized(this) {
    if (!Regex("^[a-f0-9]{64}$").matches(nonce)) return
    cancelled.add(nonce); while (cancelled.size > 64) cancelled.remove(cancelled.first())
    if (challenge == nonce) invalidate()
  } }
  private fun check(context: Context, operation: Long) {
    check(facts(context) != null && generation.get() == operation) { "Native Google unavailable" }
  }
  private fun account(expected: String): String {
    check(accountId == expected) { "Native Google unavailable" }
    return email ?: error("Native Google unavailable")
  }
  private suspend fun foreground(context: Context, operation: Long, active: () -> Boolean) {
    withTimeout(10000) { while (!active()) { check(context, operation); delay(16) } }; check(context, operation)
  }
  suspend fun authenticate(activity: Activity, nonce: String, audience: String, owner: String, active: () -> Boolean): Map<String, Any> {
    check(facts(activity)?.get("audience") == audience && Regex("^[a-f0-9]{64}$").matches(nonce))
    check(busy.compareAndSet(false, true))
    var operation = -1L
    try {
      operation = synchronized(this) {
        check(!cancelled.contains(nonce)); invalidate(); runtimeOwner = owner; challenge = nonce; generation.get()
      }
      val option = GetSignInWithGoogleOption.Builder(audience).setNonce(nonce).build()
      val request = GetCredentialRequest.Builder().addCredentialOption(option).build()
      val response = CredentialManager.create(activity).getCredential(activity, request)
      foreground(activity, operation, active)
      check(activity, operation)
      check(response.credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL)
      val credential = GoogleIdTokenCredential.createFrom(response.credential.data)
      val token = credential.idToken
      check(token.length <= 16384 && token.split('.').size == 3)
      // This only binds the selected SDK credential. The existing JS verifier MUST authenticate signature and all claims before authorization.
      val claims = JSONObject(String(Base64.decode(token.split('.')[1], Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING), Charsets.UTF_8))
      val subject = claims.getString("sub")
      check(Regex("^[A-Za-z0-9_-]{1,200}$").matches(subject) && credential.id.length <= 320)
      synchronized(this) { check(activity, operation); accountId = subject; email = credential.id }
      return mapOf("status" to "authenticated", "idToken" to token, "epoch" to operation.toDouble())
    } catch (cancelled: GetCredentialCancellationException) {
      foreground(activity, operation, active); return mapOf("status" to "cancelled", "epoch" to operation.toDouble())
    } finally { busy.set(false) }
  }
  suspend fun authorize(activity: Activity, expected: String, interactive: Boolean, active: () -> Boolean): Map<String, Any?>? {
    val operation = generation.get(); check(activity, operation); val selected = account(expected)
    check(busy.compareAndSet(false, true))
    try {
      val client = Identity.getAuthorizationClient(activity)
      val request = AuthorizationRequest.builder().setAccount(Account(selected, "com.google"))
        .setRequestedScopes(listOf(Scope(driveScope), Scope("openid"))).build()
      var result = client.authorize(request).await()
      check(activity, operation); account(expected)
      if (interactive) foreground(activity, operation, active) else if (!active()) return null
      if (result.hasResolution()) {
        if (!interactive) return null // Absolutely no Activity/Intent launch during refresh.
        val intent = resolve(activity, result, operation, active) ?: return null
        check(activity, operation); result = client.getAuthorizationResultFromIntent(intent)
      }
      check(activity, operation); account(expected)
      if (result.hasResolution()) return null
      val scopes = result.grantedScopes // Actual AuthorizationResult, never requested/configured scopes.
      val token = result.accessToken ?: return null
      if (!scopes.contains(driveScope) || !scopes.contains("openid") || token.isBlank()) return null
      return mapOf("accountId" to expected, "accessToken" to token, "grantedScopes" to scopes, "expiresAt" to null)
    } finally { busy.set(false) }
  }
  private suspend fun resolve(activity: Activity, result: AuthorizationResult, operation: Long, active: () -> Boolean): Intent? {
    val deferred = CompletableDeferred<Intent?>()
    val code = synchronized(this) {
      check(resolution == null); requestCode = if (requestCode >= 32600) 32400 else requestCode + 1
      resolution = requestCode to deferred; requestCode
    }
    try {
      foreground(activity, operation, active)
      activity.startIntentSenderForResult(result.pendingIntent!!.intentSender, code, null, 0, 0, 0)
      val intent = deferred.await(); foreground(activity, operation, active); return intent
    } finally { synchronized(this) { if (resolution?.second === deferred) resolution = null } }
  }
  fun onActivityResult(code: Int, result: Int, data: Intent?) {
    synchronized(this) { resolution?.takeIf { it.first == code }?.second?.complete(if (result == Activity.RESULT_OK) data else null) }
  }
  suspend fun signOut(context: Context, expected: String) {
    check(busy.compareAndSet(false, true))
    try { account(expected); invalidate(); CredentialManager.create(context).clearCredentialState(ClearCredentialStateRequest()) }
    finally { busy.set(false) }
  }
  suspend fun revoke(activity: Activity, expected: String) {
    check(busy.compareAndSet(false, true))
    try {
      val selected = account(expected); invalidate()
      val request = RevokeAccessRequest.builder().setAccount(Account(selected, "com.google"))
        .setScopes(listOf(Scope(driveScope), Scope("openid"))).build()
      Identity.getAuthorizationClient(activity).revokeAccess(request).await()
      CredentialManager.create(activity).clearCredentialState(ClearCredentialStateRequest())
    } finally { busy.set(false) }
  }
  private suspend fun <T> Task<T>.await(): T = suspendCancellableCoroutine { continuation ->
    addOnSuccessListener { if (continuation.isActive) continuation.resume(it) }
    addOnFailureListener { if (continuation.isActive) continuation.resumeWithException(it) }
    addOnCanceledListener { continuation.cancel() }
  }
}
