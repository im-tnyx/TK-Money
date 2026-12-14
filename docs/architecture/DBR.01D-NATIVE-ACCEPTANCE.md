# DBR.01D native candidate acceptance

Status: isolated synthetic/development candidate. DBR.07B authorizes native SDK source integration/configuration and acceptance preparation, not production enrollment/provider, scheduler, destructive operation, APK/native binary execution or publication. Physical Android/iOS acceptance and physical KDF approval are **NOT_RUN**. Host SQLite/Node/Noble tests, SDK API compilation and Metro bundles cannot satisfy those gates. DBR.01 remains incomplete; next milestone is owner-authorized native binary/Console setup and Google provider/recovery acceptance.

## Corrective history and provider checkpoint

The original candidate's shared-invalidating protected intent/commit alone could not distinguish total custody loss. [Corrective hardening and Google Drive candidate](GOOGLE-DRIVE-BACKUP.md) supersedes that genesis assumption: a separate nonsecret durable marker, verified local/journal/remote inventory and explicit first-install provenance now precede key entropy. Default unknown/remote-unavailable state requires recovery. Reinstall/new-device empty local storage never proves remote absence. Actual provider/native acceptance remains NOT_RUN; existing UI and all activation gates remain closed.

## Executable entry and prerequisites

`src/platform/backup/native-backup-candidate.ts` exports `openNativeBackupCandidate()`. It is never imported by app startup, the approved Data & Backup UI or TaskManager. Call it only in a separately authorized isolated development binary with synthetic financial data, the existing issued development runtime admission, the canonical V11 owner, an active foreground window and `syntheticData: true`. It refuses Expo Go custody admission, production, web, forged admissions and unsupported runtime/owner states. Public development facts and WeakSet capabilities are application admission controls, not a sandbox against arbitrary code execution inside the app.

No new binary was built here. DBR.07B applies the explicitly authorized minimal plugin `["expo-secure-store", { "configureAndroidBackup": true, "faceIDPermission": false }]`; actual introspection references the installed SDK's Android full-backup/extraction XML and adds no Face ID description. These resources exclude the actual `SecureStore` SharedPreferences namespace in <=30 full backup and >=31 cloud/device transfer. **Binary packaging/exclusion verification remains NOT_RUN**: Android execution still requires `androidBackupExclusionVerified: true` supplied only after inspecting an actually authorized binary. Do not set that attestation from config/plugin success. Local Google SDK dependencies are debug-only; development configuration adds only owner-supplied public clients and the iOS callback scheme when explicitly opted in. Inspect the merged debug manifest's inherited Credential Manager/biometric components/permissions and SDK-owned session storage before acceptance; no new background/key-access policy, identity or entitlement is granted. Consider operational metadata/device-artifact exclusions with the recovery policy. Use dedicated disposable devices with no real Tanik data; never uninstall/replace a real installation to run these tests.

The executable Google provider/recovery controller and precise Console/native commands are in [DBR.07B acceptance](GOOGLE-DRIVE-BACKUP.md#dbr07b-console-build-and-physical-acceptance). It reuses this custody, existing single coordinator/provider and fixed memory-only full V11 reconstruction; no destructive Restore or new recovery screen. `WHEN_PASSCODE_SET_THIS_DEVICE_ONLY`, foreground-only native access, all five P2 fixes and all separate owner/native/security gates remain unchanged.

After obtaining that authorized binary, call the following from a temporary development harness using its actual existing synthetic owner/admission. This pseudocode identifies real exported APIs; do not paste a production owner or invent an admission:

```ts
import { openNativeBackupCandidate } from '../../src/platform/backup/native-backup-candidate';
import { validateNativeBackupCandidate } from '../../src/platform/backup/native-backup-candidate-validation';

const candidate = await openNativeBackupCandidate({
  syntheticData: true,
  genesis: { installation: 'confirmed-new-synthetic', remoteInventory: verifiedRemoteInventory },
  androidBackupExclusionVerified: verifiedAndroidBinaryBackupRules,
  admission: existingIssuedDevelopmentAdmission,
  owner: existingSyntheticV11Owner,
});
try {
  const result = await validateNativeBackupCandidate(candidate);
  // Record ONLY non-secret result fields in the acceptance receipt.
} finally {
  await candidate.close();
}
```

The injected verifiedRemoteInventory returns `{ inventory, isCurrent }`, where inventory is verified-empty/retained/unavailable and isCurrent is a synchronous account/session validity check. Network/token acquisition occurs before the custody lock; the resulting proof is single-use and time-bounded. It must establish complete account-scoped remote inventory (or an explicitly synthetic test authority for a labeled fixture), never infer empty from missing local data. The executable harness creates a fresh Off enrollment, confirms its synthetic recovery code once, creates an authenticated v2 artifact through the canonical snapshot/preference barrier, opens it using only the code, authenticates the artifact with custody, initializes an explicitly empty journal and times the candidate KDF. It never returns/logs the recovery code/password/roots. Automatic self-confirmation is a synthetic integration check, **not** approved enrollment UX or evidence of independently retained recovery material. `peakMemory` remains NOT_MEASURED; `physicalCrossDevice` remains NOT_RUN. Run on a fresh disposable synthetic installation; an existing intent/commit refuses new first enrollment. Do not delete retained custody to repeat it.

For host regressions:

```sh
npm ci --ignore-scripts
npm run typecheck
npx --no-install tsx --test tests/data/protected-backup-custody.test.ts tests/data/durable-cloud-journal.test.ts tests/data/v2-native-artifacts.test.ts
npm run test:data
npm run test:domain
npm run test:theme
npm run preview:test
CI=1 npx --no-install expo install --check
CI=1 npx --no-install expo export --platform android --platform ios
```

The Preview Data bridge explicitly owns the new test files and all expected cases. Do not bypass its exact inventory or zero-failure/skip requirement. Signing fixtures requiring OpenJDK 17 may report a separate host-toolchain skip; this is not native acceptance.

## Native policy and observed limitations

| Topic | Candidate policy / required observation |
| --- | --- |
| iOS accessibility | `WHEN_PASSCODE_SET_THIS_DEVICE_ONLY`; passcode required; no migration to another device through Keychain backup. Verify refusal without passcode, lock/reboot refusal, unlock availability and passcode removal invalidation on a physical device. Never substitute AFTER_FIRST_UNLOCK/ALWAYS to enable scheduling. |
| Android | SecureStore encrypted SharedPreferences with Android Keystore. `keychainAccessible` is iOS-only. `requireAuthentication: false` avoids repeated biometric prompts; SDK does not expose an equivalent guaranteed unlocked-device policy. Application foreground admission is an additional conservative execution restriction, not hardware lock enforcement. Hardware backing/non-exportability of application key bytes is not guaranteed. |
| Background | All candidate native storage/operation windows require `AppState.currentState === 'active'`. Going inactive invalidates outstanding callbacks; automatic execution is deferred. No background-task dependency/registration, exact-time scheduling or automatic key-access expansion. |
| Biometric changes | No biometric binding is selected. With requireAuthentication=true Expo documents biometric invalidation and Expo Go Face ID restrictions; that is not the selected policy. Test the selected policy across biometric changes and record actual behavior without assuming invalidation. |
| Native failures | Missing required records, corrupt/identity-mismatched records and invalidation fail closed. SDK may collapse invalidation into null, especially Android, so missing does not prove why a key disappeared. Generic native errors are sanitized as unavailable; no unreliable localized-message classification. The adapter accepts explicit locked/invalidated codes when provided; runtime foreground refusal provides locked state. |
| Restart/reinstall | Restart must reload verified commit+manifest+all required records. Android uninstall removes Keystore access; iOS Keychain may survive same-identity reinstall but must not be relied on. A remaining intent blocks silent regeneration. Neither platform's uninstall is a key-retirement operation. |
| Secrets | Native async APIs return application-readable strings/bytes. Mutable buffers are wiped; immutable JS strings/native/GC copies cannot be reliably zeroized. No secret diagnostics, screenshots, analytics or journal fields. Recovery must use independently retained external credentials. |

Official evidence: [SDK 58 SecureStore](https://docs.expo.dev/versions/v58.0.0/sdk/securestore/), [SDK 58 BackgroundTask](https://docs.expo.dev/versions/v58.0.0/sdk/background-task/), [official versioned SecureStore source/docs](https://github.com/expo/expo/blob/sdk-58/docs/pages/versions/v58.0.0/sdk/securestore.mdx), [official BackgroundTask source/docs](https://github.com/expo/expo/blob/sdk-58/docs/pages/versions/v58.0.0/sdk/background-task.mdx). Direct docs URLs returned proxy CONNECT 403 in this environment; official GitHub sources were read successfully. Installed Expo 58.1.3 bundled-native metadata selects `expo-secure-store ~58.0.4`; npm package metadata/integrity and installed 58.0.4 native/TypeScript/plugin sources were inspected. Online Expo dependency compatibility passed. Expo Go retains compatible bundles; its custody path is deliberately unavailable pending separate experience/native-policy acceptance.

## Physical test matrix and acceptance steps

All rows below are **NOT_RUN** on physical devices. Use two Android devices and two iOS devices including a lower-memory supported physical device. Seed six Account Groups, at least one archived record, immutable ledger evidence and all seven raw preferences including absent/null and unusual whitespace. Save a pre-test canonical snapshot digest, exact typed rows/evidence and raw preferences in the isolated test harness; never use real finances.

| Scenario | Reproducible action and expected acceptance |
| --- | --- |
| First Off enrollment | Begin Off; no password. Ready must remain false until correct one-time code confirmation, protected writes, key readback, manifest and commit readback. Code getter empties after confirmation. Artifact remains encrypted and external-code recoverable. |
| First On enrollment | Begin On with a synthetic 12–256-character password. Verify only derived KEK+salt are protected. Create multiple manual-candidate artifacts without re-entering a password. Code confirmation and verified persistence remain mandatory. |
| Interruption | Instrument the ProtectedStore native-shaped boundary; terminate after every read/write await during preparation, confirmation and mode change. Reopen without deleting any file/Keychain entry. Only verified confirmed generations may become Ready; pre-confirmation interruption requires recovery/disposition. No silent new RRK. Host cases enumerate before-effect and lost-response failures. |
| Corrupt/missing/invalidated | In an authorized synthetic adapter harness, alter exact record encoding/identity or return null/explicit invalidation. No artifact/receipt is accepted; prior records remain. Do not modify real Keychain/Keystore or claim null proves biometric invalidation. |
| Process restart | Close/reopen candidate with same synthetic owner, call inspect, compare generation/key identities through non-secret metadata. No new enrollment is issued for retained custody. Call `candidate.loadArtifact(artifactId)` and authenticate the retained artifact; compare its tuple/digest with the durable journal. Tampered files or filename/envelope identity mismatch must refuse. |
| Reboot/lock/first unlock | Enroll, reboot without first unlock, attempt permitted harness work, lock during delayed native operations, then foreground/unlock/reopen. No background receipt; access refusal/defer without policy weakening; no stale callback may publish success. Record platform, OS, device passcode state and actual native result. |
| Passcode/biometrics | Change passcode and biometric enrollment separately. Test passcode removal on iOS; missing/invalidated custody requires external recovery. Preserve original artifacts. Verify actual Android behavior and foreground guard; do not assert unavailable hardware guarantees. |
| Android reinstall | Retain encrypted synthetic artifact and external code outside the app. Uninstall/reinstall disposable dev app; no original DVK. Open artifact with external code/password on another Android device, compare full payload. Verify actual binary Auto Backup exclusions. |
| iOS reinstall | Same test on two iOS devices. Treat retained Keychain as possible but insufficient. Independently open on the second device using only external credentials. No silent recovery-root overwrite if old custody remains. |
| Cross-platform | Export only encrypted synthetic bytes and separately transfer external code/password through the private test harness. Android→iOS and iOS→Android opening must match every canonical field, six groups, archived rows, ledger/evidence and exact preferences. Never log the code or put it alongside the artifact. |
| Wrong credentials/tamper | Wrong code/password/device key, changed header/mode/recipients/ciphertext, excessive container/KDF fields. Refuse before accepting/restoring data; bounds precede expensive KDF. Host tests include independent Node/Noble verification. |
| Password change / Off | Create On artifact, changeMode On with another password, create another, changeMode Off. Old artifact must open with its old password and original code. Protected historical KEKs/manifests remain; no deletion or silent RRK/DVK/integrity rotation. |
| v1 compatibility | Run retained v1 password creation/readback/Restore preparation and encrypted portable-copy tests. Native UI Restore remains its existing gate; v2 does not silently route to v1. No destructive restore needed. |
| Journal concurrency | Two separate native runtimes/connections use the isolated journal file. Fence generations, race claim/CAS, set schedule Off at beginUpload, switch accounts, terminate at uploading/observed/complete. Exactly one current claim; stale writers refuse; uncertain external effects remain pending; no blind re-upload or forged receipt. Use fake provider only. |
| KDF benchmark | Warm up then measure at least 10 600000-iteration derivations per representative physical device in the intended Hermes build. Record p50/p95/max monotonic wall time, OS/device/runtime/build, process baseline and peak resident/native/JS memory using Android Studio Profiler / Instruments Allocations, thermal state and foreground responsiveness. Do not lower KDF work factor without separate review. Harness reports elapsed time only, not peak memory or final approval. |

Actual external retention cannot be proved indefinitely by code re-entry. Owner approval is still required for the TKR1 user-facing format, one-time recovery confirmation behavior, final KDF/performance budget, native policy/configuration and production activation. Do not add a recovery screen or alter the approved UI to complete this matrix.

## Journal and provider handoff

Operational metadata uses `tk-money-backup-journal-candidate-v1.db`; custody serialization uses `tk-money-backup-custody-candidate-v1.db`. These do not open the canonical financial database, store roots/passwords/OAuth tokens or create a financial persistence owner. Cross-connection write reservation precedes SELECT, exact CAS and readback occur in one transaction with FULL synchronization. A separately protected integrity key authenticates bounded strict records. Generation fencing revokes old writers; only older claimed/prepared work can be released. Uploading/uncertain external effects require exact-operation read-only reconciliation. Up to 1024 operation tombstones and 64 account receipts are retained; capacity refuses new work, without silent pruning. Missing journal inventory requires explicit verified-empty genesis and is never ordinary empty state. These are development capacity limits, not production retention decisions.

Journal HMAC detects edits with the protected integrity key, **not** every rollback: a complete older valid journal/custody snapshot may authenticate. The operational journal does not prove remote authenticity or external owner liveness; fencing makes pre-upload callbacks powerless, while in-flight effects stay uncertain. Completion accepts only a structurally consistent observed receipt; the shared coordinator supplies actual remote byte/authentication proof. No real provider is connected.

DBR.07 needs approved Google OAuth configuration/scopes, protected refresh-token/account binding, exact operation-ID conditional create/read-only lookup, remote readback/authentication, provider/account isolation, retained-artifact recovery, review and physical acceptance. iOS iCloud needs its own reviewed identity/entitlement/container adapter. Manual and scheduled execution must share the existing coordinator. Automatic additionally needs approved OS registration/durable due state and a safe custody execution window. Only verified cloud receipts update Last backup/size. Native UI and production cloud scheduling remain fail-closed.
