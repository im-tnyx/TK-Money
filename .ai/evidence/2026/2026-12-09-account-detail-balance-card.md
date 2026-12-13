# Account Detail balance card

> **Historical evidence relocation (2026-12-13 IST).** This is mixed-scope Account evidence, not an active task or a claim of full acceptance. The previous task path is preserved in the [exact pre-relocation revision](https://github.com/im-tnyx/TK-Money/blob/b804056b2ed5dc1dc105f67caf52103e8a169025/.ai/tasks/2026-12-09-account-detail-balance-card.md); earlier path-retention statements refer to their original checkpoint. Current coordination: [Account handoff](../../tasks/active/account-persistence.md) and [Finance/Account acceptance](../../tasks/2026-12-12-finance-account-delivery-acceptance.md). Preserve unresolved gates and all original evidence; only documentation link destinations are rebased.

> **Delivery 04 extraction context (2026-12-11):** This document preserves historical integration evidence from the immutable PR #31 source `20428930fd8c8161a150db8ca1838a23587fa453`. It is not the active task pointer or fresh acceptance evidence. D01-D03 are merged through `933575c8d042f4158f301c0ae948f58e2ea8d7cc`; D04 is an unpublished development-only candidate, with candidate validation, native device acceptance, security disposition and merge authorization pending. Deferred reminders, diagnostics, retained-file migration and production storage are outside this delivery. Historical repository links are pinned to source snapshots; dated status and approval statements below apply only to their recorded revisions.

| Field | Value |
| --- | --- |
| Status | Candidate validated by focused source checks; full CI and native visual acceptance pending |
| Objective | Owner-approved top balance card, cardless movement totals, and Bank linked payment modes inside the balance card |
| Implementation owner | ChatGPT |
| Coordinating owner | Repository owner |
| Approval evidence | Owner's reference image, bounded layout audit and explicit approval in active PR #31 conversation |
| Branch / base SHA | `feat/finance-domain-foundation` / `0891431bb954e1cec46c7d1bc07c65a33d2a38b3` |
| Implementation commit | `efc5475f8a8ebdd871c55f685fbfcec98a7d65a2` |
| PR | [Draft PR #31](https://github.com/im-tnyx/TK-Money/pull/31) |
| Tracking | [Issue #9](https://github.com/im-tnyx/TK-Money/issues/9); direct Project #3 fields unavailable, PENDING_SYNC; no Project transition |

## Scope and decisions

- All account types use the existing shared detail screen. The first content Card uses existing outline, padding and displayBalance financial typography, with a neutral Balance label and exactly the existing verified model balance. No missing balance is represented as zero. The same model values remain in a separate, unboxed, equal three-column Deposit / Withdraw / Total row.
- In the Bank case, existing verified saved linked payment modes appear inside that same Card, with the actual count, singular/plural label, existing 200-weight disclosure, and shared button labeled Link. The button's default Add label and original Add Account form usage remain unchanged. Count and Link remain behind existing verified model and action gates. Sample/unavailable data does not fabricate linked modes.
- Existing history/read notices follow the summary; they remain present and accessible. Daily history cards, empty state, toolbar, sheet, controls, callbacks, haptics, size/color tokens, finance model, persistence, routes, and other screens remain unchanged. No balance adjustment/Edit, Available Balance semantics, activation, dependency, workflow, protection, main write, new PR or merge.

## Validation

- Baseline exact-head mobile checks and commit attribution fixtures reported success.
- Candidate `efc5475f8a8ebdd871c55f685fbfcec98a7d65a2`: 19/19 focused source-contract test bodies passed using the exact remote candidate sources and a synchronous in-memory JavaScript assertion adapter (11 detail/history/sheet tests, seven form/icon tests, one haptic test). This is not a locked TypeScript/Node or native render run.
- Candidate comparison shows exactly two presentation source files and two preview test files; history rendering and existing toolbar/overlay source were checked byte-for-byte against the baseline. No local working tree or device available. Full candidate CI, native Android/iOS layout and accessibility acceptance, and independent review remain pending. Existing wider PR gates remain unchanged.

## Handoff

Publish on the same Draft branch with the observed base-head lease. Confirm final HEAD and the evidence-only follow-up delta. Preserve the current-task pointer and other agents' work. Next verify exact-head CI, then review the shared detail layout in Expo Go for all available account groups, including zero/one/multiple verified Bank payment modes and long amounts. Project #3 PENDING_SYNC; no board write.
