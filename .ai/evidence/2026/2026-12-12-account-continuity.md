# D04.5c / D04.5d — SDK compatibility and Account presentation continuity

> **Historical evidence relocation (2026-12-13 IST).** This is mixed-scope Account evidence, not an active task or a claim of full acceptance. Current coordination: [Account handoff](../../tasks/active/account-persistence.md) and [Finance/Account acceptance](../../tasks/2026-12-12-finance-account-delivery-acceptance.md). The previous task path is preserved in the [exact pre-relocation revision](https://github.com/im-tnyx/TK-Money/blob/b804056b2ed5dc1dc105f67caf52103e8a169025/.ai/tasks/2026-12-12-account-continuity.md); earlier path-retention statements refer to their original checkpoint. Preserve unresolved gates and all original evidence; only documentation link destinations are rebased. Project/local sync remains PENDING_SYNC where recorded in the active follow-up.

> **HISTORICAL EVIDENCE — 2026-12-13 IST classification.** D04.5c/D04.5d SDK and Account continuity candidate evidence. The D04 delivery checkpoint is recorded through PR #40; do not infer that each local candidate was independently delivered byte-for-byte or that native continuity was accepted. Start with the [compact Account handoff](../../tasks/active/account-persistence.md) and [canonical delivery acceptance](../../tasks/2026-12-12-finance-account-delivery-acceptance.md). All original status rows, assignments, instructions, headings and test results below are retained as evidence at their recorded revisions, not current authority or acceptance. [Immutable original](https://github.com/im-tnyx/TK-Money/blob/ef9cc789bc49069760f47baac423a28107658209/.ai/tasks/2026-12-12-account-continuity.md).

| Field | Value |
| --- | --- |
| Status | Local correction; validation/publication review, native acceptance pending |
| Objective | Restore Expo compatibility and preserve verified Account presentation during asynchronous lifecycle updates |
| Implementation owner | Codex; self-review and automated host validation, no independent approval |
| Coordinating owner | Repository owner |
| Approval evidence | Owner's D04.5c / D04.5d instruction in this session; no publication or build dispatch |
| Branch / baseline | feat/account-v10-integration / e0a4fe3d8a19c0003c01a1b39f98653af19dda69 |
| Baseline tree | 58e901e40d5213eac5d9708d6c37960d8e838d21 |
| PR / canonical Issue | Existing Draft https://github.com/im-tnyx/TK-Money/pull/40 / open Issue #9 |
| Project sync | PENDING_SYNC, 2026-12-12 UTC; canonical Project #3 live item unavailable, no metadata mutation; acceptance/security gates remain open |

## Required context and scope

Read root AGENTS.md, current pointer, finance rules, Project/review guides, startup brief, source lifecycle/binding/sheet contracts and the D04.5b.2 hosted failure receipt. Baseline branch, HEAD/tree and Draft PR head were verified. The old current pointer described the earlier unpublished checkpoint; this owner instruction authorizes the new bounded correction.

D04.5c is independently reviewable: package/lockfile, two existing native-QA exact-version gates and their two fixture files only. Current Expo check confirmed expo ~58.1.3, expo-router ~58.1.0 and expo-sqlite ~58.0.19; all three versions/integrities were verified in registry metadata before mutation. The controlled lock delta has 28 necessary version changes plus root range metadata, no added/removed package paths. Four opportunistic compatible bumps (babel generator types, nested ws, multitars, postcss) were restored to the approved old entries. npm ci accepts the minimized lock. Full incoming-range and complete transitive delta receipts are external.

The two native-QA gates were pinned to Expo 58.1.2. Their supported baseline advances only to 58.1.3: LocalNetworkPermission.kt and ExpoReactHostFactory.kt are byte-identical between the integrity-verified old package and installed new package. Existing exact-source patch guards remain intact, and the negative version fixture rejects the old version. No protected workflow, patch bytes or APK build/dispatch change.

D04.5d scope: Account presentation/bindings/controllers/screens; one small shared sheet-body retention hook reusing BottomSheet's visible/contentMounted contract; isolated read-fixture prop parity; focused Data/Preview regressions and necessary source-contract assertions. No financial/runtime writer, schema, migration, theme token, navigation, background service, animation or state-management dependency change.

## Continuity contract

- Display-only memory contains an immutable last verified projection, keyed by pinned owner/binding, scene/focus, account identity and currency preferences. Fresh current verified projections replace it atomically. Retained projections never become entry/read/write capabilities; existing issued target, exact revision/name, recovery/editor/busy and exact-zero guards still authorize actions.
- Retain only while the same current runtime performs admitted work, including its own busy prepared/committed Bank marker. Unknown/unresolved recovery, failed history/projection verification, changed scope/owner/identity/currency and blur/unmount clear continuity. Stale snapshot arguments cannot retain against a newer recovery state.
- Manage keeps its keyed rows, groups and archived disclosure through busy publications; an absent transient live list cannot collapse archived expansion. Detail holds verified content through the post-commit history verification phase. Overview preserves its verified projection through an admitted read. Conflicting controls stay disabled and stale callbacks fail current admission.
- A persistent one-line local status slot prevents processing/success notices from moving list/history layout. No loading-message replacement of the verified screen. No scrollTo, polling, focus refresh or artificial delay.
- Sheet body/header/footer remain stable during native dismissal. Hidden controls are disabled and old feature callbacks still require a current sheet. Context changes retire the body. Existing Modal fade/Reduce Motion and keyboard dismissal own timing; no second sheet/animation framework. Theme geometry and token definitions are unchanged.

## Validation and review

Deterministic host tests cover delayed Cash/Bank Rename and exact-zero Archive, Bank mode add/edit/delete, delayed verified Detail history, Overview refresh, rapid duplicate rejection, no extra writes, unknown acknowledgement/recovery without replay, currency/scene/focus invalidation, owner closure and stale busy snapshots. Pure policy tests cover each identity key and retained sheet-body lifecycle. Existing historical bootstrap/migration/recovery/finance tests remain. Updated source assertions follow the new display boundary and stronger disabled gates; unrelated cases are retained.

Full locked install, online Expo compatibility, TypeScript, Domain/Data/Theme/Preview, guard fixtures and Android/iOS JS exports, exact final tree, changed paths, dependency-only tree/patch, UI patch and audit-before/after counts are recorded in the external validation receipt. Full and production baseline and corrected audits retain six moderate affected entries / five advisories, zero high/critical; no waiver or audit fix. Existing install-script policy warning remains deferred.

Evidence is host/controller SQLite plus source contracts. No mounted React/native animation observation is claimed. Remaining Android/iOS acceptance: visible rows/scroll and archived expansion during slow operations; sheet/keyboard close timing, Reduce Motion/accessibility; returns to Overview/Manage; device interruption/error/recovery and owner/currency changes. Native compatibility of the new Expo packages still needs device/build acceptance under a separately authorized build scope.

## Handoff

Return the exact validated local tree and separately reviewable D04.5c/D04.5d patches for publication review. No push, new PR, merge, APK dispatch, production activation or security waiver. Current PR and baseline HEAD remain unchanged. Independent financial/storage/security review, hosted checks for any later published head, D04 security disposition and Project synchronization remain open.
