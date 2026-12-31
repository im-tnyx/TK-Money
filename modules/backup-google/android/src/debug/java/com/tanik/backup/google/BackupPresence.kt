package com.tanik.backup.google

import android.content.Context
import android.util.Xml
import org.xmlpull.v1.XmlPullParser
import java.io.File

/** Metadata only: inspect entry names, never retrieve/decrypt credential values. */
internal object BackupPresence {
  fun inspect(context: Context): String {
    if (context.packageName != "com.tanik") return "UNKNOWN"
    return try {
      val directory = File(context.applicationInfo.dataDir, "shared_prefs")
      val files = if (directory.exists()) directory.listFiles() ?: return "UNKNOWN" else emptyArray()
      for (file in files) {
        if (file.name.contains("google", true) || file.name.contains("signIn", true)) return "VERIFIED_PRESENT"
        val secure = file.name == "SecureStore.xml"
        val legacy = file.name == "${context.packageName}_preferences.xml"
        if (!secure && !legacy) continue
        file.inputStream().use { input ->
          val parser = Xml.newPullParser()
          parser.setInput(input, "UTF-8")
          while (parser.eventType != XmlPullParser.END_DOCUMENT) {
            if (parser.eventType == XmlPullParser.START_TAG && parser.name != "map") {
              val key = parser.getAttributeValue(null, "name") ?: return "UNKNOWN"
              if (legacy) {
                if (key.contains("backup", true) || key.contains("custody", true) || key.contains("recovery", true)) return "VERIFIED_PRESENT"
                parser.next()
                continue
              }
              val allowed = setOf("tkmoney.maintenance.installation.v1", "tkmoney.maintenance.fresh-enrollment.v1")
              if (allowed.none { key == it || key == "tkmoney.maintenance.installation.v1-$it" }) return "VERIFIED_PRESENT"
            }
            parser.next()
          }
        }
      }
      "VERIFIED_ABSENT"
    } catch (_: Exception) { "UNKNOWN" }
  }
}
