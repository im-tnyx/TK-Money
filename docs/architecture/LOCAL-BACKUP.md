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

A cryptographically random 128-bit artifact ID creates an exclusive `.incomplete` file. Finalization moves it without overwrite to `.tkmoneybackup`. Full final-file readback must match written bytes, authenticate/decrypt, pass complete structural/schema validation and equal the owner-verified captured payload before success. Previous artifacts are never overwritten or deleted. Native rename/durability semantics remain physical acceptance questions.

Process death before finalization leaves incomplete evidence. Death/lost response after finalization leaves a saved file whose integrity is not rechecked. Restart inspection never labels either verified. A successful receipt says verified **at creation**, not currently verified. Reinspection clears the in-memory receipt. There is no automatic retry, deletion or fabricated success after uncertainty. New retries use new IDs; failed files remain for future separately approved management. History reports filename/size/status only, never trusts filesystem creation time as verified backup time. Verified creation time is available only from a freshly authenticated creation receipt.

Private local backups can be lost on uninstall/device loss. OS-managed backup may include app files; exclusion has not been established. Restore acceptance and disaster recovery are not delivered by this feature. Physical devices must establish native root isolation, atomicity/interruption behavior and KDF/memory usability independently of hosted tests.

## Validation

Focused tests reconstruct all V11 tables in a disposable host SQLite fixture, restore trusted canonical triggers/indexes only in that fixture, reopen through the existing V11 owner and compare the complete logical snapshot. This is test infrastructure, not a shipped Restore path. Cover all six groups, archived Cash, reminder records, exact evidence/types/preferences, external WAL commits, pending recovery, admission races, cryptographic vectors/independent implementation, wrong password/tampering, response loss/storage exhaustion, prior artifact preservation, duplicate work and history verification status.

Physical Android/iOS checklist: record exact candidate SHA, device/OS/Expo version and admitted scope; restart fully; create a six-group synthetic backup; record KDF and total duration/responsiveness; inspect encrypted scoped artifact; verify readback; restart and observe not-rechecked history; test interruption/storage failure only in disposable fixtures; ensure earlier backups and source records remain intact; verify password concealment, screen readers, keyboard, larger fonts, Light/Dark and Solid/Liquid navigation. NOT_RUN until actual evidence exists. No branch publication/APK is authorized.
