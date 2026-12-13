# C8d.3e - Retained V3 Expo Go baseline evidence handoff

> **Historical evidence relocation (2026-12-13 IST).** This is mixed-scope Account evidence, not an active task or a claim of full acceptance. Current coordination: [Account handoff](../../tasks/active/account-persistence.md) and [Finance/Account acceptance](../../tasks/2026-12-12-finance-account-delivery-acceptance.md). The previous task path is preserved in the [exact pre-relocation revision](https://github.com/im-tnyx/TK-Money/blob/b804056b2ed5dc1dc105f67caf52103e8a169025/.ai/tasks/2026-12-11-account-retained-v3-baseline.md); earlier path-retention statements refer to their original checkpoint. Preserve unresolved gates and all original evidence; only documentation link destinations are rebased. Project/local sync remains PENDING_SYNC where recorded in the active follow-up.

> **HISTORICAL EVIDENCE — 2026-12-12 IST classification.** For current coordination and remaining acceptance start with the [compact active handoff](../../tasks/active/account-persistence.md). This legacy path and all original headings/text are retained to preserve existing links, decisions and receipts. Historical status, assignments, commands, next steps and test results below apply only to their recorded revisions; they are not authorization or current acceptance. [Immutable pre-classification record](https://github.com/im-tnyx/TK-Money/blob/36aa9ff9488e1f596d8fc463d359bad91284455f/.ai/tasks/2026-12-11-account-retained-v3-baseline.md); [evidence index](README.md).

> **Delivery 03 scope note (2026-12-11 IST; unpublished candidate):** This record is extracted from the [immutable original](https://github.com/im-tnyx/TK-Money/blob/20428930fd8c8161a150db8ca1838a23587fa453/.ai/tasks/2026-12-11-account-retained-v3-baseline.md). Delivery 01 and 02 are already merged; Delivery 03 stages storage/runtime and application contracts, not active Account integration. The SQLite-only dependency/lockfile reconstruction and exact candidate validation remain pending. The historical sections below retain their original wording, dates, statuses, receipts and approval boundaries; their repository-relative evidence links are pinned to frozen source. A historical PASS, active provider statement, or next-action instruction is not a current Delivery 03 result or authorization.

> Preserve the historical 22/22 owner-reported V3 case results and reported client strings (Android Expo Go 50.0.5 / SDK 58; iPhone 58.0.8 / SDK 58.0.0) verbatim. They are owner attestations, not independent exact-SHA or current-candidate acceptance. Exact source correlation, device/OS/time metadata, and actual occurrence and phase/action of conditional recovery remain unverified. Do not repeat or fabricate a fault merely to fill metadata. The former V3 preview-sync and device instructions below are historical and are not to be executed as part of Delivery 03. The intermediate app has no selected Account database owner; preserve retained data without opening, upgrading, deleting, resetting or copying it. The later fresh-file development-only V10 activation is Delivery 04 scope; standalone iPhone tests remain deferred/not run.

> Current delivery authority: [Delivery 03 preflight and reconciliation](../../archive/2026/2026-12-11-account-storage-runtime-preflight.md) and [ownership manifest](https://github.com/im-tnyx/TK-Money/blob/a54cb16ba10af48a6aa83e93e71250463505e463/.ai/tasks/2026-12-11-account-delivery-manifest.md). Frozen whole-integration [Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48776244383/job/149952741460) passed 2046/2046 tests and both JS exports on its exact revision; it is not this candidate's CI. No retained-data migration, production security acceptance, protected-workflow edit, APK/IPA, or merge is authorized. Issue #9 open; Project #3 PENDING_SYNC.

| Field | Value |
| --- | --- |
| Status | IN PROGRESS; 22/22 owner-reported PASS results recorded; exact source/metadata and conditional recovery verification PENDING |
| Objective | Establish case-level retained V3 baseline on existing Android and iPhone Expo Go sandboxes without reset |
| Implementation / operator | ChatGPT source/CI review and documentation; repository owner physical device operator |
| Approval evidence | Owner-directed Expo Go-first scheduling recorded at db30b10; owner then requested Next go |
| Branch / reviewed parent | `feat/finance-domain-foundation` / `db30b106a81ae5f7b825a30ee3ce874cbe70ede9` |
| PR / Issue | [Draft #31](https://github.com/im-tnyx/TK-Money/pull/31), [Issue #9](https://github.com/im-tnyx/TK-Money/issues/9) |
| Project #3 | PENDING_SYNC; canonical item inaccessible; intended activation Blocked, preserve existing metadata |

## Context and preflight

Read [AGENTS](https://github.com/im-tnyx/TK-Money/blob/20428930fd8c8161a150db8ca1838a23587fa453/AGENTS.md), [tracker](https://github.com/im-tnyx/TK-Money/blob/20428930fd8c8161a150db8ca1838a23587fa453/.ai/ACCOUNT-AGENT.md), [current](https://github.com/im-tnyx/TK-Money/blob/20428930fd8c8161a150db8ca1838a23587fa453/.ai/current.md), [close review](https://github.com/im-tnyx/TK-Money/blob/20428930fd8c8161a150db8ca1838a23587fa453/.ai/tasks/2026-12-11-account-native-close-failure-review.md), [native contract](https://github.com/im-tnyx/TK-Money/blob/20428930fd8c8161a150db8ca1838a23587fa453/docs/architecture/ACCOUNT-NATIVE-INTEGRATION.md), [device checklist](https://github.com/im-tnyx/TK-Money/blob/20428930fd8c8161a150db8ca1838a23587fa453/docs/architecture/ACCOUNT-NATIVE-DEVICE-CHECKLISTS.md) and [Expo Preview](https://github.com/im-tnyx/TK-Money/blob/20428930fd8c8161a150db8ca1838a23587fa453/docs/EXPO-PREVIEW.md). Live PR moved from e319ff9 to db30b10 by an owner scheduling documentation commit. Compare from tested close implementation 4b059fb: only five Markdown paths changed, no executable delta. Exact parent [Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48654338460), job 149537912686, PASS 1971/1971 (273 theme, 282 finance, 882 data, 534 preview; zero failed/skipped); TypeScript and both bundles PASS. [Attribution fixtures](https://github.com/im-tnyx/TK-Money/actions/runs/48654338497) and commit attribution PASS. Required [Integrity Guard](https://github.com/im-tnyx/TK-Money/runs/149538749092) FAIL, active ruleset 28328823, no bypass. Duplicate skipped Mobile workflow is not the successful job. Main remains 6c855788e280bc59ebf131509cd1788fc3393d8c. Issue open.

Actual [provider](https://github.com/im-tnyx/TK-Money/blob/20428930fd8c8161a150db8ca1838a23587fa453/src/platform/accounts/accounts-provider.tsx) still uses blocked production root and opt-in native synthetic owner. [Owner](https://github.com/im-tnyx/TK-Money/blob/20428930fd8c8161a150db8ca1838a23587fa453/src/platform/accounts/synthetic-accounts-owner.ts) selects v3; no V10 selection. [Account screen](https://github.com/im-tnyx/TK-Money/blob/20428930fd8c8161a150db8ca1838a23587fa453/src/features/accounts/account-screen.tsx) exposes Use synthetic account storage when applicable. Do not treat sample preview as stored data.

Prior owner report: Cash/Bank V3 functional PASS, without exact served SHA, model/OS, Expo Go version, UTC time or individual case observations. Preserve as aggregate owner-reported evidence; 22 individual case rows remain NOT RUN as evidence records. Prior disposable native results are separate. No fresh physical operation, local checkout or Codespace shell available to this agent; GitHub Codespaces endpoint unsupported by connector. Project #3 PENDING_SYNC; no independent review.

## Bounded scope

Five documentation paths only: this brief, tracker, current, active close brief, device checklist. No runtime edits, new dependency, protected workflow, signing, APK/IPA build, provider switch, retained-file fault, reset or main change. All remaining iPhone standalone cases DEFERRED / NOT RUN under owner scheduling; nondeferrable activation prerequisites require review and separate approval. No native response-loss instrumentation authorized here.

## Owner preflight and evidence collection

In existing dedicated PR Preview Codespace, not a new checkout or second Metro, record:
```sh
git status --short --branch
git branch --show-current
git rev-parse HEAD
git ls-remote origin refs/heads/feat/finance-domain-foundation
node --version
npm --version
node scripts/codespaces/start-codespace-expo.mjs --status
```

If clean and a sync is needed, follow the existing managed preview guide and use owner-approved `npm run preview:pull -- 31` (or Pull Latest PR task). Do not stop a foreign process or start parallel Metro. Capture exact `PR #31 synchronized at <SHA>.` output, clean matching checkout SHA and healthy status after sync. Inspect [sync helper](https://github.com/im-tnyx/TK-Money/blob/20428930fd8c8161a150db8ca1838a23587fa453/scripts/codespaces/pull-latest-pr.mjs) and [managed runner](https://github.com/im-tnyx/TK-Money/blob/20428930fd8c8161a150db8ca1838a23587fa453/scripts/codespaces/start-codespace-expo.mjs): helper validates owner/PR, fetch, exact checkout and managed lifecycle; --status checks compatible fingerprint and health, does not emit full served SHA. Sync receipt is exact selected checkout evidence, not independent device bundle attestation. Fully terminate and relaunch Expo Go using the private Development Servers entry; correlate fresh launch to the reviewed synchronized source and record uncertainty if exact served source cannot be established. Never share private tunnel links, local env, device IDs, secrets or real financial data.

Run or supply previous exact evidence for the [V3 case table](https://github.com/im-tnyx/TK-Money/blob/20428930fd8c8161a150db8ca1838a23587fa453/docs/architecture/ACCOUNT-NATIVE-DEVICE-CHECKLISTS.md#before-activation-v3-baseline) separately on Android/iPhone. Preserve all existing Account IDs/balances/history and old diagnostic sandboxes. Use only clearly identified synthetic test accounts, no duplicate creation solely to recover missing records. If recovery is not encountered, record NOT RUN with reason, never manufacture a fault in the retained file. Stop on unexpected balance, schema, identity, recovery or ownership.

For each platform report model, OS, Expo Go version, tester and UTC time, exact selected SHA/source correlation, full restart observation and individual A-V3-01..11 or I-V3-01..11 actual outcomes. Redacted screenshots/receipts where available. UI evidence alone cannot independently establish hidden internal receipt/ledger identity; note limitations and use applicable source/automated evidence separately. Keep NOT RUN when evidence is unavailable.

## Handoff

First owner supplies exact preview source/health and retained baseline observations. ChatGPT records each supported case only; no blanket PASS from aggregate report. Then review remaining native-only Android prerequisites, deferred/nondeferrable iPhone gates, identity, dependency advisories, Integrity Guard, R8/local-network findings and independent review at C8d.4. Stock actual close device acceptance NOT RUN; actual native response loss deterministic stock hook not established. No V10 activation or native build authorized by this checkpoint. Remote docs diff verified before publication; local git diff --check unavailable. Fresh documentation HEAD CI pending.

## Case-level owner-reported V3 results (2026-12-11 IST)

| Case | Owner-reported scenario | Android | iPhone |
| --- | --- | --- | --- |
| 01 | Existing Cash accounts and balances | PASS | PASS |
| 02 | New Cash Save | PASS | PASS |
| 03 | Cash Rename | PASS | PASS |
| 04 | Zero Balance Archive / Nonzero rejection | PASS | PASS |
| 05 | Bank Positive +123.45 INR | PASS | PASS |
| 06 | Bank Negative -50 INR | PASS | PASS |
| 07 | Bank Zero Balance | PASS | PASS |
| 08 | Debit Card / UPI Payment Modes | PASS | PASS |
| 09 | Duplicate Save Prevention | PASS | PASS |
| 10 | Full Restart & Persistence | PASS | PASS |
| 11 | Recovery, if encountered | PASS | PASS |

Owner explicitly submitted PASS for each of the 11 named scenarios on each platform (22/22 reported; zero reported FAIL). This is case-level owner attestation, not independently observed device execution or exact-SHA acceptance. The report does not include device models, Android/iOS versions, Expo Go versions, tester identity beyond owner role, exact test UTC time, exact selected/served SHA, managed sync receipt/health or fresh-launch correlation, screenshots, internal ledger/receipt evidence or recovery phase/action. Full restart and persistence are reported PASS, not independently observed. For conditional recovery, retain the submitted PASS on both platforms but mark actual occurrence/execution and phase/action UNVERIFIED; do not infer that a pending operation occurred or manufacture a fault. If not encountered, reconcile as NOT RUN (not encountered) for executed acceptance, preserving original report. Scenario labels do not prove every expected sub-assertion (e.g. applied/unapplied mode distinction, receipt counts, rejected invalid input or exact identity preservation). Preserve all existing records; no reset or repeat solely to replace accepted evidence.

Remote parent `9f798312a1c3c13d39178f3fcd6a6533ca035869` [Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48655683782/job/149542719096) verified from logs: 273 theme + 282 finance + 882 data + 534 preview = 1971/1971, zero failures/cancellations/skips, locked TypeScript and Android/iOS bundles PASS. [Attribution fixture](https://github.com/im-tnyx/TK-Money/actions/runs/48655683662) and commit attribution PASS; [Integrity Guard](https://github.com/im-tnyx/TK-Money/actions/runs/48655677337) FAIL. Active rulesets 28285552 and 28328823 require the commit attribution and integrity checks respectively. Six moderate npm advisories remain. The parent is a verified repository checkpoint, not the device-tested SHA; only five Markdown paths changed since db30b10. Main remains 6c855788e280bc59ebf131509cd1788fc3393d8c.

Scope: owner requested recording the reported results only; ChatGPT evidence documentation, repository owner physical operator. Allowed four existing documentation paths: `.ai/ACCOUNT-AGENT.md`, `.ai/current.md`, this brief, `docs/architecture/ACCOUNT-NATIVE-DEVICE-CHECKLISTS.md`. No executable changes. Next: reconcile missing per-device metadata, exact preview source/health and conditional recovery detail with the owner; review C8d.4 remaining nondeferrable gates without assuming V3 exact-head acceptance. C8d.3c stock close generated build/device and actual native response-loss acceptance remain NOT RUN. Android native requirements unchanged, iPhone standalone-only cases DEFERRED / NOT RUN; no signing, instrumentation, build, provider switch, real data, merge or bypass. V3 remains selected, V10 and production blocked. Independent review remains pending; no local checkout/Codespace/physical device access or local git diff --check. Project #3 PENDING_SYNC, canonical Issue #9 open, intended activation Blocked, live item inaccessible; preserve metadata and no duplicate. Fresh documentation candidate CI pending.

## Owner-reported Expo Go versions (2026-12-11 IST)

Owner follow-up reports Android Expo Go client `50.0.5`, Supported SDK `58`; iPhone client `58.0.8`, Supported SDK `58.0.0` (SDK 58). Preserve the reported client strings verbatim, including the unusual Android client/SDK combination; do not silently normalize to 58.0.5. No screenshot, independent verification or assertion these are the exact binaries at the earlier test time. Device models, OS versions, exact tested/served source SHA, UTC time, preview correlation and conditional recovery occurrence/action remain pending. Existing 22/22 owner-reported PASS rows unchanged. No need to repeat tests solely to reconstruct missing metadata.

Exact remote parent `114186fde1459928aba4ae875d0ecbd89ba29ba4` [Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48656596557/job/149545970946) PASS from logs: 273 theme + 282 finance + 882 data + 534 preview = 1971/1971, zero failed/skipped/cancelled; Android and iOS JS bundles and TypeScript check PASS. [Attribution fixtures](https://github.com/im-tnyx/TK-Money/actions/runs/48656596313) and required commit attribution PASS. Required [Integrity Guard](https://github.com/im-tnyx/TK-Money/actions/runs/48656619854/job/149546227279) FAIL on `.github/workflows/mobile.yml` and `.github/workflows/storage-diagnostic-apk.yml` (trusted checker regressions 18/18 PASS, concrete protected path findings). Active rulesets 28285552 and 28328823 confirmed; no bypass or protection change. Six moderate npm advisories in locked job; historical audit names css-what/minimatch and affected ancestors, but fresh full advisory identities/reachability not independently obtained. Issue #9 open; main `6c855788e280bc59ebf131509cd1788fc3393d8c`. CI parent SHA is not a device-served SHA.

See [C8d.4 gate review](https://github.com/im-tnyx/TK-Money/blob/20428930fd8c8161a150db8ca1838a23587fa453/.ai/tasks/2026-12-11-account-preactivation-gate-review.md). Keep C8d.3e evidence completeness open; this is not authorization to select V10 or run a new diagnostic build.
