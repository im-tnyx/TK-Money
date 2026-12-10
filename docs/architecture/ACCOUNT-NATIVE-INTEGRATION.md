# C8 Native Account Integration architecture and acceptance contract

Date: 2026-12-10 IST. C8a design baseline: [`49a9a336501e12ce9d7d52254a9f0dd17edefe9d`](https://github.com/im-tnyx/TK-Money/commit/49a9a336501e12ce9d7d52254a9f0dd17edefe9d), [Draft PR #31](https://github.com/im-tnyx/TK-Money/pull/31), `feat/finance-domain-foundation`. Owner says Go after the C7h handoff. This records a proposed implementation and acceptance contract; it does not authorize migration execution, native activation, production storage, ADR approval, branch creation/split, or merge. See [C7h readiness audit](ACCOUNT-GROUP-READINESS.md).

## 1. Observed baseline and boundaries

[Exact baseline Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48464880100/job/148874239143): locked install, Expo dependency compatibility, TypeScript, theme 265/265, finance domain 279/279, data 686/686, preview 358/358 (1588/1588), Android and iOS bundles PASS. Attribution fixture and commit check PASS; integrity and runner FAIL; six moderate dependency warnings. These results do not establish physical-device acceptance or independent approval.

The [provider](../../src/platform/accounts/accounts-provider.tsx) creates a blocked production root with null location and exposes an explicitly opted-in development-only Android/iOS owner. [Current synthetic owner](../../src/platform/accounts/synthetic-accounts-owner.ts) targets V3; V5 is an isolated candidate. [Native opener](../../src/data/sqlite/native-database.ts) uses the reserved unencrypted file `tk-money-c1i-synthetic-cash-v2.db` in the SDK default database directory. [Expo driver](../../src/data/sqlite/expo-driver.ts) requests a new native connection with change listeners disabled. [SQLite manager](../../src/data/sqlite/database.ts) serializes access per connection, not across arbitrary managers or processes.

All six account creation, read and recovery groups exist in the isolated [V10 journal owner](../../src/data/accounts/shared-v6-account-journal.ts) and [V10 runtime](../../src/features/accounts/application/shared-v10-account-runtime.ts). Exact V10 initialization rejects other schemas. The V10 migration-only fixture is not a populated Investment reopen owner. Do not merely change the provider target or use an unguarded all-version migration.

Preserve V1-V10 migration SQL, financial contracts, integer minor units, currency-separated totals, all historical receipt and operation identities, one shared runtime/editor, and existing components. No new transaction policy, Card billing, Loan repayments, Investment valuation, extra lifecycle operations, data export/copy, cloud, dependency or workflow changes. Production C2 in [storage recovery policy](ACCOUNT-STORAGE-RECOVERY.md) remains separate.

## 2. Proposed exclusive ownership

One composition owner for the reserved synthetic file per JS lifetime, with one active generation and at most one outstanding native connection from open invocation through verified close. Admission is claimed synchronously before await. The owner owns the open capability and exposes only immutable detached snapshots and typed intents; no raw driver, session, general migration API or old-version new-Save port in route code.

```text
AccountsProvider (one explicitly selected development root)
  -> Exclusive version-aware synthetic owner
      -> guarded discovery (no financial writes)
      -> exact-version recovery OR one guarded migration step
      -> revoke/retire manager and await verified close
      -> exact V10 repository and one shared V10 runtime
      -> immutable owner snapshot + typed recovery/read/editor/management
  -> Existing Account / Add Account / Detail / Manage Accounts routes
```

A route or provider remount, focus, refresh, duplicate initialize or duplicate tap must not allocate a second manager. The underlying manager can lazily reopen after close; closing alone is not revocation. Retire the wrapper/generation, drain in-flight operations, and reject stale queued work before handoff. Count active connections across all probes, migration and runtime owners. Ambiguous open ownership, failed rollback or close terminal-blocks the entire composition owner, not just the failed manager. No next open until verified close. Full process termination/restart, not Fast Refresh, is the proposed native cutover boundary. No cross-process exclusivity claim: device harness must exclude competing processes/owners and test contention rejection.

## 3. Version selection and guarded checkpoints

Discover actual `PRAGMA user_version` and empty-schema condition within exclusive admission, using a read-only discovery operation, never a default migration-capable manager. The version is an untrusted selector, not schema admission. Close probe successfully; recheck actual version, exact schema definitions, foreign keys, quick-check, full committed evidence and applicable recovery lanes inside the actual guarded transaction. Do not spoof PRAGMA, open an independent writer, or accept version drift between probe and migration. Reuse existing manager's BEGIN IMMEDIATE, migration DDL, user_version update and postflight within one transaction.

| Actual schema | Exact admission and recovery before advancing | Next guarded step |
| --- | --- | --- |
| Empty V0 | No non-system schema objects; no financial rows | V0 to V3 via guarded shared foundation (V1-V3) |
| V1 | No approved retained V1 handoff in current synthetic owner | Block; preserve file; separate owner decision |
| V2 | Exact legacy schema and verified Cash journal; recover in V2 | V2 to V3 guarded shared foundation |
| V3 | Exact Cash/Bank history and shared create slot | V3 to V4 guarded shared V4 manager |
| V4 | Exact history including Bank lifecycle receipts; create slot only | V4 to V5 guarded shared V5 manager |
| V5 | Exact shared history; both durable recovery slots | V5 to V6 guarded Credit Card fixture |
| V6 | Exact mixed history and both slots; legacy Card v3 receipt | V6 to V7 guarded outstanding Card fixture |
| V7 | Exact mixed history and both Card formats/slots | V7 to V8 guarded Wallet fixture |
| V8 | Exact mixed history and both slots | V8 to V9 guarded Loan fixture |
| V9 | Exact mixed history and both slots | V9 to V10 guarded Investment fixture |
| V10 | Exact populated/empty V10 owner and both slots | No migration; V10 runtime or recovery |
| Invalid/unknown/newer/nonempty V0 | Unsupported or unverified file | Block without repair/reset/downgrade |

Refer to [existing guarded migration factories](../../src/data/sqlite/account-upgrade.ts), [legacy/shared journals](../../src/data/accounts/shared-account-journal.ts), [Bank lifecycle journal](../../src/data/accounts/bank-lifecycle-journal.ts) and [V6-V10 exact owners](../../src/data/accounts/shared-v6-account-journal.ts). V4 supports lifecycle receipts but no durable Bank lifecycle lane until V5. Existing V2 and V6-V10 exact recovery owners are available; V3/V4/V5 recovery-only exact-version adapters must be explicitly verified or adapted in C8b. Existing guarded managers that admit earlier versions must not silently migrate when used for recovery. A raw pending row or migration-pending error does not prove valid recoverable intent. V6-V9 fixture migrations are not general populated-version reopen owners. Reuse each exact owner.

Proposed choice: adjacent durable checkpoints even if an existing helper permits a larger jump. For retained files never run all migrations in one unguarded batch. Verify old/new exact schemas, idle applicable slots, original account/event/entry/receipt/mode/evidence values and identities preserved, and new objects empty as required. Postflight precedes commit. On later failure, prior successful checkpoints remain committed; no promise of all-chain rollback. Reopen and inspect actual durable version after interruption or ambiguous commit response. Confirmed rollback and close may allow an explicit inspection/retry; corrupt evidence or unsupported schema remains blocked. Terminal rollback/close/open uncertainty stops the owner lifetime. No implicit retry, migration of occupied slots, downgrade or deletion.

## 4. Owner and recovery state contract

Proposed states: unselected, idle, probing, validating, migrating(from,to), prior-recovery(version,lane,phase), awaiting-upgrade-continuation, V10-ready, V10-recovering, retryable-error, terminal-error, closed. Intermediate states expose no normal financial list/editor/management actions. Status diagnostics may include version and sanitized classification, never SQL, financial records, raw command/receipt or native handles in telemetry. Publish V10-ready only after exact initialization and verified list admission.

| Verified observation | Allowed explicit action | Required result |
| --- | --- | --- |
| Empty applicable slots | Initialize or Continue Upgrade | Advance guarded checkpoint; no command generated |
| Prepared create | Inspect / Resume / Cancel | Commit exact retained command once, or remove verified uncommitted intent |
| Committed create | Inspect / Acknowledge | Verify original result, clear marker only; never re-post |
| Prepared Bank lifecycle (V5+) | Inspect / Resume / Cancel | Preserve original revision, identities and receipt |
| Committed Bank lifecycle | Inspect / Acknowledge | Verify post-change account, modes, balance and revision before clearing marker |
| Unknown outcome | Inspect only if owner safely usable | Reconcile actual retained state; no inferred cancel/ack or new identity |
| Both lanes occupied/conflicting, corruption or terminal failure | No financial action | Fail closed; preserve file and report bounded diagnostic |

Bind action to exact displayed generation, snapshot, schema version, lane, phase, retained command and committed result identity; re-inspect under the exact owner. Old-version recovery has no ordinary new-write/editor port. Once its slot clears, require distinct explicit Continue Upgrade. Resume transitions to committed; acknowledgment is a separate action. V10 uses existing runtime recover/recoverBank. Known commit with failed refresh retries verification/list only, then acknowledge. Lost acknowledgment response requires inspection, not Save. Never allocate a new key for retained intent. No new terms, effective dates or identity synthesized on recovery.

Existing synthetic clock/sequence IDs reset per runtime and are not production identity. Test independent fresh intent under repeated/backward clocks; an earlier exact replay must not be presented as a new independent account. Collision/identity disposition is a separate acceptance decision if needed; do not silently change the identity contract or generate substitute IDs. Durable collision guards and exact recovery remain intact.

## 5. Existing screen composition (C8c proposal)

| Surface | Source boundary | Required integration |
| --- | --- | --- |
| Account | [hook](../../src/features/accounts/use-account-tab.ts), [route](../../src/app/%28tabs%29/account.tsx) | Same ready V10 generation/revision, verified overview, per-currency groups, Add/pull-refresh gating, recovery/status instead of stale rows |
| Add Account | [hook](../../src/features/accounts/use-add-account.ts), [editor](../../src/features/accounts/use-v9-account-editor.ts), [route](../../src/app/add-account.tsx) | Inject one initialized V10 runtime for mount, no legacy editor lease/fallback, one editor, Loan/Investment affirmation, raw revision/currency/date/focus checks and two-phase exit |
| Detail | [hook](../../src/features/accounts/use-account-detail.ts), [route](../../src/app/account-detail.tsx), [verified read surface](../../src/features/accounts/application/shared-v7-account-runtime.ts) | Pass displayed revision/account through same owner; stale async results rejected; exact original terms and supported Bank mode changes only |
| Manage Accounts | [hook](../../src/features/accounts/use-manage-accounts.ts), [route](../../src/app/%28tabs%29/more/manage-accounts.tsx), [Cash view](../../src/features/accounts/application/shared-cash-management-view.ts) | Compatible projections of same runtime; Cash rename/exact-zero archive and revision-bound Bank lifecycle; no new lifecycle for other groups |
| Recovery | [presentation](../../src/features/accounts/account-recovery-presentation.ts) | Version/group/lane-aware rendering of verified retained commands, exact amount/sign/effective date, all six kinds, stale/busy/detach/phase gates, unknown/conflict handling |

The present recovery presenter assumes Cash/Bank command fields; widening its type alone is insufficient. Map each kind to its verified original contract, not guessed common amount fields. A Loan or Investment opening is not a new payment/contribution. V10 isolated read host is not a drop-in route; it disables Add/mode writes and lacks full recovery UI. The V3/V5 management hooks require deliberate adaptation. Generalize only the necessary typed ports and navigation admission, preserving guards. If owner is unavailable/changed, block rather than mount a fallback writer or sample history as saved data.

Reuse existing components, tokens, typography, BottomSheet, BackdropTargetProvider, safe areas, keyboard behavior, haptic preference, compact sticky summary and existing geometry (including 16dp inset and square top edge where implemented). Preserve single-sheet flow and auto-return only after verified Save. No redesign. Maintain existing native V3 selection through C8b/C8c isolated tests.

## 6. Automated acceptance contract

C8b: isolated orchestration module, narrow exact-version recovery adapters, deterministic file-backed tests and task evidence. No changes to migration SQL/receipt contracts/live provider/native opener/registered routes. C8c: isolated V10 composition and screen adapter candidate after verified C8b; actual native selection remains V3. Confirm exact allowed paths on each new head.

| ID | Required synthetic evidence |
| --- | --- |
| M01 | Empty V0 through checkpoints; retained V1, nonempty V0, invalid/newer schema rejected |
| M02 | Populated V2-V9 start cases preserve original rows, identities, both Card formats, revisions, modes and currency totals to V10 |
| M03 | Prepared and committed create at each applicable old version and supported kind; exact recovery; no write on inspection; phase-only cancel/ack |
| M04 | Prepared/committed Bank lifecycle at V5-V9; upgrade blocked until explicitly recovered; revisions/mode identity preserved |
| M05 | Corrupt schema/history/receipt, wrong slot tuple, simultaneous lanes and version drift after probe reject without financial mutation |
| M06 | Fault before/during DDL, after user_version update, postflight, commit-response loss, rollback/close/open failure, contention and restart. Verify actual checkpoint; no implicit retry/downgrade |
| M07 | Instrument open/close and high-water mark <= 1; concurrent initialize, stale callback, remount, in-flight read and failed close cannot reopen retired manager |
| M08 | Populated V10, all six groups and either pending phase reopen through exact V10 owner, not migration-only fixture |
| M09 | V10 group create/zero/signed cases, Cash/Bank lifecycle, refresh/ack/lost response, exact replay, identity conflicts and fresh-intent repeated-clock acceptance gate |
| U01 | One injected runtime across all four screens, existing layout/haptic guards, no default V10 native activation, blocked production root |
| U02 | Recovery group/lane/version dispatch, exact snapshot, unknown/conflict, stale/double tap, navigation/focus/overlay, detach and refresh-only retry |
| U03 | Verified list/detail/management, separated currency totals and opening excluded from monthly flows, stale async selection, no new lifecycle |

Record test IDs, expected/actual schema and rows, checkpoint outcomes, connection high-water mark, deterministic faults, CI counts and exact SHA. Full locked TypeScript, theme/domain/data/preview and both bundles required. Node SQLite fixtures do not prove native process death, storage exhaustion or OS behavior. No weakened/skipped tests to assert completion. Fresh full CI and independent review are distinct.

## 7. C8d physical acceptance and separate activation approval

Proposed same reserved synthetic file in the same installed app sandbox, explicit development opt-in and full process restart. Do not execute this plan without separate approval. First complete [Bank C3e/C3f6 exact V3 baseline](../../.ai/tasks/2026-12-09-bank-lifecycle.md) independently on Android and iOS: existing Cash/Bank, signed/zero Bank, modes, Cash rename/archive, phase recovery, pull refresh/haptics and full restart. Retain existing database. Review C8b/C8c exact head, identity collision disposition, integrity/dependency findings and fault harness before any activation.

| ID | Device pass condition |
| --- | --- |
| D01 | Record exact SHA, OS/device, app/Expo Go version, approved synthetic fixture IDs and V3 expected values |
| D02 | Same-file migration checkpoints, pending blocks advancement; explicit recovery/Continue; existing records preserved |
| D03 | All six groups positive/zero or signed/zero as applicable, original terms and separate currency totals; Loan schedule/Investment confirmation, Card usage and Bank modes |
| D04 | Approved synthetic interruption at stage, commit, refresh/ack and ack-response boundary; restart, exact phase actions, no duplicate/lost posting in either lane |
| D05 | Approved isolated native fault harness for unsupported/corrupt data, lock, disk-full, rollback and close; no intentional corruption of normal retained file |
| D06 | Light/dark/Liquid, keyboard/safe area/sheets, compact sticky summary, scroll, close/back, haptic preference, repeat taps, pull refresh, persistence after full restart |
| D07 | Exclusive owner, synthetic-only boundary, blocked production, separately verify Expo Go and development APK |

No real financial records, credentials, database uploads or destructive reset/uninstall/cache/data clearing. Redacted synthetic evidence only. An APK may use another application sandbox from Expo Go; do not claim file continuity across them. Release build may not satisfy __DEV__; never relax development-only gate to pass APK. Existing PR #33/APK/Metro work is separate. No SQLCipher or production storage claim for Expo Go. After first committed upgrade, reverting JS/code is not a database downgrade plan; old V3 must reject newer schema. Stop on unexpected state, retain evidence and perform only approved inspection.

## 8. Delivery and open gates

C8a documentation only. C8b separately authorized isolated implementation; C8c after verified C8b CI and reviewed recovery/identity boundary; C8d action-specific approval after exact V3 baseline and activation prerequisites; C8e independent review, dependency and integrity disposition, and separately approved delivery/merge sequencing. No new branch, split, rewrite or merge in this task. Production C2 storage, encryption/key management, identity, backup/restore and privacy policy remain independent.

Open: C8b/C8c not implemented; physical V3/V10 acceptance absent; native fault harness absent; independent fresh-intent identity collision acceptance unresolved; six moderate advisories unreviewed; Attribution Guard integrity/runner failed for protected workflows (see readiness audit); independent approval absent, active rules inaccessible at C7h, Issue #9 open, Project #3 PENDING_SYNC. Local checkout unavailable. See [C8 task brief](../../.ai/tasks/2026-12-10-account-native-integration.md).

## C8b1 implementation record (2026-12-10 IST)

Owner Go after C8a. The [isolated upgrade orchestrator](../../src/platform/accounts/isolated-account-upgrade-orchestrator.ts) and additive [exact recovery/checkpoint factories](../../src/data/sqlite/account-upgrade.ts) implement the migration/recovery core with actual-version selection and repeated exact source admission inside the transaction, one connection permit per step, explicit prior-version recovery and separate Continue, terminal uncertainty stop, and exact V10 verified row reopen. V0/2 -> V3 -> V4 -> V5 -> V6 -> V7 -> V8 -> V9 -> V10; existing migration definitions and old entrypoints unchanged. A shared injected opener function is reserved synchronously across orchestrator instances until successful close; terminal reservation prevents reuse. This does not prove exclusivity of different callback aliases or processes. The caller must supply one exclusive synthetic capability; a stable singleton native root is a later composition obligation. No raw handle, new-write or runtime port exposed; ready is a read-only detached snapshot, not live provider activation.

[File-backed test suite](../../tests/data/isolated-account-upgrade-orchestrator.test.ts) adds 59 cases for M01-M08, with full locked CI pending. Focused exact-source control-flow simulation (19 cases, 473 assertions PASS) used simulated drivers/owners, not actual SQLite execution. M09 independent fresh-intent identity, remaining fault coverage, full CI and device/independent acceptance remain open. See [C8 brief](../../.ai/tasks/2026-12-10-account-native-integration.md) for evidence and exact prepared candidate. Live V3 and blocked production unchanged. C8b1 is core implementation, not full native or migration acceptance.

## C8b2 validation and M09 collision safety (2026-12-10 IST)

Exact C8b1 baseline `a28927619bf498cdd224dd1fa1267e371ce71110` [Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48467080634/job/148881720202) PASS: 1647/1647, including all 59 new file-backed M01-M08 cases. C8b2 adds targeted fault tests at every supported source checkpoint postflight (including empty V0 and legacy V2), real desktop SQLite writer lock, and interrupted prior V9 recovery in both lanes/phases. Existing orchestration and migration SQL unchanged.

Fresh V10 editor intent and Bank lifecycle actions have no retained-operation provenance merely because their synthetic clock/sequence collides with an acknowledged operation. [Shared runtime](../../src/features/accounts/application/shared-account-runtime.ts) now supports `requireFreshStage`, enabled only by the [V10 adapter](../../src/features/accounts/application/shared-v10-account-runtime.ts). Normal create must receive prepared; normal Bank lifecycle may also receive blocked. Unexpected acknowledged replay or committed/empty stage is not a successful new submission; use existing unknown recovery and explicit Inspect, with no replacement key, automatic retry or inferred acknowledgment. The exact repository replay, retained command recovery, old runtime behavior, receipt format and identity allocation remain intact. The fail-closed M09 direction does not establish a collision-free identity generator or guarantee new-write availability with a stuck clock. No production policy change.

[Runtime regression suite](../../tests/data/shared-v10-account-runtime.test.ts) adds 14 collision cases and revises the earlier acknowledged Investment replay case to use actual retained repository replay, not a fresh editor. [Orchestrator suite](../../tests/data/isolated-account-upgrade-orchestrator.test.ts) adds 14 fault/contention cases. Focused exact-source control-flow simulation: 22 cases, 160 assertions PASS; all 28 new locked file-backed cases and full CI remain pending at publication (expected 1675). See [task evidence](../../.ai/tasks/2026-12-10-account-native-integration.md). C8b acceptance is not yet closed; C8c isolated composition and separate native activation/device/production gates remain. No live V3 change.

## C8c1 isolated composition handoff (2026-12-10 IST)

C8b2 exact head `ff0adae9cc6fc810d7019d719d2562ac74cf2019` [Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48470552201/job/148893380111) PASS 1675/1675; all 28 additional file-backed cases verified. C8c1 introduces [explicit isolated V10 composition](../../src/platform/accounts/isolated-account-upgrade-orchestrator.ts) alongside the existing migration-only entrypoint; both share the capability reservation. The migration-only API remains read-only. The composition preserves all adjacent checkpoints and exact prior-version recovery, then initializes the existing V10 runtime on the exact same V10 repository/connection. V10 recovery stays in the runtime, with no automatic resume or acknowledgment. The stable public port has no raw journal/Bank-command entrypoint, initialize or close; root subscribes to exact runtime snapshots and owns lifecycle. Close refuses busy/editor/read-in-flight; stale ports are retired, and terminal rollback/close uncertainty blocks further admission. This is an injected synthetic owner, not yet the production or live development provider. Distinct opener alias and cross-process exclusion remain native acceptance requirements.

Nine new file-backed regression cases in the [orchestrator](../../tests/data/isolated-account-upgrade-orchestrator.test.ts) and [V10 runtime](../../tests/data/shared-v10-account-runtime.test.ts) suites await fresh locked CI. Focused exact-source simulated handoff/lifecycle checks: 8 cases, 49 assertions PASS. C8c1 is a bounded composition core, not integrated UI/native activation. C8c2 recovery/status presentation and C8c3 existing Account/Add/Detail/Manage adapters follow after exact CI and separate next-stage authorization. See [task evidence](../../.ai/tasks/2026-12-10-account-native-integration.md).

## C8c2 group-aware recovery and status (2026-12-10 IST)

Exact corrected C8c1a baseline `900314ba65fef22e22542050c619eab265ca4dab` [Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48473283857/job/148902578852) PASS 1684/1684 including all nine C8c1 cases. [Recovery presentation adapter](../../src/features/accounts/account-recovery-presentation.ts) adds isolated integrated status/dispatch, preserving legacy presentation and dispatch. Project only verified retained command facts: signed Bank, Cash/Wallet, both Card formats, original Loan confirmation and remaining principal, Investment recorded position/date/tenure. No new terms/date/financial action. Exact root and runtime snapshot, focus, phase/lane and owner busy guards gate the actions; feedback follows synchronous admission. Unknown allows inspection only; conflicting or failed projection blocks; prior recovery requires distinct continuation. Normal entry requires ready idle exact V10 view. No live screen/provider change.

[Orchestrator tests](../../tests/data/isolated-account-upgrade-orchestrator.test.ts) add 20 group/phase/dispatch/status cases; fresh locked CI pending (expected 1704). Focused exact-source simulated presentation/dispatch: 26 cases, 233 assertions PASS with simulated owners and retained codec outputs, not actual SQLite/codec execution. See [C8 brief](../../.ai/tasks/2026-12-10-account-native-integration.md). C8c3 screen adapters, isolated final audit, physical native activation and production remain separate.

## C8c2a Preview CI correction and C8c3 sequence (2026-12-10 IST)

Exact C8c2 baseline [`f9fb612`](https://github.com/im-tnyx/TK-Money/commit/f9fb612b2f69931ef6acdcfbcd57b8e8d1f93221) [Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48473701906/job/148903988186): TypeScript, theme 265/265, domain 279/279 and data 802/802 PASS; all 20 additional C8c2 file-backed cases pass. Preview 357/358 due to the obsolete module-wide feedback count; bundles skipped. Scope the existing [haptic regression](../../tests/preview/account-haptics.test.mjs) to the legacy dispatcher and add a separate integrated dispatcher regression. No application change. Focused exact-source tests 2/2, 20 assertions, four deliberate mutation detections PASS via in-memory JS adapter; fresh declared-toolchain CI pending (expected 1705). Device haptics not verified.

C8c3 proposed sequence after exact-head CI: a typed shared screen adapter contracts; b existing Account overview/recovery; c existing Add Account with single editor and six groups; d existing Detail/history/Bank modes; e existing Manage Accounts/Cash and Bank lifecycle. Each stage preserves UI and existing V3 native selection; C8c4 integrated U01-U03 acceptance and C8d separately approved physical baseline/activation remain required. See [C8 task brief](../../.ai/tasks/2026-12-10-account-native-integration.md#c8c2a-recovery-haptic-preview-ci-correction-2026-12-10-ist).

## C8c3a shared screen adapter contracts (2026-12-10 IST)

Exact corrected baseline [`abfc621`](https://github.com/im-tnyx/TK-Money/commit/abfc62164ebe72b44ce550eeb53df63821bb1699) [Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48477830173/job/148917660173): 1705/1705 executable tests, locked TypeScript and both platform bundles PASS. [Injected screen adapter](../../src/features/accounts/integrated-account-screen-adapter.ts) uses the existing composition's exact snapshot and underlying runtime identity; no owner/database/provider or route side effect. Ready-only immutable in-memory Add/Manage/Detail tickets, saved active-row admission, exact revision history read with live selection/focus before and after await, no sample fallback. Existing editor can retain its runtime across its own busy publications; a runtime reference is not ordinary entry permission. The actual navigation and editor gates remain in their existing owners. Screen-only V10Runtime type fits the integrated public port; no runtime behavior change to that alias. Five file-backed tests await fresh locked CI (expected 1710); focused simulated JS adapter assertions 24/24 PASS, not device/SQLite/TypeScript acceptance. C8c3b-e actual screen adapters and C8c4 U01-U03 remain pending. Live V3 and blocked production unchanged. See [task brief](../../.ai/tasks/2026-12-10-account-native-integration.md#c8c3a-shared-screen-adapter-contracts-2026-12-10-ist).

## C8c3b Account overview and recovery integration (2026-12-10 IST)

Exact C8c3a baseline [`a79f63f`](https://github.com/im-tnyx/TK-Money/commit/a79f63f913f443e69787508350acd170466b31bf) [Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48478631015/job/148920332769): 1710/1710, TypeScript and Android/iOS bundles PASS. [Isolated overview host](../../src/features/accounts/isolated-v10-account-overview-screen.tsx) reuses AccountScreen via [controller](../../src/features/accounts/use-integrated-account-overview.ts) and [pure presentation](../../src/features/accounts/integrated-account-overview-presentation.ts), one injected existing adapter. Exact verified overview and separate currencies; unavailable rather than sample or stale rows. C8c2 root/recovery actions, current saved-only entry tickets, existing focus-scoped navigation gate, single serialized pull with feedback after synchronous admission and identity-owned indicator. Actual destination screens remain separate; no route registration, live V3 selection, screen styles or storage change. Focused simulated 55/55 assertions, two source preview cases 19 assertions PASS; four file-backed and two preview additions await locked CI (expected 1716). No device/React render yet. Next C8c3c Add Account integration after exact-head CI. See [task brief](../../.ai/tasks/2026-12-10-account-native-integration.md#c8c3b-account-overview-and-recovery-integration-2026-12-10-ist).

## C8c3c Add Account integration (2026-12-10 IST)

Exact C8c3b baseline [`b79c222`](https://github.com/im-tnyx/TK-Money/commit/b79c222729ab5a0f3447e79c7b8201886e3dcf50) [Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48480008011/job/148924991236): 1716/1716, locked TypeScript and both bundles PASS. [Integrated Add host](../../src/features/accounts/isolated-v10-integrated-add-account-screen.tsx) uses the existing AddAccountScreen and controller with [pinned entry binding](../../src/features/accounts/integrated-add-account-binding.ts). Same V10 runtime and exclusive editor lease, explicit no-legacy-fallback mode even for an unavailable entry. Preserve six forms, single sheet, raw form/focus/date/revision admission, Loan/Investment affirmative confirmation, refresh-only retry, and two-phase verified Save/Close with the isolated caller owning exit. Saved/detached binding retires; only an unsaved release at the same verified revision may re-enter. No live route, provider, storage or styling activation. Focused simulated 33/33 binding assertions plus two source preview cases (25 assertions) PASS; three file-backed and two preview additions await locked CI (expected 1721). C8c3d Detail, C8c3e Manage, integrated C8c4 acceptance, device C8d and C2 remain pending. See [task brief](../../.ai/tasks/2026-12-10-account-native-integration.md#c8c3c-add-account-integration-2026-12-10-ist).

## C8c3c1 Add binding TypeScript correction (2026-12-10 IST)

Exact C8c3c head [`13cf5e8`](https://github.com/im-tnyx/TK-Money/commit/13cf5e8629130d18df4cf0396df52a68516e4dbe) [Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48481075185/job/148928542064) failed TypeScript TS18047 before test/bundle execution; install and Expo compatibility PASS, Attribution fixture PASS. [Add binding](../../src/features/accounts/integrated-add-account-binding.ts) retains the null guard and assigns the narrowed runtime to a const captured by editor closures. No assertion or behavior change. Focused local strict TypeScript 5.8.3 structural-port fixture reproduced baseline failure and passed corrected variant; locked repository checks still required (expected 1721 tests). No live activation. C8c3d remains gated by exact-head full CI. See [task brief](../../.ai/tasks/2026-12-10-account-native-integration.md#c8c3c1-add-binding-typescript-correction-2026-12-10-ist).

## C8c3c2 Add toolbar admission preview correction (2026-12-10 IST)

Exact C8c3c1 head [`cdca6ae`](https://github.com/im-tnyx/TK-Money/commit/cdca6ae923e1c6cb36fef04382562d109c961ffa) [Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48483594719/job/148936935664): TypeScript PASS, data 814/814 including three new C8c3c cases, theme/domain PASS, preview 362/363, bundles skipped. [Toolbar regression](../../tests/preview/top-bar-action.test.mjs) now checks current Save disabled/action entry guards and explicit no-legacy-fallback policy without removing previous UI and safety checks. Focused 25/25 assertions and five deliberate mutation detections PASS against exact fetched source via JS adapter; locked CI expected 1721. No application behavior change. C8c3d remains gated by fresh exact-head full CI. See [task brief](../../.ai/tasks/2026-12-10-account-native-integration.md#c8c3c2-add-toolbar-admission-preview-correction-2026-12-10-ist).

## C8c3d Account Detail integration (2026-12-10 IST)

Exact C8c3c2 baseline [`185b3d8`](https://github.com/im-tnyx/TK-Money/commit/185b3d819cbb3e346eda4ccef8d2e4d4ab3b9863) [Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48484279687/job/148939187099): 1721/1721, locked TypeScript and both platform bundles PASS. [Integrated Detail host](../../src/features/accounts/isolated-v10-integrated-account-detail-screen.tsx) reuses AccountDetailScreen with [pinned Detail binding](../../src/features/accounts/integrated-account-detail-binding.ts) and [controller](../../src/features/accounts/use-integrated-account-detail.ts). Exact original saved entry, same active account/runtime, latest read selection only, current focus/retry/currency, verified model and terms; unavailable rather than stale/sample history. Existing Bank target/intent helpers use a common structural read view, supported mode add/edit/delete only through exact read/row/revision and one synchronous owner claim. No new ledger operation, owner or route activation; existing V3 Detail/controller and styling unchanged. Focused simulated binding/intent 44/44 and two preview cases/28 assertions PASS; four file-backed and two preview additions await full locked CI (expected 1727). Not device acceptance. Next C8c3e after CI; C8c4 unified composition, C8d physical baseline/activation and C2 remain separate. See [task brief](../../.ai/tasks/2026-12-10-account-native-integration.md#c8c3d-account-detail-integration-2026-12-10-ist).
