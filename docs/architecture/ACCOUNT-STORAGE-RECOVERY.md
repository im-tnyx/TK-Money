# Account storage security and recovery

Status: C1g bounded SR-06 journal candidate implemented and tested; other production decisions, root/route recovery binding and native evidence pending. [Scope](https://github.com/im-tnyx/TK-Money/pull/31#issuecomment-7492992298). Baseline 45dda90ae9f94293631310bc63dddb827974aee4. [Account persistence](ACCOUNT-PERSISTENCE.md) and [finance domain](FINANCE-DOMAIN.md) remain authoritative for existing approved rules. Tracks [#8](https://github.com/im-tnyx/TK-Money/issues/8), [#10](https://github.com/im-tnyx/TK-Money/issues/10) and [Draft PR #31](https://github.com/im-tnyx/TK-Money/pull/31). Owner Go authorizes this proposal and synthetic test, not irreversible production decisions or migration.

## 1. Recommended decisions

| Decision | Recommended policy (owner approval required) |
| --- | --- |
| SR-01 Environment | Expo Go is synthetic-only. Production financial data requires a separately built native app with verified storage controls. No plaintext fallback. |
| SR-02 Storage | One app-private, nonpurgeable database per local installation; Android credential-protected noBackupFilesDir subdirectory and iOS Application Support private subdirectory, resolved by native platform code. Separate test and production identities/filenames. |
| SR-03 Backup and encryption | No automatic cloud backup, export or migration of the financial database or recovery journal; verify platform rules and use SQLCipher with a device-bound key. iOS exclusion is guidance, not an absolute guarantee. |
| SR-04 Key lifecycle | Cryptographically generated per-database key in platform protected key storage, no hardcoded key or logging. Provisioning and loss/reinstall reconciliation fail closed. |
| SR-05 Cash identity/date | Cryptographic UUIDv4, purpose-prefixed operation keys; explicit amount, local civil date captured at first confirmed Save, UTC command-recorded timestamp fixed across retries. No FX/default account, implicit blank-to-zero or date change on retry. |
| SR-06 Durable retry | One persisted pending Cash create slot in the same protected database, before financial posting; atomically mark committed with receipt and ledger; startup reconciliation before enabling writes. No auto-rekey or auto-post on restart. |
| SR-07 Recovery | Preserve DB on failure. No automatic reset, downgrade, repair, replacement key, cross-device restore or deletion. Explicit user acknowledgment and reviewed remediation. |
| SR-08 Delivery | Verify synthetic Android/iOS first; implement approved security and journal migration in bounded slices, then real-data activation. Other Account Groups remain separate. |

These choices affect privacy and possible permanent loss of user-created data. The proposed no-backup/device-only key policy deliberately trades restore convenience for locality; disclose loss on uninstall, lost/damaged device, inaccessible key or reset before real data use. A future encrypted export/restore policy requires its own scope. This does not approve the final SQLCipher/KeyStore dependencies, native build configuration, migration DDL, identity/date changes, or a release.

## 2. Platform constraints and production acceptance

- [Expo SDK 58 SQLite](https://docs.expo.dev/versions/v58.0.0/sdk/sqlite/): standard SQLite is available in Expo Go, SQLCipher is not. A native build with the SQLCipher config and rebuild is necessary. Verify cipher_version returns a valid value, supply the key immediately after native open before schema access/migration, prove a known encrypted DB rejects absent/incorrect keys and verify actual encrypted files. Unknown PRAGMA key may otherwise do nothing. Current unkeyed native factory is not a production encrypted opener; never open a production encrypted path with it. Enabling SQLCipher does not convert existing plaintext data.
- [Android Auto Backup](https://developer.android.com/identity/data/autobackup): default app data can be included in backups and transfers. Use credential-protected noBackupFilesDir (not cache or external storage), verify native path and both legacy and current extraction rules including relevant cloud, device and cross-platform transfer domains. Verify key-store backup exclusion and device behavior. Do not infer this from a JS path or allowBackup alone.
- [Apple file-system guidance](https://developer.apple.com/documentation/foundation/using-the-file-system-effectively) and [iCloud backup guidance](https://developer.apple.com/documentation/foundation/optimizing-your-app-s-data-for-icloud-backup): Application Support can be backed up by default. Mark private finance directory excluded, reapply and verify resource attributes after relevant file operations, including sidecars; exclusion is not a guarantee against all backups/restores. Keep files out of Documents, Files, shared containers, and purgeable cache/tmp. Use an independently reviewed [iOS file protection](https://developer.apple.com/documentation/uikit/encrypting-your-app-s-files) policy; recommend Complete for foreground finance data with lock/unlock-aware access. Do not simply close/recreate the root during an unresolved write.
- Key storage candidate: [Expo SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/) or equivalent native Keystore/Keychain service, verified against locked SDK before installation. Store only the encryption key and minimal provisioning identity, not financial commands or balances. Recommend iOS WHEN_UNLOCKED_THIS_DEVICE_ONLY, Android app Keystore protected storage with backup excluded. Key provisioning must distinguish fresh install, incomplete provisioning, missing key, existing DB and restored/reinstalled metadata. Never overwrite an existing DB or regenerate its key because open failed. Reconcile DB/key provisioning across crashes; no claim of atomicity across native key store and SQLite. Do not interpolate arbitrary key material into SQL; use reviewed native API or a validated fixed-format key. Never log key, SQL payload, names, amounts, file paths or raw exception.
- Threat model: app sandbox plus OS file protection and SQLCipher protect local file extraction within tested assumptions; not a guarantee against an unlocked compromised/rooted/jailbroken device, malicious runtime, screenshots or all OS backups. No auth, cloud, analytics of financial values or bank credentials introduced. Require redacted errors and fail-closed read/write gates, verify backup/transfer behavior and key lifecycle on actual Android/iOS native builds. App-level authentication, app-lock and export remain separate product decisions.

## 3. Cash-only identity/date proposal

Use cryptographically secure UUIDv4 via an approved SDK/platform provider (e.g. [Expo Crypto](https://docs.expo.dev/versions/v58.0.0/sdk/crypto/)); never Math.random or timestamp-only IDs. Generate distinct account, event, entry and operation UUIDs at first confirmed Save, not at every render/tap. Reserve account-create:v1:<uuid> and ledger-opening:v1:<uuid> namespaces; enforce prefix and uniqueness at repository admission and DB constraints, with a future shared namespace policy for new command families. Existing fixture keys remain synthetic; production admission is not yet implemented. Preserve operation receipts for the DB lifetime, no TTL or silent reuse.

Cash name uses existing canonical validation; recommend no arbitrary duplicate-name or count cap until product approves one, identify rows by stable ID. Amount remains explicit nonnegative exact minor units, zero has no ledger event, and blank is not zero. Only supported configured posting currencies. For the first Cash flow no backdated or future-dated user entry: derive the device-local Gregorian civil date at confirmation from local date components (not UTC ISO slice); capture UTC ISO milliseconds from the same instant as command-recorded time, not proof of actual commit time or trusted server time. Freeze both across retries. After a restart, if an uncommitted command has a previous effective date, explicitly show it and require confirmation of that same command or a safe cancellation before preparing another. Do not silently update the date. Opening history stays immutable. No new special account policy.

## 4. Durable Save and recovery design (C1g data-layer candidate; root/UI pending)

Use one versioned pending-create slot in the same protected DB. Proposed pending_cash_create relation holds exact validated full CashCreateCommand (including generated identities, effective date and recorded timestamp), operation key, semantic payload version/value, phase prepared/committed, and committed account ID if applicable. It is separate from the permanent account_create_operations receipt. The exact DDL, migration version, constraints, decoder and namespace admission require separate explicit approval; do not edit schema v1 in place.

1. Prepare immutable command only after explicit confirmation. Under serialized write, verify no outstanding slot, validate exact shape and payload, insert prepared slot and commit it. Only dispatch financial create after durable stage; an uncertain stage result must be reconciled rather than issuing a new key. No draft/financial payload in AsyncStorage, keychain, telemetry or a second database.
2. In the next serialized financial transaction, reread and validate the prepared slot, lookup the permanent receipt first, check authoritative history/admission and apply the existing opening plan. Insert account + optional event/entry + receipt, then mark the same slot committed with original account ID, all in one transaction. No nested database.write or separate transaction for the committed marker. Zero opening still has receipt. A failed transaction leaves the prepared slot, never a phantom balance. A conflicting receipt or malformed journal fails closed and preserves evidence.
3. Startup initializes schema and validates the slot plus receipt/history before permitting new account writes. For prepared with no receipt and authoritative absence, present explicit Resume same command or Cancel (check absence and no in-flight write in the cancel transaction). No automatic posting on restart. For committed and consistent receipt, show known committed account, refresh list only; do not create again. A prepared slot with an unexpected receipt, committed slot without matching receipt, unknown version, missing history, corrupt row or uncertain read is a blocked reconciliation state, not a new Save.
4. After validated committed refresh and acknowledgment, clear only the pending slot in a separate guarded transaction; keep permanent receipt and ledger. A crash before acknowledgment repeats committed recovery. Never let cancellation remove posted financial records. Prevent group change, another editor or lifecycle writes while unresolved; root state must distinguish recovering from write-ready.
5. Lifecycle Rename/Archive uncertain response: refresh authoritative state and require explicit user decision; never replay a mutation automatically. Existing expected-name guard is not ABA-proof. Revision-based metadata concurrency and lifecycle recovery, if required, need a separate policy and tests. No restore, nonzero archive or hard delete adopted.

Failure acceptance: kill/restart before stage, after stage/before posting, during every write step, after commit/before response, after response/before refresh, after refresh/before acknowledgment, and after acknowledgment. Verify exact one account, opening, receipt and correct journal disposition (or no account when safely canceled), no silent deletion. Inject disk-full/migration/lock/key/rollback and malformed journal failures. Confirm new editor is blocked until reconciliation. Native interruption tests are separate from the current in-memory controller and synthetic SQLite test suite.

## 5. Synthetic native smoke runbook

[Harness](../../tests/native/sqlite-smoke.ts) uses reserved schema-v1 filename tk-money-c1f-native-smoke-v1.db and a fixed synthetic Cash 12.34 INR command. It opens only through the supplied dedicated fixture factory; initializes schema, checks version/FK and expected schema object names/rows, creates or replays exactly one fixture, proves an inserted temporary synthetic account rolls back on an invalid ledger FK, closes and reopens a fresh manager, verifies exact original result and balance, then closes. Unknown/modified fixture fails without reset. Schema initialization itself precedes fixture verification, so never pass a production or arbitrary database to the harness. No user-entered values, data export, deletion, startup invocation or real financial data. The fixture remains on the test device so a repeat process can prove persistence. The guard is single JS-module flight, not a cross-process lock. This smoke is not encryption, backup, real editor, full interruption or process-death journal validation.

In a registry-accessible environment, from the TK-Money repository, use a separate detached worktree. Do not overwrite a user's local work or create the directory over an existing path. Check the latest PR head against GitHub and record the tested SHA.

~~~bash
git remote -v
git status --short
git fetch origin
git worktree add --detach ../tk-money-sqlite-smoke origin/feat/finance-domain-foundation
cd ../tk-money-sqlite-smoke
git log -1 --oneline
node -v
npm ci
npx expo install --check
npm run typecheck
npm run test:data
~~~

Node must satisfy ^24.3.0. After normal tests, replace only src/app/(tabs)/account.tsx in this disposable worktree with the temporary diagnostic below. It is not a committed route or a design-system change. Never publish the temporary route or use this Expo Go project for real financial data.

~~~tsx
import { useRef, useState } from 'react';
import { Button, Platform, Text, View } from 'react-native';
import { createNativeSqliteDatabase } from '../../data/sqlite/native-database';
import { runSqliteSmokeFixture } from '../../../tests/native/sqlite-smoke';

export default function AccountRoute() {
  const running = useRef(false);
  const [result, setResult] = useState('Not run');
  const enabled = __DEV__ && (Platform.OS === 'android' || Platform.OS === 'ios');
  async function run() {
    if (!enabled || running.current) return;
    running.current = true;
    setResult('Running');
    try {
      const { defaultDatabaseDirectory } = await import('expo-sqlite');
      if (typeof defaultDatabaseDirectory !== 'string' || !defaultDatabaseDirectory.trim()) {
        throw new Error('Invalid synthetic fixture location');
      }
      const directory = defaultDatabaseDirectory;
      const outcome = await runSqliteSmokeFixture(name => createNativeSqliteDatabase({ name, directory }));
      setResult('PASS: ' + outcome.initialState);
    } catch {
      setResult('FAIL: preserve synthetic fixture');
    } finally {
      running.current = false;
    }
  }
  return <View style={{ flex: 1, padding: 24, justifyContent: 'center' }}>
    <Text>Synthetic SQLite smoke only</Text>
    <Text>{result}</Text>
    {enabled && <Button title="Run SQLite smoke" onPress={() => void run()} />}
  </View>;
}
~~~

Run npm run mobile (Expo Go tunnel), open the Account tab on Android/iOS, tap the diagnostic once. A new fixture should report PASS: fresh; force-stop/reopen the same project and tap again, expect PASS: existing. On each platform also repeat while JS is already loaded and network is disabled; loading a Metro tunnel bundle may still need the network. Record exact SHA, platform, OS and Expo Go version, initial/restart results; report only synthetic status. Do not clear storage or delete the DB on failure. The temporary route uses the SDK default directory only for this fixture, not as a production storage decision. Restore just the temporary route in the detached worktree after testing; keep the committed PR branch unchanged. The temporary TSX snippet and actual device execution are not validated in this connector-only session.

## 6. Next gates

Owner review SR-01 through SR-08, specifically the production native-build/no-automatic-backup data-loss tradeoff and durable journal semantics. Run the complete data suite on the locked toolchain and capture Android/iOS synthetic smoke evidence. After approval, implement secure native provisioning and durable pending command migration/transaction/reconciliation in separate reviewed slices; integrate root and existing Cash forms/list/manage with an explicitly synthetic preview lane as needed. Actual production Save stays blocked until applicable gates. No Bank/Wallet/special group activation or protected workflow change in C1f.


## C1g opt-in durable Cash command journal candidate

[Owner scope](https://github.com/im-tnyx/TK-Money/pull/31#issuecomment-7493157905). Baseline bd42c9797901906d9db79d577681c669a9040d73. Owner Go authorizes the bounded SR-06 implementation and synthetic migration candidate; it does not authorize production encryption/key/no-backup data-loss decisions, new production identity/date policy or real-data activation. [C1f mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/47898480451/job/146907344637) verified Node 24.22.3 npm ci, Expo check, typecheck, 211 theme + 87 domain + 292 preview and both bundles; [fixtures](https://github.com/im-tnyx/TK-Money/actions/runs/47898480709/job/146907347095) 519 PASS (1109 total). Required attribution PASS 146908474866; required integrity FAIL 146908496431, [runner](https://github.com/im-tnyx/TK-Money/actions/runs/47898529388/job/146907762191) confirms only protected mobile.yml. Metadata-only mobile skip does not supersede executable evidence. test:data not executed in CI. #8/#10 open, Project #3 direct sync unavailable PENDING_SYNC; #9 merge blocker retained.

Implementation: src/data/sqlite/cash-journal-migrations.ts exports an explicit opt-in v2 migration plan adding one constrained STRICT pending_cash_create slot. Existing default INITIAL_MIGRATIONS v1, native factory and schema-v1 smoke unchanged; no migration is applied to the app or user's data. v1-to-v2 synthetic upgrade preserves original financial records; downgrade rejected by existing manager. Journal captures canonical name and exact currency-precision decimal amount derived from validated minor units, plus full supplied immutable identities, operation keys, effective date and recorded timestamp; semantic payload and version are stored separately. Formatting-equivalent money/name inputs normalize to the same full snapshot, but changed IDs, effective date, opening metadata or semantics fail expected-snapshot comparison. No new UUID/date generation, production namespace prefix or canceled-key tombstone policy. Cross-family creation/opening operation-key collisions rejected for candidate admission.

src/data/accounts/cash-journal.ts uses the same serialized database manager and BEGIN IMMEDIATE for all operations, including inspect (consistent read, no financial write). Stage first verifies empty or identical slot, complete basic history, identity/receipt absence and opening admission, commits only prepared journal. Explicit commit rereads and validates the slot and evidence, calls extracted trusted writeCashCreateInSession in the existing repository (no nested transaction), inserts account + optional ledger event/entry + permanent receipt and marks slot committed inside one transaction. Verify original account, receipt and exact opening identity/amount/time before returning. Same committed command returns original result; no auto-post during inspect. Cancellation only deletes the matching prepared slot after authoritative absence checks. Acknowledge only deletes matching committed slot after receipt/history checks; the caller must require a verified list refresh and explicit user acknowledgment. Permanent receipt remains and blocks reuse after slot removal. Contradictory receipt/account/event, malformed command/version or corrupt history reject with no repair or destructive reset. Empty inspect validates basic history and projections, not every historical receipt or all possible tampering. No claim of cryptographic journal authenticity or comprehensive corruption detection.

Existing v1 Cash create and lifecycle entrypoints now check schema version within their write transaction; both reject v2 (even when slot empty) to prevent old API bypass of the journal or lifecycle writes before reconciliation. The trusted internal session posting helper is not a public use case or arbitrary SQL security boundary. List remains available. v2 lifecycle admission, recovery-aware root/editor binding and caller acknowledgment/refresh enforcement remain to implement; existing v1 root and controllers are not switched to v2. Single-slot/no automatic resume and conservative full-snapshot checks are engineering decisions for this candidate, not a complete production recovery UX. A canceled command key is not durably tombstoned; caller must never recycle it. Stale callbacks, root lifetime, key generation and safe reopen after a poisoned manager still require production integration. No other account group, native build/security/backup, dependency/lockfile, app config, protected workflow or UI change.

Validation: isolated strict TypeScript 5.8.3 ES2022 / Node 22.16.0 SQLite 3.49.1. 84/84 data tests PASS (14 new journal + 70 existing, including v1 native-smoke fixture and all B1a tests). Reused native lazy-factory/test JS is prior exact transpile output; semantic compile covers pure TS and all other tests, not React/Expo. Local baseline 47 source/test Git blob hashes match exact remote baseline (subset excludes unrelated reversal/transfer modules), five changed/new code/test hashes match tested files. New fixtures cover v1 upgrade and blocked downgrade/legacy writes, zero/positive opening, canonical full command, concurrent stage/commit, rollback at each of five financial write steps including marker, stage/cancel rollback, close/reopen, simulated lost stage/financial commit/acknowledgment response, malformed or contradictory evidence, cross-family operation keys and no silent upgrade. No actual process kill, Android/iOS or declared Node24/TS6/tsx test:data run; local Git DNS unavailable, no full checkout. Fresh exact-head CI and independent review pending; no merge/bypass or main write.

Next: run locked-toolchain data tests and Android/iOS C1f synthetic native smoke. Integrate the journal with a clearly isolated synthetic preview root and existing Cash Add/List/Manage screens, including startup recovery state, explicit Resume/Cancel/Acknowledge, v2 lifecycle guard and stable test-only identity/date providers. Do not add disconnected controller layers. Production secure storage, backup/key loss tradeoff approval, production identity/date policy, actual native interruption tests and release acceptance remain separate gates. Keep real-data activation blocked; no Bank/Wallet/special group until Cash vertical slice is functional.
