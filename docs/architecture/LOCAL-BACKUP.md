# Private local backup v1

## PR47 Part 1 finalization and canonical Part 2 handoff

This section is the current Part 1 boundary. The chronological sections below
retain prior design/evidence, including historical statements that Reset or
native compilation was unavailable; those statements do not override this
checkpoint. Implementation is not authorization to activate a deferred feature.

**Frozen Reset checkpoint:** Contents Reset and Complete Reset passed final
dedicated Android acceptance on owner-signed APK SHA-256
`541C20BFF44CF024AD90270F9033073CFF501D9CB87F684D6E9C58B64616D710`.
Existing financial/identity/receipt/generation and five-second Hold/processing UI
are frozen. Acceptance covers fresh eligible development V13 installations and
supported synthetic Cash/preferences, not production, legacy, iOS or the full
Transaction/Ledger domain. Account rename/archive and fresh Cash provisioning
remain governed by the existing owner; ordinary restart does not recreate Cash.

### Supported Reset runtimes

Contents Reset and Complete Reset run on eligible installations of a supported
dedicated native app build. Both require the selected V13 financial owner,
bound installation and database identities, scoped notification ownership and
maintenance admission. Complete Reset also requires authoritative Backup Owner
evidence for provider and recovery obligations. Dedicated Android QA covers
these paths. Native iOS acceptance remains open.

**PR48 scoped Contents Reset.** On the reviewed SDK 58 Expo Go clients, the
existing owner can run Contents Reset only after the checks below. Changing a
manifest, project identifier or button state cannot establish ownership. The
main-only Projects card publication route and the five-second Hold are unchanged.
Use only disposable synthetic data. A development server and the published
Projects card can have different experience scopes. Never move data between them.

1. Require the native ExpoGo module, matching host application and version,
   platform, SDK runtime, project metadata and preview marker. Android 58.0.7
   can report bare/null through Constants even inside Go. That combination alone
   grants no preview capability. iOS 58.0.9 needs independent device acceptance.
2. Match the native document directory and scope with the approved host sandbox.
   Android's observed SQLite default is host-wide. Pass the scoped document URI
   to the [SDK SQLite opener](https://docs.expo.dev/versions/v58.0.0/sdk/sqlite/)
   and verify the main file via SQLite and FileSystem before the schema probe.
   On iOS require the existing default to match the scoped document path. Keep
   the one reserved filename and process lease. Never inspect, copy or clear a
   host-wide database. A missing scoped file with retained enrollment, installation
   or maintenance evidence stops startup. No implicit migration or fallback.
3. Verify scoped SecureStore enrollment against both V13 identities, read the
   scoped preference and maintenance stores, and require an actual empty native
   schedule inventory. No notification cancellation is permitted by this route.
   Android filters scheduled requests by experience. iOS can return a broader
   inventory, so even another experience's schedule can block admission.
4. Recheck ownership at the exclusive claim, recovery and settlement boundaries.
   The same maintenance coordinator, atomic receipt, generation and verified
   preference image apply. A committed operation resumes from evidence. An
   uncertain attempt without a receipt stays quarantined. The existing seven
   settings, including custom group labels and Main Currency, survive Contents
   Reset. The only new account is canonical zero-balance Cash in Main Currency.

**Complete Reset stays unavailable in standard Expo Go.** It lacks the
app-specific TanikBackupGoogle credential-presence observation. A missing module,
empty preference store or fresh financial marker cannot certify Backup Owner
genesis or absence of recovery obligations. Use an eligible dedicated
`com.tanik` Development Build. Never retrofit lifecycle provenance onto an
existing V13 file. Backup Part 2 remains inactive.

Source references for the reviewed client versions include the Android
[scoped context](https://github.com/expo/expo/blob/30c74e524f4140179b6069461aed443c40dd0609/apps/expo-go/android/expoview/src/main/java/host/exp/exponent/utils/ScopedContext.kt),
the iOS [app manager](https://github.com/expo/expo/blob/30c74e524f4140179b6069461aed443c40dd0609/apps/expo-go/ios/Exponent/Kernel/ReactAppManager/EXReactAppManager.mm)
and the SDK 58 [SecureStore](https://docs.expo.dev/versions/v58.0.0/sdk/securestore/)
and [local notification](https://docs.expo.dev/versions/v58.0.0/sdk/notifications/) contracts.

### Reusable infrastructure and current limits

| Foundation | Actual source entry points | Part 1 status / boundary |
| --- | --- | --- |
| Portable image / validation | `src/data/backup/snapshot.ts`, `container.ts`, `columns.json`, `preference-snapshot.ts` | Implemented bounded V11 portable contract; operational V12/V13 capture verifies its actual schema and projects portable V11. Identity/maintenance metadata is a separate local contract, not transplanted portable identity. |
| Local encrypted v1 artifacts | `container.ts`, `artifacts.ts`, `session.ts`; `src/platform/backup/native-backup-file-adapter.ts`, `local-backup-files.ts` | Implemented/testable password-based encrypted codec and incomplete/final/readback lifecycle. Product creation inactive; uncertain finalization does not issue success or blind retry. |
| v2 encryption / custody / recovery | `src/data/backup/v2-{contract,container,artifacts,recovery}.ts`, `protected-custody.ts`, `enrollment-history.ts`; native protected-store/keys/history adapters | Implemented isolated candidate foundations with device/recovery/password recipients, protected generation manifests and independent recovery enrollment. Production enrollment UX, key custody/reinstall/lock and cross-device acceptance remain incomplete. v1 compatibility retained. |
| Restore preparation | `src/data/maintenance/financial-image.ts`, `management-session.ts`, `coordinator.ts`, `atomic-receipt.ts` | Bounded inspect/decrypt/image validation and synthetic preparation/recovery foundations implemented. Native product Restore replacement/activation remains unissued. Do not reuse Reset authorization as Restore admission. |
| Import / Export | `src/data/records/{formats,mapping,import-plan,import-sample}.ts`, `src/data/backup/financial-export.ts`, `src/platform/backup/portable-files.ts` | Implemented bounded formats, preview/fingerprint and portable file foundations. Import mapping supports active Cash zero/opening records, not general transaction history; unsupported semantics reject. Product execution inactive. Export is plaintext sensitive data, not an encrypted recovery backup. |
| Backup Owner lifecycle / inventory | `src/data/backup/owner-lifecycle.ts`, `src/data/maintenance/backup-lifecycle-status.ts`, `src/platform/backup/native-lifecycle-status.ts`, `src/platform/accounts/native-installation-identity.ts`, Android `BackupPresence.kt` | Implemented installation-bound fresh genesis, durable invalidation/readback, current owned metadata inventory and tri-state absence/presence/unknown. Verified fresh Android no-obligation installations support Complete Reset. Existing/retained/unknown state is not silently enrolled. Connected obligations/disconnection and iOS presence observation remain guarded. |
| Durable cloud operation foundations | `src/data/backup/cloud-coordinator.ts`, `durable-cloud-journal.ts`; native-backup-metadata/enrollment-history | Implemented isolated CAS/journal/fencing and uncertain-outcome reconciliation. Provider/custody genesis is distinct from financial fresh enrollment; retain recovery evidence and refuse unknown states. Not a product background scheduler or universal rollback defense. |
| Google Drive native foundation | `google-drive-{authorization,provider,candidate}.ts`, `google-identity-verifier.ts`; `src/platform/backup/native-{backup-candidate,google-development,google-sdk}.ts`, `modules/backup-google` | Implemented private development candidate/native bindings, compiled in Android QA. Product account connection/upload remains inactive. SDK/account/scope/refresh/recovery and owner certificate-dependent configuration require separate native acceptance. Existing private diagnostic utility remains fail-closed; it is not a product activation route. |
| iCloud | Generic cloud provider/journal contracts, `src/data/automatic-backup/policy.ts` prerequisites | Partial foundation only: no concrete selected iCloud provider, entitlement/container/account/background implementation. Android has no iCloud execution control; do not infer iOS acceptance. |
| Automatic Backup | `src/data/automatic-backup/{policy,protocol}.ts`, `src/features/settings/use-automatic-backup.ts` | Implemented Off-only persisted configuration, due/retention planning and synthetic protocol. No selected native scheduling/key/provider issuer; no On activation or live task registration. |

### Execution guards and ownership

The selected AccountsProvider retains the single financial owner. Presentation
does not supply capabilities. `restrictPartOneManagement` in
`src/platform/backup/native-data-management.ts` returns `executionAvailable=false`
and rejects file selection, copy, import preparation/commit, Restore inspection/
preview and Export before underlying effects. The selected owner's
`importCashRecords` also rejects. `native-local-backup.ts` refuses creation before
native setup/capture. `use-data-backup.ts` exposes `startBackup: () => false`;
`use-data-management.ts` independently checks `canRunDeferred` in handlers.
Automatic settings parse only `enabled:false` and the controller forces Off.
Disabled provider choices issue no product provider capability. Informational
navigation and frequency preferences are not execution activation.

The native Reset composition remains separate: verified bound identity,
notification readiness, one-shot hold, operation receipt, preference/financial
maintenance claim, generation reconciliation and authoritative completion.
Complete Reset additionally requires verified no-obligation lifecycle inventory;
unknown/connected state remains protected. Candidate backup opening and directory
creation durably invalidate prior absence before effects using existing
maintenance admission. Part 2 must preserve this write-before-effect boundary.

### Part 2 implementation order and activation checklist

Part 2 is **HOLD** until the owner-approved PR47 → PR48 → PR31 → Transaction
functionality sequence is complete; this document changes no PR scope or HOLD.
Do not infer detailed PR48/PR31 completion from this local checkpoint. No Part 2
implementation or native/cloud execution is authorized by this handoff.

1. Reconcile actual Financial Domain/Transaction/Ledger contracts and supported
   account/archived/evidence semantics before expanding portable snapshots or
   imports. Reuse V11 portable compatibility; changing portable or operational
   schemas needs its own approved design/migration, never a silent widening.
2. Complete reviewed recovery/enrollment UX and native key-custody requirements:
   independent external recovery confirmation, lost-key/invalidation/reinstall
   refusal, locked-device/background policy, measured KDF/memory and v1 recovery.
   Preserve retained backups and immutable maintenance history. No recovery
   success from a local key copy or a new identifier alone.
3. Extend the existing Backup Owner, not a parallel owner: authoritative status
   for existing/connected obligations, lifecycle invalidation across every new
   entry point, serialized foreground/background admission, and operation-bound
   recovery. Current local fresh-absence proof is not remote account inventory.
4. Bind the existing Google candidate to separately approved product enrollment,
   actual signing/OAuth identity, scopes, account change, expiry/refresh and
   protected token lifecycle. Implement iCloud separately with Apple team,
   capabilities, container/entitlements and native account/availability evidence.
5. Connect one existing coordinator to manual/scheduled work only after durable
   cross-runtime claim/CAS, OS callback registration, due/Off/maintenance gates
   and read-only reconciliation of uncertain effects pass. Never reconnect and
   blindly resend or treat a saved frequency as active scheduling.
6. Issue operation-specific Restore/Import/Export capabilities only after owner
   admission, full image/semantic validation, supported mapping and native file
   privacy/cancellation/duplicate handling. Encrypted Backup creation and plaintext
   Export have different consent and recovery contracts. Preserve product guards
   until each feature is independently approved and verified.
7. Accept exact signed candidates on disposable Android and iOS: interruption at
   every durable boundary, process death/restart, native files/backup exclusion,
   notification ownership, lock/invalidation, provider-account changes, uncertain
   uploads, replacement/Restore rollback and independent cross-device recovery.
   Synthetic PASS and compiled SDK code do not substitute for these checks.

Required regression gates, independent review, owner activation and final merge
approval remain separate. Historical Windows Data failures and Theme failure
must remain visible rather than being skipped or relabeled as acceptance.

## Isolated Reset hold confirmation

The owner-approved Stage F.1 Reset path uses one continuously held control for
five seconds inside the existing BottomSheet. The initial footer only arms it.
Early release, additional pointers, pointer exit, lifecycle invalidation, stale
binding or uncertain timer contact cancels the hold. The animation cannot grant
admission. Soft haptics use the existing preference-gated provider.

Opaque hold evidence binds operation ID, reset-financial/reset-app kind, UI
session, database identity and generation. It expires and is consumed once at
the existing coordinator admission boundary. Reset no longer accepts typed RESET
as authorization. Restore retains its typed RESTORE policy. Restart recovery
uses durable intent and receipts, never replayed gesture evidence.

Production shows a truthful hold preview and issues no destructive confirmation
evidence. Only isolated composition binds the hold to the synthetic Reset
engines. Native owner identity, gesture/accessibility/haptic acceptance and
crash durability remain separate gates. A screen-reader activation cannot
instantaneously confirm deletion. No new schema or durable confirmation store
is introduced.

Initial backup delivery boundary (historical; expanded module status below supersedes feature exclusions): owner-approved initial Data & Backup slice. More → Settings section → Data & Backup is a sibling immediately below App settings. Restore, portable copies/sharing, Export and both resets remain unavailable. Comprehensive D1.6 is owner-deferred, not passed; focused physical backup acceptance remains a merge decision gate.

## Ownership and consistency

The existing synthetic V11 composition owns admission. `captureBackup` refuses busy owners, active editors, pending/uncertain recovery, in-flight reads and reminder effects. It holds financial/reminder admission while a process-retained preference barrier drains admitted writes, reads exactly seven raw AsyncStorage records, and holds their writers through the SQLite snapshot. A queued preference change may be rejected with a retryable error; no optimistic preference value is backed up. These are separate persistence systems, not one atomic transaction.

The existing manager adds one queue-owned `BEGIN` read transaction. Snapshot SQL verifies exact V11, full financial history, both empty recovery lanes and every stored reminder through existing verifiers. It uses that exact scoped session; no second owner, migration, checkpoint, journal acknowledgment or raw database/WAL copy. Schema descriptors come from canonical migration definitions; checked-in column inventory is independently compared with real SQLite in round-trip tests. Unsupported schema/value types fail closed.

Each SQLite cell is tagged `text`, `integer` or `null`. Integer decimal text is obtained with SQLite CAST after observing typeof; no JavaScript numeric conversion occurs. V11 has no REAL/BLOB columns. Raw text/evidence and raw preference values/absence survive without normalization. Tables include all active/archived records, ledger, immutable evidence, receipts, metadata and empty journal tables. Built-in group definitions are code, not missing database rows.

The startup policy changes to require full restart for an older retained composition. The canonical native registry is never replaced. Backup sessions are retained per canonical owner; only immutable status/receipts survive in memory, never passwords or financial payloads. Native notifications are neither read nor changed by backup; only their SQLite preferences are captured.

## Container contract

### DBR.01 protection policy and inactive candidate v2 format

**Approved interaction, not yet executable:** `Back up now` is one tap in both modes; no per-backup password sheet. Encryption Off is the default and means *password enrollment Off*, never plaintext backup. Encryption On requires an explicit, once-only password enrollment and verified protected key custody before the UI can report On. Until secure custody **and portable recovery** pass admission, the direct action is unavailable. The former timer-based UI preview has been removed; it created no file. Existing v1 artifacts and their original-password Restore/portable-copy paths remain supported. The existing v1 format, AES-256-GCM and PBKDF2-HMAC-SHA-256 (600,000 iterations) are unchanged. The v1 engine is independently testable with a transient password, but its API cannot supply the new password-free one-tap recovery contract.

**Proposed key hierarchy:** Create a 256-bit random data-encryption key (DEK) for each backup using verified native CSPRNG. Encrypt the canonical financial/preferences payload with AES-256-GCM under that DEK. Create a separate 256-bit random recovery root key (RRK) during enrollment, render it as a checksummed human-readable recovery code, and require an explicit external save and confirmation challenge. A device vault key (DVK) is generated independently. Protected Android Keystore/iOS Keychain-backed custody retains the DVK and a device copy of the RRK for subsequent one-tap creation; the user-held external recovery code is a separate recovery path. For each artifact, wrap its DEK independently under keys derived from the DVK and RRK, with distinct HKDF-SHA-256 context strings and AES-256-GCM nonces. Encryption On adds a third DEK wrap under a KEK derived from the once-enrolled password using a separately reviewed password KDF. Protected custody retains that derived KEK for later one-tap creation; the raw password is discarded. The password KDF's per-enrollment salt and parameters must be recoverable in the artifact so the original password can derive the same KEK on another device. Recovery never depends solely on the device copy. No unprotected DVK, RRK, KEK or raw password may be stored in AsyncStorage, SQLite, ordinary preferences, financial payloads, logs, analytics or crash reports.

**Candidate standalone envelope `tkmoneybackup` version 2 (inactive):** Retain `.tkmoneybackup`. Bounded canonical UTF-8 JSON has exactly `metadata`, `recipients`, `ciphertext` in that order. `metadata` has exact canonical order `format: tkmoneybackup`, `version: 2`, `suite: AES-256-GCM+HKDF-SHA-256+PBKDF2-HMAC-SHA-256`, `mode: off|on`, 16-byte random `backupId`, 12-byte random `payloadNonce`, 16-byte `recoveryKeyId`; it exposes no financial fields or account identity. Recipient order is exactly `device`, `recovery` in Off and `device`, `recovery`, `password` in On. Each has a unique 16-byte key ID, a unique 12-byte wrap nonce, and 48-byte wrapped DEK (32-byte ciphertext plus 16-byte tag), all lowercase hex. Password additionally carries an enrollment salt of 16 bytes and the fixed candidate PBKDF2-HMAC-SHA-256 work factor 600,000. The recovery recipient key ID must equal `metadata.recoveryKeyId`. Unknown fields, duplicate IDs, any other mode/version/suite/work factor or noncanonical encodings fail before KDF. The canonical payload/plaintext limit remains 16 MiB and 100,000 rows; the v2 envelope limit is `2 * MAX_BACKUP_BYTES + 8192` bytes. A production decoder must also enforce byte counts and memory bounds before allocating or deriving keys.

**Non-circular authentication order:** (1) Validate bounded canonical header and recipient *descriptors* (kind, IDs, nonces, salt/work factor), then generate a distinct random 32-byte DEK per backup. (2) For each recipient independently derive a 32-byte wrap key with HKDF-SHA-256 from its protected DVK, externally recoverable RRK, or enrolled password KEK, using `backupId` as salt and domain-separated info equal to canonical `{context:"tkmoneybackup-v2/dek-wrap",header,descriptor}`. Encrypt the DEK with AES-256-GCM using that descriptor's nonce and the same canonical bytes as wrap AAD. This step has no dependency on other recipients. (3) Assemble the complete ordered manifest including *all* wrapped DEK ciphertexts. Encrypt the canonical financial payload under the DEK with AES-256-GCM using `payloadNonce` and canonical `{context:"tkmoneybackup-v2/payload",header,recipients}` as payload AAD. (4) Serialize the exact canonical envelope. On opening, validate structure and limits before KDF, unwrap one DEK with the chosen credential, then require the payload tag to authenticate the *entire manifest* and mode before accepting any data. Removal, insertion, replacement, downgrade or transplant of a recipient fails authenticated opening. An attacker possessing an authorized recovery credential can intentionally create a new valid artifact; the format does not assert immutable provenance or a signature. The pure contract is `src/data/backup/v2-contract.ts`; independent Node/Noble fixtures cover these bytes. DBR.01C adds an isolated candidate writer/reader, but no production v2 writer or Restore decoder is enabled. Cryptographic field encoding and performance still need independent review.

**Recovery and lifecycle contract:** Off artifacts have device and recovery wraps; On artifacts have device, recovery and password wraps. Thus a copied artifact can be recovered on another device using the external recovery code in either mode, or the enrolled password for an On artifact, without trusting its original device. Reinstall or device loss destroys local custody; restoration requires the separately retained recovery code or an On password, with no server escrow or hidden fallback. The recovery code itself must be independently recoverable by the user outside the app; an on-device protected copy alone does not meet this gate. Password change applies to future artifacts only until an explicit, authenticated, independently verified migration of old files is specified. Old passwords and recovery codes remain necessary for old artifacts; the app must not silently delete their only recovery path. Key rotation creates new versioned IDs and retains old protected keys while referenced files remain. Turning On or Off never decrypts or rewrites existing artifacts implicitly. Disablement removes future password enrollment only after verifying the recovery path for existing artifacts; it does not erase the old password wrap. Lost-response, interrupted write and finalization handling uses the existing incomplete → authenticated readback → one move → independent final authentication → receipt lifecycle, without retry/delete/overwrite after uncertainty.

**Threat model and trust boundaries:** Assume a hostile cloud store or copied local file can read, drop, reorder, replace and replay bytes; an untrusted provider response can be lost or stale; app processes can die between every journal, filesystem and network effect; an account can disconnect or change during an await. AES-GCM tags protect confidentiality and integrity of financial payload and the full recipient manifest against an attacker without a recipient root key. They do not establish human identity, freshness against deliberate replay of an older valid artifact, prevent denial of service, or protect a fully compromised unlocked device. Provider login controls remote access but is not a decryption key. The device protected store, native CSPRNG, provider OAuth binding, SQLite V11 owner, durable journal and independently retained recovery code are distinct trust boundaries. The journal and account identity need authenticated local storage/integrity so a forged receipt cannot drive Last backup/Backup size. All receipt transitions fail closed after ambiguous responses. The exact PBKDF2 cost, nonce generation policy, independent RNG health, key-custody access class, old-key retention and secure memory handling require security review and measured device evidence. Password-derived KEK should be derived from the original enrollment password and artifact-carried enrollment salt; it is not a hard-coded app key. No raw password or recovery secret may enter normal preferences, files, logs, analytics, crash reports or evidence screenshots.

**Pure adapter boundary proposed for later implementation:** `ProtectedCustody.status()` returns unavailable unless native SecureStore/Keystore/Keychain binding, allowed lock-state access, verified enrollment, independent external recovery confirmation and required key IDs are all established. `ProtectedCustody.withRecipientRoot(kind,keyId,operation)` must release a 32-byte root only transiently for a single operation and clear mutable copies afterward; it must never expose a persistable raw secret. `RecoveryEnrollment.confirmExternalCode(challenge)` commits a portable recovery path only after an out-of-app saved-code challenge. `CloudProviderPort.admit()` returns provider/account/connection identity only after fresh authenticated verification; `uploadOnce(operationId,artifact)` requires conditional create; `findRemote(operationId)` and `readRemote(remoteId)` are read-only exact-ID operations. `CloudJournal` requires durable atomic CAS across process entry points. No implementation of these native or provider ports is bound; returning unavailable is the current safe behavior.

**Portable recovery matrix and destructive lifecycle gates:**

| Situation | Off | On | Required independent evidence before activation |
| --- | --- | --- | --- |
| Same installed device with valid custody | Protected DVK or RRK copy | Protected DVK/RRK or enrolled KEK | One-tap backup and authenticated open; no repeated password entry |
| Reinstall, device loss, Android→Android, iOS→iOS or cross-platform new device | Separately retained external RRK recovery code | External RRK code or original enrolled password | Export artifact, remove original device custody, open on another installation and compare full payload |
| Wrong/missing recovery material | Refuse | Refuse | No plaintext output, false receipt or fallback |
| Provider account unavailable or switched | Suspend cloud action; local files remain | Same | Remote identity and access are separate from decryption credential; never infer access from a local key |
| Password change/turn Off, key rotation or reset | Old RRK and artifact versions remain recoverable | Old password or RRK remains needed for old artifacts | Verify retained old-path recovery before deleting custody; no implicit rewrite or deletion |

A recovery code's display, external-save confirmation challenge, lost-code disclosure, import ergonomics and password enrollment/rotation UX require separate owner approval under the existing sheet/navigation architecture. There is no escrow. A protected on-device RRK copy cannot substitute for the external code. If external confirmation has not completed, v2 backup admission remains closed.

**Pinned Expo SDK 58 feasibility review (documentation/source, not physical validation):** Official `expo-secure-store` SDK 58 docs describe Android SharedPreferences encrypted under Android Keystore and iOS Keychain storage. Android uninstall removes its keys, so Android Auto Backup must exclude SecureStore ciphertext; the SecureStore config plugin excludes it by default unless custom backup rules are supplied. iOS Keychain values can survive reinstall but this is explicitly not guaranteed and cannot count as portable recovery. `requireAuthentication` can be invalidated by biometric enrollment changes and is unavailable in Expo Go with biometrics unless the app has `NSFaceIDUsageDescription`; neither behavior can be treated as a reliable unattended background key release. SDK 58 SecureStore exposes `keychainAccessible` policies including `WHEN_UNLOCKED`, `AFTER_FIRST_UNLOCK` and device-only variants, but the choice for background access, lock state and portable custody needs native validation and security review. The installed Expo package catalog advertises `expo-secure-store ~58.0.4`, `expo-background-task ~58.0.14` and `expo-task-manager ~58.0.15`; these are **not** dependencies or configured permissions in this branch.

Official SDK 58 BackgroundTask docs describe Android WorkManager and iOS BGTaskScheduler as deferrable scheduling, not exact daily/weekly/monthly execution. Android has a 15-minute minimum; iOS timing is OS decided and a physical iOS device is required for meaningful testing. Expo multiplexes tasks through one worker, and registration/Info.plist identifiers and background `processing` mode require a native build/config review. A retained frequency preference does not establish registration or admission. Need a durable single-flight journal, provider conditional-create/readback adapters, authenticated account binding, verified protected credential availability during callbacks and real Android/iOS background/reinstall tests before enabling it. Official sources: [SecureStore SDK 58](https://github.com/expo/expo/blob/sdk-58/docs/pages/versions/v58.0.0/sdk/securestore.mdx), [BackgroundTask SDK 58](https://github.com/expo/expo/blob/sdk-58/docs/pages/versions/v58.0.0/sdk/background-task.mdx), [SecureStore SDK 58 API](https://github.com/expo/expo/blob/sdk-58/packages/expo-secure-store/src/SecureStore.ts). No native dependency, entitlement, provider connection or schedule was activated in DBR.01B.

**Admission and verification gates:** Determine the pinned SDK 58 official `expo-secure-store`/native-module behavior, including Expo Go, device lock, biometric invalidation, background access, Android backup exclusion and iOS Keychain accessibility before choosing the adapter. No new dependency or entitlement is selected by this specification. If custody, CSPRNG, portable recovery confirmation or native filesystem capability is missing, show Unavailable and create no artifact; never fall back to plaintext, ordinary storage or a fake key. Verify synthetic vectors with independent AES/KDF implementations, wrong/missing credentials, tampered wraps/AAD, bounds, v1 compatibility, six Account Groups/immutable ledger, interrupted files and receipts. Test actual Android/iOS reinstall, device loss simulation, and cross-device restore using an exported artifact and separately retained recovery material before v2 activation. A separate security review and owner authorization must approve the exact field encoding, KDF/work factors, protected-store policy, recovery UX and v2 migration; this text is a design candidate, not a format activation or claim that those tests ran.

### DBR.01C inactive codec and recovery foundation

`src/data/backup/v2-container.ts` now implements a separately testable candidate writer and reader using the pinned Noble AES-256-GCM, HKDF-SHA-256 and PBKDF2-HMAC-SHA-256. The writer takes an already owner-validated V11 payload, protected root inputs and an injected random-byte port; it generates a fresh DEK, artifact ID and nonces, independently wraps the DEK, authenticates the complete manifest and serializes canonical bounded JSON. The reader validates structure/version/suite/work factor/length before password derivation, unwraps exactly the selected device/recovery/password recipient, authenticates the payload and validates the complete existing V11 schema, immutable evidence shape and seven preference records. It compares the re-encoded plaintext bytes before returning. All mutable local DEK, wrap-key and plaintext buffers are cleared in `finally`; JavaScript strings, engine copies and garbage collection cannot guarantee erasure. No file-writing or UI entry point calls this codec, and it is not a production Restore path. The production random port must be verified native CSPRNG; injected deterministic randomness is only a fixture.

`src/data/backup/v2-recovery.ts` proposes `TKR1` followed by eight uppercase 8-hex-character groups for a 32-byte root and one 8-hex-character checksum group. The checksum is the first four bytes of SHA-256 over the domain label `tkmoneybackup-v2/recovery-code-checksum` concatenated with the root; the 16-byte recovery key ID is derived with the separate `tkmoneybackup-v2/recovery-key-id` label. The checksum detects transcription errors and does **not** authenticate the code or prove external retention. The pure enrollment draft requires a matching code confirmation before it releases a root; cancellation and one-time extraction clear the draft's mutable root. Display/copy and a host-only confirmation are insufficient evidence of an externally saved code. The encoding, external-save UX, full lifecycle and native custody require independent security review and separate owner approval before activation. The pure retirement predicate refuses removal of the final claimed external recovery path of any retained artifact; a production implementation must verify those references against authenticated artifact inventory and preserve old credentials during rotation, password change, encryption disablement and complete Reset.

The new codec and synthetic six-group fixture demonstrate format-level device-independent recovery, archived records, exact preferences and immutable ledger evidence; this is **not** physical Android/iOS, reinstall, lost-device or cross-platform provider acceptance. Strict version routing never passes malformed v2 to v1; the existing v1 bytes, password KDF, encrypted copy and Restore entry points are unchanged. Node crypto independently opens a Noble-produced v2 artifact. Wrong credentials, checksum corruption, recipient/metadata tampering and bounds fail closed.

The inactive coordinator now defines an atomic durable `beginUpload` boundary: a scheduled attempt must be due under the same authority that advances its journal phase, so Off before this boundary prevents upload. After admission, the operation is retained for proof/reconciliation even if Off changes. `recoverInactiveBeforeUpload` may atomically release a claimed/prepared record only after a durable ownership fence proves its original worker inactive; another active coordinator's reconciliation cannot abandon it. A production journal must implement the schedule and lease/fencing invariants durably across process entry points. `invalidateConnection` increments a presentation generation; both manual and reconciliation recheck account/connection and generation after `journal.complete()` before displaying success. The durable original-account receipt remains even if the UI callback is stale. Readback validates nonsecret receipt fields and account binding, while the production journal must authenticate its stored record so ordinary preferences cannot forge success. These ports remain unbound and synthetic tests are not evidence of durable native behavior.

### Final cloud execution and scheduling decision

`Back up now` is enabled only for a connected, authenticated and freshly verified provider: Google Drive on Android; Google Drive or iCloud on iOS. `None` and an expired/unavailable provider disable it. Pressing it starts one operation immediately, regardless of automatic frequency, including Off. The automatic preference controls only scheduled execution: Off disables scheduling; Daily, Weekly and Monthly request the corresponding native OS-supported background schedule. A saved frequency by itself does not establish native scheduling. Background work may be delayed or skipped by OS policy, connectivity, credential lock, battery conditions or maintenance admission; it never advertises a guaranteed wall-clock execution. Disconnect or loss of provider verification suspends scheduling and manual admission. Schedule preferences must survive restart under the existing preference boundary, while credentials and key material use protected native custody. Provider identity, token scope, refresh lifecycle and secure storage require separate reviewed adapters; no provider is connected in this build.

One authoritative coordinator must own both manual and scheduled requests. Admission checks provider/platform identity and token validity, recoverable encryption custody, native storage/runtime capability, V11 owner/maintenance state, and single-flight ownership before capture. Scheduled requests additionally check persisted frequency, an OS callback registration tied to the current installation and a due window; manual requests never check frequency. The coordinator claims a durable random operation ID **before** artifact creation, then uses the existing exclusive engine to prepare and verify the encrypted local artifact. A production journal must atomically claim across foreground/background processes and CAS each transition (`claimed → prepared → uploading → observed → complete`) with durable flush; a plain AsyncStorage read-then-write lock is insufficient. Persist `uploading` before the external effect. The journal stores only nonsecret operation/provider/account/connection IDs, local artifact ID/digest/time, remote ID and verified receipt, with authenticated integrity and an account-scoped lookup. It must preserve an ambiguous transition as uncertain, never release a potentially uploaded operation. The provider must conditionally create or otherwise enforce exact operation-ID idempotency. These production journal/provider adapters are **unbound**.

After upload, perform an authenticated fresh readback of the exact remote object. Compare exact ciphertext bytes and digest to the retained local artifact, then independently authenticate/decode those bytes and compare the complete captured image through the existing backup engine. Provider API acknowledgment, object presence, ETag or local creation receipt alone never yields cloud success. Only a durable verified cloud receipt may set Last backup/Backup size, recording provider/account/operation/remote/artifact identities, digest, bytes and verified time. A local artifact remains locally managed when cloud fails; no local-only success is reported.

On a lost response, interruption or uncertain upload, retain the journal and local artifact, suppress success and allow only read-only exact operation-ID remote reconciliation with authenticated bytes; never blindly retry upload, overwrite or delete. A restarted coordinator reopens the same durable record. If no remote object can be proved, leave it uncertain for explicit recovery. Account switch or lost connection clears in-memory receipt display; a receipt for another account is never displayed. Scheduled Off before the durable upload boundary cancels that scheduled attempt; after that boundary it must preserve evidence and reconcile. Concurrent foreground/background requests cannot both claim. This pure coordinator is unbound to UI, native schedule, provider or storage; synthetic tests prove control flow, not device durability.

Extension `.tkmoneybackup`, UTF-8 canonical JSON envelope with `metadata` and lowercase hex `ciphertext`. Metadata fields in canonical order: format `tkmoneybackup`, version 1, cipher `AES-256-GCM`, kdf `PBKDF2-HMAC-SHA-256`, iterations 600000, 16-byte random salt and 12-byte random nonce. The entire canonical metadata JSON is GCM additional authenticated data. Ciphertext includes the 16-byte authentication tag. Strict equality against the supported header rejects unknown fields, algorithms and work factors before KDF execution.

Encrypted canonical payload: format `tk-money-local-v1`, application `tk-money`, producer appVersion, SHA-256 schemaDigest, canonical UTC createdAt, database snapshot and ordered seven-key preference list. Database includes exact schema objects/SQL as data, tagged tables, account count and SQLite allocated page bytes. SQL is never executed from an artifact by the app. The format is bounded to 16 MiB plaintext and 100000 total rows; envelope maximum is twice the plaintext limit plus 4096 bytes. This intentionally bounded in-memory v1 is not streaming and requires device memory/performance validation.

AES-GCM and PBKDF2 use pinned Noble implementations. Their published audit history is upstream evidence, not a claim that exact 2.5.0 releases received an independent audit for this PR. Known-answer vectors and independent Node crypto decryption exercise the selected implementation. Native `expo-crypto.getRandomBytesAsync` supplies randomness; the synchronous development fallback is never used. Passwords require 12–256 characters, reject surrogate code units, and are neither trimmed nor normalized. Prefer unrelated words. Password loss is unrecoverable. The KDF remains 600000 iterations; physical performance evidence is mandatory before any adjustment.

Only encrypted strings reach filesystem APIs. Derived-key and plaintext byte buffers are cleared in finally blocks. JavaScript strings, engine/native copies and garbage collection cannot provide guaranteed memory zeroization; no password/key/payload is persisted or logged. SHA-256 fingerprints are integrity checks, not signatures, provenance authentication or password substitutes. No forensic-erasure or production-storage security claim.

## Artifact lifecycle and status

Lazy native binding requires issued Account admission, matching SQLite/Documents roots and verified Expo Go experience suffix when applicable. Expo Go without a verified scope key is unsupported. The sole destination is `tk-money-local-backups-v1` below that private Documents root. No external chooser, sharing or network transfer.

A cryptographically random 128-bit artifact ID creates an exclusive `.incomplete` file. The incomplete file is read back, authenticated/decrypted and fully compared against the captured payload before finalization. Finalization then moves it exactly once without overwrite to `.tkmoneybackup`. Independent full final-file readback must match written bytes, authenticate/decrypt, pass complete structural/schema validation and equal the owner-verified captured payload before success. Previous artifacts are never overwritten or deleted. Native rename/durability semantics remain physical acceptance questions.

Process death before finalization leaves incomplete evidence. Death/lost response after finalization leaves a saved file whose integrity is not rechecked. Restart inspection never labels either verified. A successful receipt says verified **at creation**, not currently verified. Reinspection clears the in-memory receipt. There is no automatic retry, deletion or fabricated success after uncertainty. New retries use new IDs; failed files remain for future separately approved management. History reports filename/size/status only, never trusts filesystem creation time as verified backup time. Verified creation time is available only from a freshly authenticated creation receipt.

Private local backups can be lost on uninstall/device loss. OS-managed backup may include app files; exclusion has not been established. Restore acceptance and disaster recovery are not delivered by this feature. Physical devices must establish native root isolation, atomicity/interruption behavior and KDF/memory usability independently of hosted tests.

## Validation

Focused tests reconstruct all V11 tables in a disposable host SQLite fixture, restore trusted canonical triggers/indexes only in that fixture, reopen through the existing V11 owner and compare the complete logical snapshot. This is test infrastructure, not a shipped Restore path. Cover all six groups, archived Cash, reminder records, exact evidence/types/preferences, external WAL commits, pending recovery, admission races, cryptographic vectors/independent implementation, wrong password/tampering, response loss/storage exhaustion, prior artifact preservation, duplicate work and history verification status.

Physical Android/iOS checklist: record exact candidate SHA, device/OS/Expo version and admitted scope; restart fully; create a six-group synthetic backup; record KDF and total duration/responsiveness; inspect encrypted scoped artifact; verify readback; restart and observe not-rechecked history; test interruption/storage failure only in disposable fixtures; ensure earlier backups and source records remain intact; verify password concealment, screen readers, keyboard, larger fonts, Light/Dark and Solid/Liquid navigation. NOT_RUN until actual evidence exists. No branch publication/APK is authorized.

## PR #47 focused final review corrections

The backup session exposes unchecked/checking/ready/unavailable admission, initially unchecked. Ready requires exact owner storage/recovery capture, issued native scope, filesystem method/directory inventory checks and an async-native-randomness plus AES capability probe. No file or financial payload is written by the cryptographic probe. The readiness probe does not claim spare disk capacity or future native success; actual artifact writes still fail closed.

Create backup and password submission are disabled until readiness is verified. Owner changes invalidate readiness; returning to idle requires explicit Storage information inspection. Execution rechecks the owner before/after asynchronous native checks and again within the exclusive snapshot, so stale UI readiness cannot authorize backup. Native bindings are revalidated rather than treated as permanently available. Missing capabilities do not block Account Runtime. Older retained owners fail the updated startup-policy check and require full restart.

A temporary verification failure never calls finalize. An uncertain move is never repeated. A final-file verification failure cannot produce a success receipt. The session becomes unavailable after an unconfirmed attempt and requires explicit inspection before a new, independently identified backup; no artifact is blindly retried or deleted. Both temporary and final verifications perform authentication, complete payload validation and exact comparison to captured source data. Existing backups remain untouched.

## PR #47 native completion correction

The pinned `expo-file-system@58.0.18` declarations (`build/internal/NativeFileSystem.types.d.ts`) define `File.write` and `File.move` as `Promise<void>`, and `File.text` as `Promise<string>`. The scoped native binding and its testable adapter await these operations. Temporary authentication starts only after writing completes; final authentication starts only after moving completes. Native rejections propagate to the existing session failure path, without a receipt, deletion or automatic retry. No-overwrite checks and native `overwrite: false` remain in place.

`File.create`, `Directory.create`, `Directory.list` and existence/size/name getters are synchronous in this pinned API; their exceptions propagate through the async adapter/opening call. Android and iOS implementations agree with these signatures. Awaiting completion does not establish crash durability, atomic rename or physical storage isolation; those remain focused physical acceptance questions.

Five asynchronous native-adapter regressions exercise delayed write/move completion and authentication ordering, rejected writes, rejected moves, async read/synchronous create failures, and final-target collision preservation. They use the production adapter with synthetic native-shaped ports and the real artifact/session flow. Comprehensive D1.6 remains DEFERRED and focused Android/iOS physical backup acceptance remains NOT_RUN.


## Expanded Data & Backup module status

Owner explicitly expanded existing Draft PR #47 on 2026-12-13. Backup format, cryptography, KDF, scoped artifacts, V11 schema and production guard are unchanged. Earlier review receipts apply only to their recorded SHAs. The implementation below adds safe preparation and synthetic maintenance execution; **native Restore replacement and both Reset executions remain unavailable**. This is a partial delivery with genuine safety blockers, not a claim that the entire module is accepted.

### Restore preparation

Select a finalized `.tkmoneybackup` from the existing scoped private backup inventory and enter its original password. An incomplete artifact cannot be selected. Re-read the final artifact; authenticate/decrypt with the existing bounded AES-GCM/PBKDF2 format and exact structural/schema validator. Reconstruct in a new memory-only SQLite connection and execute only this release's canonical schema and parameterized data insertion. No artifact-supplied SQL is executed. The pinned Expo SQLite path utility special-cases `:memory:`; the adapter also verifies the returned database path. This connection cannot open an arbitrary, retained, diagnostic or active path.

Canonical immutable triggers are suspended only inside the isolated reconstruction transaction and recreated from trusted release constants before exact schema/full financial verification and commit. Transaction rollback restores guards after failure. Every integer is inserted via SQLite `CAST(? AS INTEGER)` from validated signed-int64 decimal text; no JavaScript numeric conversion. Existing full-history, journal, foreign-key, receipt/evidence and reminder verifiers validate the result. Canonical column/row ordering and all financial tables must match the source image exactly. SQLite page allocation is not compared across reconstruction.

Preview retains authenticated artifact identity/digest, creation time, schema, counts and bytes, never the password or plaintext financial image. Active data is unchanged. A future executing adapter must reread/authenticate the selected artifact and confirm its digest; a historical preview is not authority. The sheet requires explicit RESTORE confirmation but replacement is visibly disabled with safety blockers. Private artifact selection is delivered; portable backup import and portable backup copies are not.

### Export contract

Explicit privacy disclosure precedes an OS folder chooser. The export captures financial data through the existing exclusive V11 owner, reminder admission and seven-preference barrier; only financial tables are exported. `tk-money-records-v1-<random128>.json` is unencrypted JSON: format `tk-money-financial-records`, version 1, UTC capture time, schemaVersion 11, restorableBackup false, warning and named table records. Record fields retain `{type,value}` tags; integer values are decimal strings, including original SQLite precision. Include active/archived accounts, ledger, account metadata and financial evidence/reminder preferences; omit pending recovery slots and all seven application preference records. Capture refuses unresolved financial recovery. Limit the encoded export to 16 MiB.

The user chooses the destination through the OS. No automatic cloud sync/provider integration, external network request or portable encrypted backup sharing is introduced. OS providers offered by the picker are user-selected destinations. Native exclusive creation (`overwrite:false`), awaited write and independent exact readback precede success. Random identities preserve previous files. Cancellation/failure produces no success claim; a partial **unencrypted** file may remain at the chosen destination, with no arbitrary cleanup. File-picker platform behavior, cancellation, provider permission lifetime and large export usability require focused device acceptance.

### Shared maintenance protocol and reset policy

One coordinator handles Restore, Reset financial and Reset app using exclusive-owner ports. Typed RESET/RESTORE and authoritative prerequisites precede claiming admission. A complete target must already pass isolated financial validation. Claim blocks all financial/reminder/preference operations; source digest is rechecked. Persist and independently reread an exact scoped operation intent before native notification effects. The separate `data-maintenance-intent-v1:<SHA256(scope)>` key survives seven-key preference reset and financial replacement. It stores bounded versioned operation identity, source/target digests, artifact reference, phase/time and the seven non-financial preference values; no password, key or financial payload. Unknown/corrupt/foreign-scope intent fails closed. Compare-and-set runs under the exclusive owner; this is not a cross-process lock.

Phases: intent → notifications → database → preferences → reconcile → generation → verify → complete. Verified notification cleanup must prove native experience isolation before issuing an ownership inventory. Labels alone cannot prove ownership. Cancel only the supplied verified ownership set, await effects and re-inspect for absence. Unsupported inventory, foreign ownership, lost responses or uncertain postconditions quarantine cleanup, block financial replacement and require safe reinspection after restart; no global cancellation.

Financial replacement requires an **atomic operation-specific receipt in the same SQLite transaction**. A lost commit response stops; resume inspects this exact receipt before any retry. Missing receipt permits one apply only if source digest still matches; unknown/mismatched receipt blocks. A state hash or an AsyncStorage marker is not a commit identity. This receipt contract is tested with persistent synthetic ports; no native issuer is fabricated. The reusable replacement primitive is tested with disposable V11 databases, never bound to the active native owner. Permanent guard removal and schema changes are not introduced.

Preference restoration applies only the ordered seven-key image, preserving null absence and raw values. Each key is idempotent and followed by exact readback under preference admission. Reset financial preserves all seven byte-for-byte and rejects an unverified Main Currency. Reset app applies canonical INR/no Subs/default display, System theme/font, Solid, Green, haptics On and empty custom groups. Six built-in groups remain code definitions. The original fresh Default Cash bootstrap generates the reset target in isolated fixtures: one Cash account, zero opening balance/ledger and verified currency, with original valid create evidence. No hand-made financial receipts or opening entries.

Reconcile reminders against the new verified financial state; then idempotently replace/revoke runtime generation, stale editors, callbacks and projections by operation ID. Reverify DB, preferences, notification postconditions and generation before durable complete and admission release. Any uncertain phase retains intent/admission; restart must recover before ordinary financial admission. Restore interruption additionally requires password reentry to reconstruct the target from its encrypted artifact. No password is persisted. Native provider startup recovery wiring remains withheld with native destructive activation.

Back up & reset requires a verified recovery artifact matching the source digest, full reconstruction/restoration readiness and independent recheck before any financial apply. Failure blocks deletion. Its native control remains disabled because those readiness prerequisites are unresolved. Reset without backup and Cancel are disclosed alongside it; only Cancel is currently executable. Existing encrypted artifacts are outside reset ownership and never deleted. No unrestricted preference clear, filesystem/database deletion, retained V3/diagnostic access, production activation or forensic-erasure promise.

### Unresolved authoritative prerequisites

- Focused Android/iOS experience-scoped native storage isolation and process/interruption behavior: **NOT_RUN**.
- Verified native notification ownership, isolation, uncertain cancellation/reconciliation disposition: **UNRESOLVED**. No native verified inventory issuer.
- Reset/Restore-specific atomic receipt compatible with **exact V11**, without spoofing financial evidence: **UNRESOLVED**. A separate coordination record cannot resolve SQLite commit identity. A separately reviewed receipt/schema strategy is required before wiring destructive maintenance.
- Whole-runtime generation replacement, stale native owners/callbacks/projections and retained Fast Refresh acceptance: **UNRESOLVED**. No native generation replacement permit is issued.
- Therefore the live native session exposes authentication/preview/export only and no destructive coordinator/apply port. The screen cannot override these blockers. Synthetic protocol PASS does not close them or imply D2 completion.

Comprehensive D1.6 remains **DEFERRED**, focused physical module acceptance **NOT_RUN**, PR-specific advisory/security disposition and exact-head owner merge authorization open. Do not merge on historical backup-only reviews.

### Expanded validation and device acceptance

Host fixtures cover complete six-group encrypted round trip through the actual reconstruction primitive, exact V11/immutable guards, malformed schema/evidence refusal and rollback, prepared/committed recovery refusal, both reset targets, seven-key preservation/defaults/absence and partial-write recovery, versioned export accuracy/native async ordering, restore metadata privacy/admission and duplicate requests. Protocol fixtures fault before/after every durable phase, lose commit/preference/reconcile/generation/verification responses, inspect exact receipt identity, reject stale owners/changed payloads and preserve backups. Native-shaped notification fixtures exercise scoped cleanup and quarantine. These are synthetic evidence, not native destructive acceptance.

Focused physical Android/iOS: record exact HEAD/tree, device/OS/Expo version and experience scope; exercise existing backup; authenticate a six-group private artifact (right/wrong password, corrupt/incomplete artifact, memory/performance); verify preview and unchanged source; explicitly export to a chosen trusted folder (cancel, permission loss, storage exhaustion, prior file preservation, readback and precision); inspect disabled destructive actions, exact disclosures/RESET field/Cancel; screen reader, keyboard/larger fonts, Light/Dark/System and Solid/Liquid. Destructive native interruption tests remain blocked until receipt/isolation/generation prerequisites are resolved under a separately reviewed activation strategy. No APK/Expo publication is implied.

## Final owner specification correction — current implementation boundary

The 2026-12-13 final owner specification supersedes the earlier UI/ordinary export contract. Existing encrypted backup v1 is unchanged. More retains Data & Backup immediately below App settings. Final screen sections are Backup & Restore (Back up, Restore, Backup history), Automatic Backup (Automatic backup, Last successful backup), Data Management (Export data, Import data, Storage information), then Reset (Reset contents only, Complete reset). Dedicated history, automatic settings and simplified read-only storage routes use the existing design system; no developer storage mode, schema, database path, cipher identifiers or diagnostics are displayed in those normal screens.

Manual encrypted portability uses the OS folder picker and an exclusive random `.tkmoneybackup` destination. Authenticate/decrypt and validate the source before copying. Await native write, read back bounded bytes, compare exactly, authenticate/decrypt again and compare the complete payload before success. Only encrypted bytes reach this backup-copy writer. No source backup is deleted. User-selected encrypted files may come from local or OS-provided cloud documents; this is not an automatic provider connection. Selection uses a fixed bound with asynchronous `FileHandle.readBytes`, with synchronous close in `finally`; file growth cannot cause an unbounded read. Passwords remain transient and are never reused for automatic backup.

History shows location/destination, measured size, honest creation time and verification state. Unknown creation times remain Unavailable. A fresh authenticated preview retains only metadata (up to 100 entries) for this process; after restart unknown files require authentication again. A record verified at creation is not currently reverified. No filesystem time or filename is treated as proof. Incomplete files cannot be selected for Restore. Cloud inventory is Unavailable without a verified provider connection. No history deletion or cleanup is shipped.

### Ordinary record formats v2 and supported Import

Ordinary export v1 (internal table/evidence dump from the earlier unpublished candidate) is superseded. All normal exports now use `tk-money-records-v2`: public account balances and ledger entries only. Exclude immutable command JSON, operation keys, recovery journals, reminder preference internals, credentials, keys, passwords, security/diagnostic metadata and application preferences. Encrypted restorable backups continue to preserve complete financial evidence separately.

CSV, JSON and XLSX share ordered fields: `format, record_type, record_id, account_id, name, account_type, currency, status, event_id, event_kind, effective_date, recorded_at, minor_units`. Values are strings; `minor_units` is exact signed decimal text in the currency's posting precision, never a JavaScript floating amount. Account IDs preserve relationships. `account` rows include account name/type/currency/status and total balance; `entry` rows include entry/event/account relationships, event kind, dates, currency and amount. This public mapping does not export bank payment modes or loan/investment contract terms and is not a restorable application snapshot.

JSON envelope: `{format:'tk-money-records-v2',version:2,records:[...]}`. CSV uses RFC-style doubled quotes/newline quoting and a JSON string literal in every data cell. The literal leading quote prevents formula interpretation and numeric/date coercion while preserving apostrophes/control escapes exactly. This deliberate mapping is documented rather than claiming arbitrary spreadsheet compatibility. XLSX is a single-sheet OOXML ZIP with only five known parts and inline text cells; no formulas, macros, shared strings, external relationships or numeric coercion. XML strings are escaped. Unsupported third-party formats/mappings are rejected.

Bounds: 4 MiB input/output, 10000 public records, 4096 characters per field, 8 MiB combined expanded XLSX, exactly five whitelisted ZIP parts, no ZIP64/encryption/extra entries, 12 nested XML tags and bounded tag count. ZIP headers/offsets/declared sizes are checked before decompression. Streaming Inflate receives at most 512 compressed bytes per push and rejects actual output beyond the declared bounded size, including dishonest ZIP expansion claims. DTD/entities and formula/external relationship constructs are rejected; no XML/network evaluation occurs. Ordinary exports are explicitly unencrypted; user disclosure precedes OS destination selection, and OS providers may transfer selected files. Write/readback is awaited; a partial file may remain after failure and is never blindly deleted.

Import adds supported records, never restores a snapshot or directly inserts imported rows into SQLite. Current supported semantic subset: active Cash accounts with zero balance or exactly one opening entry, valid existing new-account name/amount policy, valid dates and currently enabled posting currencies. At most 100 accounts/200 records. All rows are parsed, relationships/currency/history validated and converted into existing Cash domain commands before the first mutation. Unsupported groups/history are rejected as a whole, not silently ignored; all six groups remain exportable. Preview lists names, amounts/currencies and duplicates. Explicit confirmation is bound to that exact preview; cancellation/replacement invalidates pending records, and no plaintext import draft is persisted.

The exclusive V11 owner claims the existing financial/reminder/backup gate and holds the preference barrier through execution. Re-read the full verified image and preferences at confirmation. Stable purpose-prefixed identities derived from the supported source mapping prevent cross-format duplicate imports. Existing identity with conflicting account data is an error, not a silent overwrite. Each addition uses existing stage/commit/verified-result/acknowledgment paths and immutable receipts. Interrupted/lost commits preserve the original journal; do not generate a new operation or automatically retry. Earlier confirmed additions can remain after a later uncertain result; UI reports partial uncertainty and directs existing Account recovery. Refresh the existing runtime before claiming the result. Retained startup policy v5 requires full restart for an older owner; no registry replacement or production activation.

### Automatic backup and provider prerequisites

`automatic-backup-v1` stores only versioned nonsecret options: Off, iCloud/Google Drive choice, Daily/Weekly/Monthly, Wi-Fi only and retention 7/15/30. Default Off is owned by `defaultAutomaticSettings`. Unsupported enabled records fail closed. Options can be saved under preference admission while Off, with readback; no scheduler, credential request, upload or deletion is activated. Connection remains Not connected; last success remains Unavailable without verified evidence. Schedule calculations are calendar-aware eligibility only, not an exact-time promise.

Synthetic protocol ports enforce verified consent/account/key recovery, maintenance suspension and Wi-Fi admission before secret access. Capture consistently, encrypt on-device with a separate protected automatic recovery secret (never the manual password), upload to a unique owned object, independently download/authenticate and compare payload, recheck account identity, then record verified success. Tampering or identity change cannot produce a success timestamp. These are tested capability contracts, not connected native providers. Retention is a preview-only plan with no deletion port; foreign/unverified objects and the only verified replacement are preserved. Existing backups remain untouched.

Native protected key/token custody, automatic key creation, background access and cross-device recovery are NOT implemented or verified. They must be supplied together: cryptographically generated automatic key/recovery material; OS-protected custody with an explicit lock/background accessibility policy; separately verified recovery on another device; explicit consent and account binding; scoped token refresh/revocation/disconnect; durable uncertain-upload reconciliation; and background admission against pending maintenance/recovery. No ordinary preference/backup contains provider credentials or automatic keys. The native provider/key issuer remains absent, so automatic activation is unavailable rather than using an insecure fallback.

Official source verification (2026-12-13 UTC): [Expo DocumentPicker source docs](https://github.com/expo/expo/blob/main/docs/pages/versions/unversioned/sdk/document-picker.mdx) require native build configuration for iCloud storage and identify iCloud container environment and team/bundle-linked key-value entitlements. [Expo BackgroundTask source docs](https://github.com/expo/expo/blob/main/docs/pages/versions/unversioned/sdk/background-task.mdx) describe deferred WorkManager/BGTaskScheduler execution, battery/network constraints and app-kill limitations; these unversioned docs do not prove this installed binary's capability. Pinned SDK58 filesystem declarations and implementation support awaited manual file/folder pick/read/write operations, not automatic iCloud/Drive integration. No native entitlement/plugin change is made.

Exact external prerequisites: iCloud needs Apple team/bundle identity, approved iCloud container/CloudKit/ubiquity entitlement configuration, account availability, signed native integration and device tests; Google Drive needs owner-configured platform OAuth client IDs/redirects and consent, minimum `https://www.googleapis.com/auth/drive.appdata` access to appDataFolder, verified account identity, protected token lifecycle and native/background integration. Never embed a client secret in an installed app. Use platform OAuth with PKCE and verified redirects; verify refresh/revocation and scoped upload/download before connection status becomes verified. Developer entitlement/OAuth configuration and permission to build a native candidate are absent. Direct current Apple/Google/Expo documentation URLs failed at the hosted proxy with 403; Expo official GitHub docs were read, while full current Apple/mobile OAuth platform verification remains an explicit gap. The [official Google app-data upload sample](https://github.com/googleworkspace/node-samples/blob/main/drive/snippets/drive_v3/appdata_snippets/upload_appdata.js) was read and independently confirms `drive.appdata` and `appDataFolder`; its server-side GoogleAuth example is not used as native mobile OAuth implementation. OS document picker access does not imply these automatic-provider prerequisites are satisfied.

### Persistent ownership and reset policy extension

| Owner/state | Manual Backup / Restore policy | Reset contents only | Complete reset |
| --- | --- | --- | --- |
| Exclusive V11 financial tables, account/ledger/evidence/receipts and reminder preferences | Complete encrypted financial image; trusted schema only; recovery must be resolved | Remove under verified maintenance; original zero Default Cash bootstrap | Same; default verified Main Currency |
| Two existing financial recovery lanes | Refuse occupied/uncertain lanes; never acknowledge as a backup/reset shortcut | Resolve through original authorized path first | Same |
| Seven existing AsyncStorage preferences | Exact raw values and absence; legacy format retained | Preserve byte-for-byte | Canonical defaults read from existing parsers/factories, including the shared haptic parser |
| Automatic options, `automatic-backup-v1` | Excluded from manual v1 to prevent restoring consent/activation; retain local Off/options | Preserve; suspend all work during maintenance/recovery | Off from canonical factory; no resume without consent |
| Provider OAuth credentials / automatic protected key & recovery custody | Never ordinary preferences, logs or manual backup payload; native issuer absent | Preserve verified custody/connection; suspend effects | Disconnect and clear local credentials only through verified native mechanism; never destroy sole recovery material; remote revocation only if confirmed |
| Scoped private encrypted artifacts and authenticated metadata in process | Preserve; reauthenticate before use; metadata alone is not restore admission | Preserve | Preserve and keep recovery compatibility |
| App-owned cloud artifacts | No live provider/inventory yet; all credentials/key prerequisites apply | Preserve, no retention while suspended | Preserve; no cloud deletion |
| User-selected import/export/portable-copy files and OS provider grants | Input untrusted; ordinary exports disclose plaintext; encrypted copies authenticated | Never delete or reset unrelated OS/provider state | Same; installation, host accounts, permissions and Expo identity remain |
| Scoped durable maintenance intent outside seven reset keys | Bounded operation metadata and seven nonfinancial preference values, no secret/financial payload | Survives until postconditions verified | Same; not cleared by its own operation |
| Verified owned notifications and runtime generations | Reconcile against verified new data; native isolation/issuers still unresolved | Owned-only cleanup; revoke stale owners | Same |
| Retained V3, diagnostic databases, unrelated host state | Never opened by this feature | Never touch | Never touch |

Native reset/restore execution remains blocked by the existing exact-V11 atomic receipt, notification ownership/uncertain effects, physical isolation and whole-runtime replacement prerequisites. The generic complete-reset disconnection contract refuses to clear the only recovery mechanism and distinguishes local disconnect from unconfirmed remote revocation; no native issuer is wired. The new automatic option record does not weaken those gates. No cloud key or credential exists in this implementation to reset, and no account/backup deletion is simulated.

### Dependencies and remaining acceptance

Pinned new pure-JavaScript format libraries: fflate 0.8.4 and fast-xml-parser 5.12.1 (MIT); versions/integrities and dependency metadata checked before install. Nine new non-root lock entries, no existing non-root resolution changed. Both platform exports exercise Metro/Hermes compatibility; successful bundling is not a parser security audit or physical acceptance. Fresh full/production npm advisories remain six inherited moderate package records/five advisory IDs, no high/critical; new libraries are not named in this inventory. Separate expanded-scope owner security disposition remains required.

Host validation includes all six export groups/precision, CSV formula/text edge cases, bounded/malformed XLSX and ZIP expansion, command-based Cash import/duplicates/conflicts/concurrency/lost commit, transient preview cancellation, encrypted portable copy, cloud protocol admission/integrity/account isolation, Off settings/calendar eligibility/retention boundaries, safe disconnect and read-only measurement. Physical Android/iOS picker/provider, key custody, background, rendering/accessibility and destructive interruption acceptance remain NOT_RUN. Comprehensive D1.6 is DEFERRED. All work remains in PR #47; blocked functionality is not silently transferred to another PR, and this candidate does not claim complete cloud/destructive delivery.

Final code-review correction: the XML rejection scan stops at either angle bracket, so repeated malformed `<a` starts cannot rescan the remaining input quadratically. A generated 80 KiB adversarial worksheet must reject within the bounded host regression. Existing ZIP/expanded-size, XML depth/entity/formula/external-relationship limits remain in place; this does not replace physical performance acceptance.


### Approved Manage Backup presentation (2026-12-13)
Data & Backup now contains Manage Backup and Restore under Backup & Restore; Data Management and Reset remain unchanged. Existing automatic-backup route hosts Manage Backup to preserve route inventory. Last backup, size and destination come only from a current authenticated creation receipt; after inspection, existing files remain not verified. Back up now opens a shared destination sheet; Local Storage leads to the password sheet, unavailable cloud providers remain disabled, and iCloud is shown only on iOS. The separate automatic provider/frequency/retention sheets save nonsecret preferences while actual automatic backup stays Off. Wi-Fi-only remains a preference; no retention deletion. Backup encryption is required, and Backup history opens the existing history route. All previous technical/physical/security blockers remain unchanged.


### Grouped backup settings presentation (2026-12-13)
Manage Backup uses a passive Last backup/Backup size card, standalone Back up now action, grouped Backup settings (one Backup location, Auto backup, Backup encryption), and a separate Backup history entry. Local Storage is the only active destination. Direct cloud options are disabled; Wi-Fi-only is hidden while no cloud location is selectable. No new destination persistence or automatic activation is introduced. The existing stored provider and Wi-Fi preferences remain unchanged. Retention preference (7/15/30) now lives in Backup history with its own shared sheet; no automatic deletion is enabled. Previous presentation descriptions are historical where superseded.


### Manage backups sheet (2026-12-13)
The Backup screen replaces the dedicated history screen with a controlled Manage backups sheet. Local inventory lists observed files only after successful inspection, uses authenticated creation times where available and filenames otherwise, identifies incomplete/unrechecked files, and preserves all artifacts. Save encrypted copy reuses the existing password-authenticated, bounded native portable-copy operation; its result is shown only after verified readback. Delete is disabled. Retention remains a saved preference, accessible from the sheet with no automatic cleanup. Restore preview remains on Data & Backup. The prior history route description is superseded; all native/cloud/security gates are unchanged.


### Backup encryption presentation and deferred security work (2026-12-13)
The approved UI opens an information/warning sheet from Backup encryption, then Create password. The same controlled form is available directly from Back up now. Password reveal is opt-in for the current draft, confirmation must match, and admission reuses the existing 12–256-character password validator. Dismissal, submit and focus loss clear the draft and reveal state. This is **one manual backup password**, not a persistent encryption setting; the UI explicitly says the password is not saved. No format, key derivation, ciphertext, automatic backup or restore execution changes.

**Deferred owner-approved UI-first backlog (not implemented):** design reusable password enrollment/change and protected key custody (iOS Keychain / Android Keystore via a reviewed native secure-storage adapter); device lock/background access policy and app switcher privacy; separate cryptographically generated recovery material, evaluate a 64-digit recovery-key UX without committing to a format until threat-model review; cross-device recovery verification, old-backup compatibility and password/key rotation without destroying sole recovery material; consent/account binding, automatic backup key separation and cloud provider setup, migration/versioning and independent crypto/security review. Never store a plaintext password in ordinary preferences, SQLite, logs or telemetry, never silently downgrade encryption, never claim a recovery mechanism before verified recovery, and never reuse the manual password for automatic jobs. Add native interruption/lock/reinstall/cross-device acceptance and recovery/rotation tests before enabling persistent custody or automatic execution. Existing manual v1 and all destructive/cloud gates remain unchanged. The 64-digit recovery key is a future design option only, not an available control.


**Owner clarification: default Off and explicit opt-in.** The future reusable backup password setting starts Off for new installations. User explicitly selects Turn on, creates and confirms a password (or a reviewed recovery mechanism), and only after verified protected enrollment may the setting display On. No automatic enrollment, fake success, or silently unencrypted artifacts. Existing manual v1 backups require their per-backup password even when saved password setup is Off. UI-first checkpoint labels Off as Saved password setup and exposes existing single-backup password creation; persistent On, change/disable workflow and key custody remain deferred. Any proposal for genuinely unencrypted backups requires a separate approved security decision and format/recovery review, not this UI change.


### UI-only encryption opt-in test flow (2026-12-13)
Owner clarified desired product behavior: Backup encryption defaults Off, user may explicitly turn it on after creating and confirming a password; it must not silently enable by default. For UI testing only, admitted development/Expo Go runtime shows labelled in-memory Off/On state, explicit Turn on, matching test password confirmation, and Turn off. Confirmation clears the test password and does not create a backup, save a key, change actual encryption, or persist state. Remount resets preview Off. Manual v1 backups still require password encryption in this build, regardless of preview state. Before production, separately design and approve password-free backup behavior, at-rest/storage-provider protections, explicit risk disclosure, format/version compatibility, recovery and secure enrollment/disable/rotation; do not silently introduce plaintext or weaken existing v1. All earlier custody/cloud blockers remain. This supersedes the prior single-backup action from the encryption information sheet for admitted UI testing.


UI wording refinement: the encryption information sheet uses **Create password** to enter the password form. Only the form's final **Turn on** action confirms activation (simulated for UI testing until secure enrollment is implemented).


Encryption UI testing refinement: one BottomSheet remains visible across introduction, password entry, and simulated success. Title is always Backup encryption; the same footer Button changes Create password → Turn on → Done. Successful confirmation clears the test password before displaying success, and Done dismisses. Reopening the On state exposes Turn off. Password reveal is a switch row. Actual security enrollment remains deferred; replace temporary UI state/callbacks with verified real state during implementation.


### Backup presentation pacing (2026-12-13)
Data & Backup and Backup defer initial or non-ready inspection until their native opening transition completes and two cancellable frames pass; direct first routes and Reduce Motion bypass the native event requirement. A ready shared session is reused across the two screens; its inventory is last observed, not a proof that files are unchanged. Explicit Refresh backups re-inspects; actual create rechecks native admission/capabilities independently. Keep the shared keyboard-aware BottomSheet host stable for the complete Backup screen, position dynamic status after primary controls, and guard child navigation against repeated taps. Existing native and cryptographic gates are unchanged. Physical transition smoothness and keyboard timing require Android/iOS acceptance.


### Cloud destination versus device-only backup (2026-12-13)
Owner approved cloud-only Backup location: None by default, Google Drive and iCloud (where platform-appropriate) unavailable until secure provider implementation. Local Storage is not a cloud destination. The existing Back up now action remains the only manual local creation button and retains current mandatory encryption; explicitly disclose that it creates a device-local copy and does not activate cloud backup. Manage backups is in the Local backup group, including existing portable-copy action. No duplicate Create local backup action. Private app storage may be removed by uninstall or device loss; portable copies outside app storage have separate recovery characteristics. Cloud selection, account connection, persistence, scheduling and real encryption enrollment are future work; no activation or data deletion in this UI-only checkpoint.


Password creation UI uses the shared controlled PasswordField for both password and confirmation. Each has an independent trailing eye action inside its existing outline; no separate reveal row. Both start masked and reset on dismissal, focus loss and confirmation. No new credential storage or security enrollment; existing one-sheet primary footer remains unchanged.


Focus-scoped password reveal: both fields start masked. Only the currently focused field's eye is enabled; explicit tap reveals that field only. Changing focus or blurring masks it, and switching fields never automatically reveals the next password. Controller owns a single active/reveal state, not two independent booleans. Reset on dismiss, route focus loss or confirmation. This is UI behavior only; no credential custody changes.


Inline backup UI test supersedes the previous per-backup password entry in this preview screen: Back up now remains on the same screen, shows Backing up... and inline Preparing... (UI preview), and returns to idle action with explicit no-file completion. No actual backup is created; Last backup and Backup size remain sourced from actual receipt/inventory. The native encrypted create implementation is retained, but UI creation is temporarily disconnected until secure direct-backup enrollment and the separately approved optional-encryption design are implemented. Do not invent a password/key or silently write plaintext. Remove the short cancellable UI-only timer when wiring the real operation; use real operation progress then. Existing saved-copy authentication and management remain unchanged.


Backup summary visual: owner-selected pinned Material Symbols cloud outline stays fixed, with one centered native spinner inside it while the inline backup preview runs. Existing summary dimensions and verified receipt data remain stable. The button switches text only; no second spinner or sheet.


Cloud summary icon preview state: plain cloud for idle, plain cloud with spinner while preparing, cloud_done when the simulated backup completes with encryption Off, cloud_lock whenever simulated encryption is On and preview is not running. Turning encryption Off restores the corresponding idle/completion icon. This is not evidence of a real backup or encryption; existing explicit UI-preview disclosures and actual receipt data stay unchanged. Use original pinned Google outlined glyphs (weight 400, optical size 20), same summary canvas.


Backup location uses the owner-selected pinned Google Material Symbols Outlined add_to_drive glyph for Google Drive only (weight 400, optical size 20, existing settings-row size and secondary tint). Other destination rows and unavailable provider behavior are unchanged.


Backup location uses the owner-selected pinned Google Material Symbols Outlined cloud_upload glyph for iCloud (weight 400, optical size 20), matching Google Drive's existing settings-row size and secondary tint. Both providers retain unavailable behavior; iCloud remains iOS-only.


Backup location None uses the pinned cloud_off glyph. None, Google Drive and iCloud use the existing RTL-aware disclosure chevron, without visible Selected/Unavailable values; accessibility labels and unavailable explanatory text preserve state. Providers remain disabled and iCloud remains iOS-only. The current location is displayed on the main Backup screen. No cloud connection behavior changes.


Backup summary cloud, cloud_done and cloud_lock use the owner-approved 64dp backupSummary icon role (previously 48dp), retaining the small centered native spinner and 24dp destination icons. Last backup and Backup size remain receipt-derived; confirmed empty ready inventory displays Never and a neutral size dash, while unknown/unverified history displays neutral dashes. Simulated completion never manufactures receipt data. Error/availability details remain separately visible below the controls.


All Backup and Data & Backup sheets reuse the existing BottomSheet shell and shared selection/form components. Selectors use OptionRow radios for preferences and format/artifact choices; cloud location remains a grouped Chevron action list with disabled providers. Forms use compact header/ghost action and roomy content/footer; password eye controls reveal only the focused field and reset on lifecycle/operation transitions. Nested copy and retention Back return to Manage backups; explicit taps use the preference-controlled haptic provider. Reset/restore replacement remain blocked; direct backup and encryption remain preview only. Summary cloud icons use original weight 300, 64dp; location icons use original weight 200, 24dp. Previous weight-400 Backup exceptions are superseded; existing keypad Backspace exception unchanged.


More > Data & Backup uses the pinned original home_storage weight-200 optical-size-20 glyph on the existing 24dp settings-row canvas, with the same primary theme tint as sibling More rows.


Data Management Export and Import rows use paired 24dp weight-200 file outline icons: original pinned upload_file with upward arrow and documented local download_file with the same outline and a vertically reflected downward arrow. Existing row tint, callbacks and admission remain unchanged.


Backup and Restore rows use paired local original storage_backup and storage_restore icons, same rounded storage drive with two indicator dots and opposite arrows. Both use the existing 24dp settings-row size and weight-200 outline geometry, primary theme tint; no changes to backup/restore admission or execution.


Reset contents only uses original pinned ink_eraser and Complete reset uses the original pinned optical-20 delete variant, both weight 200 and 24dp settings-row size with destructive tint. Default delete remains unchanged on other screens. Reset execution remains unavailable.


Reset contents only and Complete reset share one confirmation/countdown/completion UI preview in DataManagementSheet. The single footer changes from Reset Data/Reset App to Cancel to Done; no typed RESET field. The 5-second countdown is cancellable on dismissal, focus loss, background or busy state and has no destructive port. Scope disclosure comes from maintenanceDisclosure; actual deletion, cloud disconnection, preference reset and post-reset navigation are not enabled. Completion explicitly states no data deleted; Done closes the sheet. Restore confirmation remains unchanged.


Restore UI uses four main stages in the existing shared sheet: source, details/unlock, account selection, preview result. Local files/system picker retain authentication and isolated verification; verified account metadata is transient, never cached with artifact receipts. All accounts selected initially; app settings unchecked. Explicit sample flow is available without a real file. Cloud providers remain disabled and current encrypted format always requires original password, irrespective of preview encryption preference. Restore progress is UI-only; no conflict resolution, data replacement, preference writes or actual cloud authorization. Done closes the sheet.


Owner decision: full-backup-only restore supersedes selective restore UI above. Three stages in the same sheet: source, backup details/unlock with full replacement disclosure and Restore Data, then preview progress/Done. A future admitted full restore replaces financial snapshot and saved owned preferences together. No account list, selection or settings checkbox; no per-account metadata retained. Current encrypted files still require successful authentication and isolated reconstruction, and sample path remains explicitly UI-only. Cloud and destructive execution remain unavailable.


Restore password visibility is determined by the selected backup contract, not the current encryption preference. The existing local/system-picker format is always encrypted and must authenticate. Explicit synthetic Encryption On/Off restore examples exercise the same three stages: Off omits password/eye/validation; On uses test-only `preview-only`. Neither enables real unencrypted files, cloud access or restore writes.


Restore now auto-detects the selected supported envelope before details; no encryption status row, manual choices or user-facing sample credentials. Structural detection and decryption share one strict parser. Detection binds selected bytes by digest, and authentication rechecks that digest before decrypting. Invalid or unsupported files fail closed. Only v1 AES-256-GCM is currently supported; unencrypted files remain unsupported. The off render state is an internal test fixture, not a real restore path. No destructive execution or cloud authorization.


Restore location details use a display-only projection. Local Storage and system-picked file omit Account. Future authorized Google Drive/iCloud details include Account immediately after Location using provider-supplied display identity (Unavailable if absent; never infer an email). Cloud remains disabled and is not a real restore source. No change to encryption detection, validation or execution admission.


Storage information uses the existing admitted snapshot's SQLite page_count × page_size and schemaVersion. The measured local summary combines that logical allocation and observed scoped backup file bytes only when both measured; it excludes WAL/SHM, other app files and cloud, and is not total device/app storage. Incomplete local files contribute bytes but not saved backup count. Unknown inventory stays unavailable, observed empty inventory is zero. Existing route retained; no new storage write or maintenance authority.

### Post-audit stabilization
Restore Local Storage loads its own scoped read-only inventory on explicit selection, not on Data & Backup menu focus. Only observed finalized files can be selected; failed listing is not an empty inventory. Picker cancellation is distinct from failure. Storage status distinguishes unmeasured/partial reports from measured totals.

Cash import v2 account identities derive only from source account ID; old content-derived identities remain immutable and exact legacy replay is accepted. Because legacy receipts do not retain the original source ID, unmatched imports in a database containing legacy import IDs fail closed pending explicit reconciliation, rather than guessing. The confirmed plan fingerprint includes command semantics and duplicate identities; execution-only recordedAt is excluded. Exclusive owner compares the freshly planned fingerprint before the first command and requires a new preview on change. Runtime contract v6 requires full restart for older retained owners. No native destructive capability is enabled.

## DBR.01D isolated native protected custody and artifact/journal candidates

This checkpoint adds executable **inactive synthetic/development** candidates, without changing the approved UI, v1 format/Restore/encrypted-copy behavior, canonical V11 owner, provider presentation or cloud gates. Full native policy, executable validation instructions and physical acceptance matrix are in [DBR.01D native acceptance](DBR.01D-NATIVE-ACCEPTANCE.md). Actual recoverable cloud backup remains unverified; DBR.01 is not complete. Next milestone: DBR.07 Google Drive Integration after the documented prerequisites.

- `protected-custody.ts` implements versioned strict protected DVK/RRK/derived password KEK/separate journal integrity records, key identities, verified asynchronous write/readback, protected generation manifests, durable intent and final commit pointer. Cross-runtime custody SQL lock serializes all native awaits. Restart reconciliation can finish only a durable confirmed generation, validates its predecessor identity and every key, and never regenerates a recovery root. A pre-confirmation interruption requires recovery/disposition. An interrupted unconfirmed mode replacement retains the old verified generation; confirmed replacements reconcile forward. No record deletion/retirement API exists.
- `begin()` exposes preparing, recovery-confirmation-pending, protected-persistence-pending, readback-verification-pending and Ready; interruption/invalidation/recovery-required and sanitized failure states are explicit. Ready requires all required key/manifest/commit readback. `changeMode()` appends a generation, retains DVK/RRK/integrity and every historical password credential, derives a new KEK only for explicit On/password enrollment and never persists the password. Root rotation/retirement remains a separately reviewed lifecycle decision. No production setting is reported On by these candidates.
- `prepareRecoveryEnrollment()` transfers and wipes randomness ownership, bounds lifetime to at most five minutes, clears its code reference on confirmation/cancellation/expiration/invalidation, wipes mutable buffers and rejects stale/single-use callbacks. Strings/native/GC copies cannot be reliably zeroized. A successful re-entry is a confirmation, not proof of indefinite external retention. Unknown inventory is represented by null and refuses retirement; verified empty inventory is distinct. TKR1 remains unapproved for user-facing activation.
- `native-protected-store.ts` uses only asynchronous SecureStore APIs. iOS uses WHEN_PASSCODE_SET_THIS_DEVICE_ONLY, with no background-access weakening. Android uses the SDK's Keystore-encrypted SharedPreferences; the selected no-prompt policy does not guarantee unlocked-device access or hardware backing. Application-visible key bytes are exportable to admitted application code. Foreground-only candidate admission defers all background work. Expo can return null on native invalidation; that is missing required custody, not permission to create another key.
- `native-backup-candidate.ts` explicitly checks synthetic development/native/runtime/owner/foreground admission and verified Android binary backup exclusions. It is unbound to startup/UI/TaskManager and refuses Expo Go custody admission. Existing Expo Go bundles stay compatible. `expo-secure-store 58.0.4` is the sole added dependency/lock record, consistent with installed Expo 58.1.3 and online compatibility metadata. No plugin, manifest, entitlement, identity, permission or background registration was changed. Native configuration introspection equals baseline. A minimal reviewed Android exclusion/configuration change requires separate authorization before physical execution; current config is not an exclusion PASS.
- `v2-artifacts.ts` reuses the existing artifact engine's capture, awaited incomplete write, authenticated exact payload readback, no-overwrite exactly-once finalization and independent final authentication. Native v2 files use a separate scoped candidate directory, the existing filesystem adapter and v2 byte limit; native size checks precede text allocation. V2 payload JSON byte budgeting precedes serialization/allocation and crypto. Artifact/file/journal artifact ID equals authenticated envelope backupId; the random coordinator operation ID identifies its separate attempt/provider conditional-create key. Journal retains their explicit tuple and digest. Returned verification callbacks reopen custody rather than retain secret key buffers. `loadArtifact()` independently authenticates retained native v2 files after restart, checks filename/envelope identity and returns the exact tuple for coordinator comparison with the durable pending digest. No production v2 creation/Restore route is added.
- `durable-cloud-journal.ts` plus `native-backup-metadata.ts` implement a bounded HMAC-authenticated isolated SQLite metadata candidate with cross-runtime transaction/CAS, generation fencing, operation tombstones, account-scoped receipts, validated transitions, restart reconciliation and atomic scheduled due/Off/account/connection/maintenance admission. Missing inventory refuses ordinary reads. Older pre-upload owners can be fenced and released; uploading/uncertain effects remain read-only reconciliation work, never blind retries. HMAC is not universal rollback protection. This DB stores no financial records, roots/passwords/tokens and does not replace the financial V11 owner. Real providers remain unbound.

Physical enrollment/protected-file/reboot/lock/invalidation/reinstall, Android→Android, iOS→iOS, cross-platform recovery and physical KDF runtime/peak-memory approval are **NOT_RUN**. Host failure-injection, six-group/archived ledger/preferences, Node/Noble/v1, concurrency/restart and bundle results are recorded in the canonical task brief and exact-head PR receipts. One-time recovery UX/format, final KDF, accessibility/native configuration and provider activation remain owner decisions. No new recovery screen, repeated password prompts, real upload, automatic scheduling, destructive Restore/Reset, native build/publication or merge.


## DBR.01D corrections and DBR.07 executable Google Drive candidate

The three P2 findings are corrected by an external nonsecret durable genesis/history guard, identical UTF-8 metadata byte bounds with rollback, and authoritative recovery of pre-upload phases after lost responses. Complete protected-domain loss cannot silently generate new roots. Unknown local/journal/remote inventory and reinstall/new-device provenance fail closed. The existing protected native adapter, immutable generation manifests, v1 compatibility, canonical V11/preference ownership and approved UI remain intact.

[Google Drive candidate contract, implementation, evidence and acceptance](GOOGLE-DRIVE-BACKUP.md) documents executable authorization/token/provider/fetch/JWKS/coordinator integration. Candidate scope is appDataFolder/drive.appdata; generated remote IDs enter an authenticated reserved journal tuple before upload. Small files use multipart, large bounded files one resumable initiation/PUT with a transient session URI; uncertain outcomes only reconcile exact IDs read-only, without blind retry. Metadata, downloaded bytes and the complete v2 payload are independently authenticated/compared before any verified cloud receipt. Paginated inventory supports verified empty versus retained/unavailable evidence and read-only v1/v2 portable recovery. No deletion or destructive Restore is activated.

The DBR.07 checkpoint originally had no concrete native Google binding. Owner-authorized DBR.07B now adds a narrow local Expo module with debug-only official Credential Manager/AuthorizationClient and GoogleSignIn/AppAuth dependencies, bounded native HTTP/standard RSA, strict native epoch/account/actual-grant binding and a synthetic acceptance controller. Nitro/legacy Android implementations are not installed. Minimal SecureStore backup configuration is applied, with faceIDPermission=false and unchanged foreground-only WHEN_PASSCODE_SET_THIS_DEVICE_ONLY custody. Actual SDK binary compilation/linking, public Console/signing configuration, SDK protected session policy, physical scope/refresh/backup exclusions and recoverability remain gates; source/API compilation/introspection is not physical acceptance. [Native implementation and acceptance](GOOGLE-DRIVE-BACKUP.md#dbr07b-native-implementation-and-evidence). No production provider/upload, scheduling, UI binding, destructive activation, native binary build/publication or merge. TKR1/UX/KDF/advisory decisions remain open; DBR.07/DBR.01 are incomplete.
