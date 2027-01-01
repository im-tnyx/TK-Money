package com.tanik.backup.google

import android.content.Context
import android.util.Xml
import org.xmlpull.v1.XmlPullParser
import java.io.File
import java.security.KeyStore

/** Local, metadata-only inventory. It cannot attest to a remote OAuth grant. */
internal object BackupPresence {
  private enum class Presence { VERIFIED_ABSENT, VERIFIED_PRESENT, UNKNOWN }
  private const val IDENTITY = "tkmoney.maintenance.installation.v1"
  private const val ENROLLMENT = "tkmoney.maintenance.fresh-enrollment.v1"
  private val identityKeys = setOf(IDENTITY, ENROLLMENT, "$IDENTITY-$IDENTITY", "$IDENTITY-$ENROLLMENT")
  // These installed Expo owners store permission prompts, notification metadata,
  // activity results or Updates configuration. None is the backup credential store.
  private val nonCustodyPreferences = setOf(
    "expo.modules.permissions.asked.xml",
    "expo.modules.notifications.SharedPreferencesNotificationsStore.xml",
    "expo.modules.notifications.SharedPreferencesNotificationCategoriesStore.xml",
    "host.exp.exponent.SharedPreferences.xml",
    "dev.expo.updates.prefs.xml"
  )

  fun inspect(context: Context): String {
    if (context.packageName != "com.tanik" || context.getSystemService(android.os.UserManager::class.java)?.isUserUnlocked != true) {
      return Presence.UNKNOWN.name
    }
    return try {
      val credentialRoot = context.applicationInfo.dataDir
      val deviceRoot = context.createDeviceProtectedStorageContext().dataDir.path
      val stores = setOf(credentialRoot, deviceRoot).map {
        inspectPreferences(File(it), context.packageName, it == credentialRoot)
      }
      // Enumerate Android app-local alias metadata only. Never retrieve keys.
      val aliases = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }.aliases().toList()
      when {
        Presence.VERIFIED_PRESENT in stores || aliases.any { it.contains("tkmoney.backup.", ignoreCase = true) } -> Presence.VERIFIED_PRESENT.name
        Presence.UNKNOWN in stores || aliases.any {
          it != "AES/GCM/NoPadding:$IDENTITY:keystoreUnauthenticated"
        } -> Presence.UNKNOWN.name
        else -> Presence.VERIFIED_ABSENT.name
      }
    } catch (_: Exception) { Presence.UNKNOWN.name }
  }

  private fun inspectPreferences(root: File, packageName: String): Presence {
    return inspectPreferences(root, packageName, false)
  }

  private fun inspectPreferences(root: File, packageName: String, credentialProtected: Boolean): Presence {
    val entries = root.listFiles() ?: return Presence.UNKNOWN
    val directory = entries.firstOrNull { it.name == "shared_prefs" } ?: return Presence.VERIFIED_ABSENT
    if (directory.canonicalFile != File(root.canonicalFile, "shared_prefs")) return Presence.UNKNOWN
    val files = directory.listFiles() ?: return Presence.UNKNOWN
    var uncertain = false
    for (file in files) {
      val base = file.name.removeSuffix(".bak")
      if (base.contains("google", true) || base.contains("signIn", true)) return Presence.VERIFIED_PRESENT
      if (!file.isFile || file.canonicalFile != File(directory.canonicalFile, file.name)) {
        uncertain = true
        continue
      }
      if (credentialProtected && base in setOf("expo.modules.kotlin.PersistentDataManager.xml", "expo_ui_preferences.xml")) {
        // MODE_PRIVATE writers use the credential-protected React context only.
        // Activity-result bundles may contain authentication state: only an empty map is safe.
        if (file.name != base || !verifiedFrameworkShape(file, base == "expo_ui_preferences.xml")) uncertain = true
        continue
      }
      if (base in nonCustodyPreferences) continue
      if (base != "SecureStore.xml" && base != "${packageName}_preferences.xml") {
        uncertain = true
        continue
      }
      if (file.name != base) uncertain = true // An interrupted atomic swap has two possible versions.
      when (inspectEntries(file)) {
        Presence.VERIFIED_PRESENT -> return Presence.VERIFIED_PRESENT
        Presence.UNKNOWN -> uncertain = true
        Presence.VERIFIED_ABSENT -> Unit
      }
    }
    return if (uncertain) Presence.UNKNOWN else Presence.VERIFIED_ABSENT
  }

  private fun verifiedFrameworkShape(file: File, systemUi: Boolean): Boolean {
    if (file.length() !in 1L..262144L) return false
    return try {
      file.inputStream().use { input ->
        val parser = Xml.newPullParser()
        if (parser.getFeature(XmlPullParser.FEATURE_PROCESS_DOCDECL)) parser.setFeature(XmlPullParser.FEATURE_PROCESS_DOCDECL, false)
        parser.setInput(input, "UTF-8")
        var rootSeen = false
        var rootClosed = false
        var colorSeen = false
        while (parser.nextToken() != XmlPullParser.END_DOCUMENT) {
          when (parser.eventType) {
            XmlPullParser.DOCDECL, XmlPullParser.ENTITY_REF, XmlPullParser.COMMENT, XmlPullParser.PROCESSING_INSTRUCTION -> return false
            XmlPullParser.TEXT, XmlPullParser.CDSECT -> if (!parser.text.isNullOrBlank()) return false
            XmlPullParser.START_TAG -> {
              if (parser.depth == 1 && !rootSeen && !rootClosed && parser.name == "map" && parser.attributeCount == 0) {
                rootSeen = true
              } else {
                if (!rootSeen || rootClosed || !systemUi || colorSeen || parser.depth != 2 || parser.name != "int" || parser.attributeCount != 2 ||
                  parser.getAttributeValue(null, "name") != "expoRootBackgroundColor" ||
                  parser.getAttributeValue(null, "value")?.toIntOrNull() == null) return false
                colorSeen = true
              }
            }
            XmlPullParser.END_TAG -> if (parser.depth == 1) rootClosed = true
          }
        }
        rootSeen && rootClosed
      }
    } catch (_: Exception) { false }
  }

  private fun inspectEntries(file: File): Presence {
    if (file.length() !in 1L..262144L) return Presence.UNKNOWN
    val keys = mutableSetOf<String>()
    return file.inputStream().use { input ->
      val parser = Xml.newPullParser()
      if (parser.getFeature(XmlPullParser.FEATURE_PROCESS_DOCDECL)) {
        parser.setFeature(XmlPullParser.FEATURE_PROCESS_DOCDECL, false)
      }
      parser.setInput(input, "UTF-8")
      var rootSeen = false
      var rootClosed = false
      while (parser.nextToken() != XmlPullParser.END_DOCUMENT) {
        if (parser.eventType == XmlPullParser.DOCDECL || parser.eventType == XmlPullParser.ENTITY_REF &&
          parser.text == null) return Presence.UNKNOWN
        if ((parser.eventType == XmlPullParser.TEXT || parser.eventType == XmlPullParser.CDSECT ||
            parser.eventType == XmlPullParser.ENTITY_REF) &&
            parser.depth != 2 && !parser.text.isNullOrBlank()) return Presence.UNKNOWN
        if (parser.eventType == XmlPullParser.END_TAG && parser.depth == 1) rootClosed = true
        if (parser.eventType != XmlPullParser.START_TAG) continue
        if (parser.depth == 1 && !rootSeen && parser.name == "map") {
          rootSeen = true
          continue
        }
        if (!rootSeen || rootClosed || parser.depth != 2) return Presence.UNKNOWN
        val name = parser.getAttributeValue(null, "name") ?: return Presence.UNKNOWN
        if (!keys.add(name)) return Presence.UNKNOWN
        if (name !in identityKeys) {
          if (Regex("backup|custody|recovery|provider|oauth|token|google|sign.?in", RegexOption.IGNORE_CASE).containsMatchIn(name)) {
            return Presence.VERIFIED_PRESENT
          }
          return Presence.UNKNOWN
        }
        if (parser.name != "string") return Presence.UNKNOWN
      }
      if (rootClosed) Presence.VERIFIED_ABSENT else Presence.UNKNOWN
    }
  }
}
