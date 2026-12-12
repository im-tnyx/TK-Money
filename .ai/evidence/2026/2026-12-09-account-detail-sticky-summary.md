# Account Detail sticky summary

> **Historical evidence relocation (2026-12-13 IST).** This is mixed-scope Account evidence, not an active task or a claim of full acceptance. The previous task path is preserved in the [exact pre-relocation revision](https://github.com/im-tnyx/TK-Money/blob/b804056b2ed5dc1dc105f67caf52103e8a169025/.ai/tasks/2026-12-09-account-detail-sticky-summary.md); earlier path-retention statements refer to their original checkpoint. Current coordination: [Account handoff](../../tasks/active/account-persistence.md) and [Finance/Account acceptance](../../tasks/2026-12-12-finance-account-delivery-acceptance.md). Preserve unresolved gates and all original evidence; only documentation link destinations are rebased.

> **Delivery 04 extraction context (2026-12-11):** This document preserves historical integration evidence from the immutable PR #31 source `20428930fd8c8161a150db8ca1838a23587fa453`. It is not the active task pointer or fresh acceptance evidence. D01-D03 are merged through `933575c8d042f4158f301c0ae948f58e2ea8d7cc`; D04 is an unpublished development-only candidate, with candidate validation, native device acceptance, security disposition and merge authorization pending. Deferred reminders, diagnostics, retained-file migration and production storage are outside this delivery. Historical repository links are pinned to source snapshots; dated status and approval statements below apply only to their recorded revisions.

| Field | Value |
| --- | --- |
| Status | Implementation candidate validated by focused source checks; full CI and native acceptance pending |
| Objective | Scroll away the balance card; keep Deposit / Withdraw / Total pinned under Top Bar while history scrolls |
| Implementation owner | ChatGPT |
| Coordinating owner | Repository owner |
| Approval evidence | Explicit owner approval in active PR #31 conversation of single native ScrollView with sticky summary |
| Branch / base SHA | `feat/finance-domain-foundation` / `26eecedbef6112da1b4594bc3f05e01a5680a48d` |
| Implementation commit | `5dbe3a50604a726b7867a05d6c811cd79dff043e` |
| PR | [Draft PR #31](https://github.com/im-tnyx/TK-Money/pull/31) |
| Tracking | [Issue #9](https://github.com/im-tnyx/TK-Money/issues/9); direct Project #3 fields unavailable; PENDING_SYNC, no Project transition |

## Scope and decisions

- Account Detail opts in to the shared detail ScrollView's native stickyHeaderIndices, index 1. Balance Card is always the first direct child (Bank-only modes remain nested within it); totals are always the second. No duplicate summary, nested scroll view, JS scroll-state handler or additional dependency.
- For opted-in detail only, the scroll viewport starts below the existing absolute Top Bar plus top safe area. Existing initial screen top gap and bottom safe area remain. Clipping is bounded to the viewport and removeClippedSubviews is disabled for sticky content. The summary uses the existing semantic canvas background to cover scrolling history without a Card, border, shadow, new color or geometry.
- The Top Bar material, shared backdrop and other profiles are unchanged; opted-in detail scroll content no longer passes behind the Top Bar. Short or empty histories scroll only as far as their native content permits; no artificial history padding. Test both directions, long histories, large text, orientation/safe-area changes and light/dark/glass on Android and iOS.
- Existing Balance Card, Bank payment-mode actions, notices, history, finance models, data, recovery, route, dependencies, workflows and protection settings are unchanged. Correct one stale Add/Link accessibility-label assertion from the preceding balance-card commit while preserving its geometry, disabled-state and callback assertions.

## Validation and review

- Baseline exact-head Expo mobile CI run 48299026859 failed only at the Preview stage on the old literal Add Payment Mode accessibility-label assertion; SDK/dependency checks, TypeScript, theme, domain and data stages passed; bundles skipped. Attribution fixture run 48299026583 succeeded.
- Candidate `5dbe3a50604a726b7867a05d6c811cd79dff043e`: 25/25 focused source-contract test bodies passed against exact remote candidate sources via a synchronous in-memory JavaScript assertion adapter (12 detail/history/sheet/sticky checks, eight form/icon checks including the old failing assertion, one haptic check and four navigation visual contracts). This is not locked Node/TypeScript or device execution.
- Candidate diff contains two presentation source files and two preview test files. Other shared scaffold branches and the history/style block were checked byte-for-byte against baseline. No local working tree, full candidate CI, Android/iOS device render or independent review available at implementation checkpoint.

## Handoff

Publish on the same Draft PR branch with base-head lease, verify final HEAD and evidence-only delta, and inspect exact-head CI. Verify sticky behavior, reverse scroll, safe-area/large-text and theme rendering in Expo Go. Existing wider PR acceptance and integrity/security gates remain. Project #3 PENDING_SYNC; no board write, current-task pointer change, merge or new PR.
