# V10 development activation — step 01: storage foundation

| Field | Value |
| --- | --- |
| Status | Storage foundation candidate; fresh locked CI pending; provider/route integration next |
| Objective | One active synthetic V10 development runtime for all six Account Groups, on a separate fixed database; retire V3 selection without deleting or migrating its file |
| Coordinating / implementation owner | Repository owner / ChatGPT |
| Approval | Owner rejected a parallel maintained V3 runtime, requested V10 roadmap and said "start kare" after explicit Step 01 storage foundation scope on 2026-12-11 IST |
| Branch / parent SHA | `feat/finance-domain-foundation` / `5a91337bc264ce7c1eecd6da11f64cc6409c055a` |
| PR / tracking Issue | [Draft PR #31](https://github.com/im-tnyx/TK-Money/pull/31) / [Issue #9](https://github.com/im-tnyx/TK-Money/issues/9) |
| Project #3 | PENDING_SYNC; canonical item lookup unavailable via connector; observed 2026-12-11T05:24:08.512Z; intended overall Blocked for required integrity/production gates, development slice In Progress; preserve metadata, no duplicate |

## Scope and owner decision

This supersedes the prior same-file V3-to-V10 activation sequence **for new synthetic development only**. No parallel V3 preview, fallback or maintenance is the product target. Existing retained file `tk-money-c1i-synthetic-cash-v2.db` is left untouched and inactive after the later provider cutover. The historical same-file candidate and migrations remain available as unselected contracts, not another live runtime. No data copy, deletion, reset, downgrade, retained migration, real financial data or production activation. Preserve existing Expo Go/Codespaces, stock diagnostic, dependencies, workflows and protections. Full Expo Go process restart required at cutover; do not hot-switch a previously admitted V3 runtime. The next provider/route step is not part of this commit.

Read root [AGENTS](../../AGENTS.md), [Project guide](../../.github/PROJECTS.md), [finance rules](../core/finance.md), [native integration contract](../../docs/architecture/ACCOUNT-NATIVE-INTEGRATION.md), prior [preactivation review](2026-12-11-account-preactivation-gate-review.md) and [NRL build brief](2026-12-11-account-native-response-loss-build.md). Exact source tree contains only root AGENTS.md; no nested AGENTS at affected paths. Remote branch and draft PR match parent; main `6c855788e280bc59ebf131509cd1788fc3393d8c`, Issue #9 open. GitHub-only work: local checkout/working tree, locked local toolchain and literal git diff --check unavailable.

## Step 01 implementation

- [Native SQLite boundary](../../src/data/sqlite/native-database.ts): reserve `tk-money-development-accounts-v10.db` in the existing SDK private database directory, with the same development-only native boundary, new-connection option and canonical process-exclusive registry. Add the distinct `v10-development` admission mode; use one explicit exhaustive mode-to-opener switch. Retained V3/V10 still resolve only to the old reserved filename. Unknown mode fails closed. Generic native manager rejects both exact reserved names. This is not physical filesystem alias or cross-process proof.
- [V10 candidate](../../src/platform/accounts/native-v10-account-candidate.ts): add inert, process-stable `getNativeV10DevelopmentOwner()`, composing the existing guarded V10 orchestrator with the new reserved capability. No actual SQLite import/open/initialize in construction; no caller-selected location. Existing registry semantics forbid another composition or retained mode in the same runtime even after close. Reuse guarded adjacent V0-to-V10 checkpoints, recovery and the exact V10 owner; no new migration SQL or financial behavior.
- [Native owner tests](../../tests/data/native-database.test.ts): generic manager rejection of the new name plus isolated subprocess regression for production denial, unknown mode, module re-evaluation, retained-mode exclusion in both directions, idle/closed owner and no fallback. [Source contract](../../tests/preview/v10-development-storage.test.mjs): fixed name, separate native openers, canonical lease, inactive provider/routes and no destructive commands.

Allowed changed paths: the two implementation files and two test files above, this brief, [tracker](../ACCOUNT-AGENT.md) and [current](../current.md). Existing production null owner, V3 live provider, registered routes and V10 UI remain unchanged in Step 01. No dependency, workflow, schema, signing, native SDK patch or APK change.

## Validation and pending evidence

Exact parent [Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48717421921/job/149755277190) PASS on PR test-merge: 273 theme + 282 finance + 895 data + 549 preview = 1999/1999, TypeScript and both platform JS bundles PASS. Required attribution PASS, [Integrity Guard](https://github.com/im-tnyx/TK-Money/actions/runs/48717449005/job/149755471989) FAIL on three protected workflows; six moderate product-tree advisories. No bypass. Owner applied dedicated NRL label and [hosted build 48719179415](https://github.com/im-tnyx/TK-Money/actions/runs/48719179415/job/149761090540) reached real Kotlin compilation but FAILED on Android SDK `OsConstants.O_DIRECTORY` and `Os.unlink` (three errors). Generated-project dependency audits zero, TypeScript/patch/prebuild/bundle steps PASS; no APK, DEX or physical NRL evidence. Preserve failure; no fix, repeat build or approval inferred here. NRL and applicable native/identity/advisory/privacy/iOS/independent-review requirements remain mandatory before retained migration or production acceptance; no claim these are passed. New synthetic-only development path does not wait for diagnostic-specific native instrumentation repair.

New focused tests authored: one new data case, one new preview case, one existing assertion extended (expected 2001 total if all run). New preview source-contract body PASS (17/17 assertions) in a V8 harness against the exact prepared source strings; actual locked runner, TypeScript, both bundles, device and native filesystem behavior pending fresh CI/acceptance. Independent reviewer unavailable; self-review only. No new diagnostic APK, label, emulator or physical run requested. New V10 database not opened or created yet.

## Roadmap and next action

1. Step 01 guarded storage foundation (this candidate).
2. Step 02 sole development V10 provider selection; full process restart, no V3 factory/fallback, explicit synthetic-only opt-in and clear new-file identity.
3. Step 03 wire existing Account/Add/Detail/Manage routes and one shared adapter; retain native navigation, focus, scene/editor gates, recovery and design system.
4. Enable supported operations for all six groups; remove obsolete active V3 route bindings without deleting retained file/history or disabling historical tests.
5. Consolidated Expo Go functional acceptance after integration, automated CI throughout; no repeated old diagnostic tests without a concrete risk.
6. Resolve applicable retained migration/production-native and security gates, independent review, dependency advisories and required integrity findings before production/merge. No merge/activation beyond explicit step scope.

Next: verify exact candidate CI; then bounded provider and navigation integration. V3 is still selected in source until the cutover; V10 development not yet active; production storage blocked. Project PENDING_SYNC, Issue #9 open.
