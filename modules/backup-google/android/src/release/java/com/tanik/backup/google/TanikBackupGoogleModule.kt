package com.tanik.backup.google

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Release autolinking resolves only this unavailable stub. No Google SDK dependency, identity, HTTP, crypto or consent API. */
class TanikBackupGoogleModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("TanikBackupGoogle")
    Function("facts") { null as String? }
  }
}
