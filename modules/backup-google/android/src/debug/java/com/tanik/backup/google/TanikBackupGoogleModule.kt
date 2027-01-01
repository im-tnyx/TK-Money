package com.tanik.backup.google

import android.app.Activity
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleOwner
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.records.Record
import expo.modules.kotlin.records.Field
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.util.UUID

class GoogleRequest : Record {
  @Field var id: String = ""
  @Field var method: String = ""
  @Field var url: String = ""
  @Field var token: String? = null
  @Field var body: String? = null
  @Field var contentType: String? = null
  @Field var maximumBytes: Int = 0
  @Field var uploadLength: Double? = null
  @Field var epoch: Double = -1.0
}

class TanikBackupGoogleModule : Module() {
  private val owner = UUID.randomUUID().toString()
  @Volatile private var foreground = false
  private suspend fun <T> safe(work: suspend () -> T): T {
    try { return work() } catch (_: Exception) { throw IllegalStateException("Native Google unavailable or uncertain") }
  }
  private fun context() = appContext.reactContext ?: error("Native Google unavailable")
  private fun active() = foreground && (appContext.currentActivity as? LifecycleOwner)?.lifecycle?.currentState?.isAtLeast(Lifecycle.State.RESUMED) == true
  private fun window(): Activity {
    val activity = appContext.currentActivity ?: error("Native Google unavailable")
    check(GoogleSession.facts(context()) != null && !activity.isFinishing && !activity.isDestroyed &&
      (activity as? LifecycleOwner)?.lifecycle?.currentState?.isAtLeast(Lifecycle.State.RESUMED) == true)
    foreground = true; return activity
  }
  override fun definition() = ModuleDefinition {
    Name("TanikBackupGoogle")
    Function("backupCredentialPresence") { BackupPresence.inspect(context()) }
    Function("facts") { GoogleSession.facts(context()) }
    Function("epoch") { GoogleSession.generation.get().toDouble() }
    Function("cancelAttempt") { nonce: String -> GoogleSession.cancelAttempt(nonce) }
    Function("currentAccount") { GoogleSession.currentAccount() }
    Function("invalidate") { epoch: Double -> epoch.isFinite() && epoch >= 0 && epoch < 9007199254740992.0 && epoch % 1.0 == 0.0 && GoogleSession.invalidate(epoch.toLong()) }
    Function("cancel") { id: String -> GoogleHttp.cancel(id) }
    AsyncFunction("authenticate") Coroutine { nonce: String, audience: String ->
      safe { withContext(Dispatchers.Main) { GoogleSession.authenticate(window(), nonce, audience, owner, ::active) } }
    }
    AsyncFunction("authorize") Coroutine { accountId: String, interactive: Boolean ->
      safe { withContext(Dispatchers.Main) { GoogleSession.authorize(window(), accountId, interactive, ::active) } }
    }
    AsyncFunction("signOut") Coroutine { accountId: String ->
      safe { withContext(Dispatchers.Main) { window(); GoogleSession.signOut(context(), accountId) } }
    }
    AsyncFunction("revokeAccess") Coroutine { accountId: String ->
      safe { withContext(Dispatchers.Main) { GoogleSession.revoke(window(), accountId) } }
    }
    AsyncFunction("request") Coroutine { input: GoogleRequest ->
      safe { withContext(Dispatchers.Main) {
        window(); check(input.epoch == GoogleSession.generation.get().toDouble())
        withContext(Dispatchers.IO) { GoogleHttp.request(input.id, input.method, input.url, input.token, input.body, input.contentType, input.maximumBytes, input.uploadLength?.toLong()) {
          foreground && input.epoch == GoogleSession.generation.get().toDouble()
        } }
      } }
    }
    AsyncFunction("verifyRSA") Coroutine { publicKey: String, data: String, signature: String ->
      safe { withContext(Dispatchers.Main) { window(); withContext(Dispatchers.Default) { GoogleHttp.verifyRSA(publicKey, data, signature) } } }
    }
    OnActivityResult { _, result -> GoogleSession.onActivityResult(result.requestCode, result.resultCode, result.data) }
    OnActivityEntersForeground { foreground = true }
    OnActivityEntersBackground { foreground = false; GoogleHttp.cancelAll() }
    OnActivityDestroys { GoogleSession.retire(owner) }
    OnDestroy { GoogleSession.retire(owner) }
  }
}
