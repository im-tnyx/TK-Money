# Private local backup v1

Owner-approved initial Data & Backup slice. More → Settings section → Data & Backup is a sibling immediately below App settings. Restore, portable copies/sharing, Export and both resets remain unavailable. Comprehensive D1.6 is owner-deferred, not passed; focused physical backup acceptance remains a merge decision gate.

## Ownership and consistency

The existing synthetic V11 composition owns admission. `captureBackup` refuses busy owners, active editors, pending/uncertain recovery, in-flight reads and reminder effects. It holds financial/reminder admission while a process-retained preference barrier drains admitted writes, reads exactly seven raw AsyncStorage records, and holds their writers through the SQLite snapshot. A queued preference change may be rejected with a retryable error; no optimistic preference value is backed up. These are separate persistence systems, not one atomic transaction.

The existing manager adds one queue-owned `BEGIN` read transaction. Snapshot SQL verifies exact V11, full financial history, both empty recovery lanes and every stored reminder through existing verifiers. It uses that exact scoped session; no second owner, migration, checkpoint, journal acknowledgment or raw database/WAL copy. Schema descriptors come from canonical migration definitions; checked-in column inventory is independently compared with real SQLite in round-trip tests. Unsupported schema/value types fail closed.

Each SQLite cell is tagged `text`, `integer` or `null`. Integer decimal text is obtained with SQLite CAST after observing typeof; no JavaScript numeric conversion occurs. V11 has no REAL/BLOB columns. Raw text/evidence and raw preference values/absence survive without normalization. Tables include all active/archived records, ledger, immutable evidence, receipts, metadata and empty journal tables. Built-in group definitions are code, not missing database rows.

The startup policy changes to require full restart for an older retained composition. The canonical native registry is never replaced. Backup sessions are retained per canonical owner; only immutable status/receipts survive in memory, never passwords or financial payloads. Native notifications are neither read nor changed by backup; only their SQLite preferences are captured.

## Container contract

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
