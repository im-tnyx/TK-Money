# D04.6b.3 — direct amount entry and Calculator Save admission

> **Historical evidence relocation (2026-12-13 IST).** This is mixed-scope Account evidence, not an active task or a claim of full acceptance. Current coordination: [Account handoff](../../tasks/active/account-persistence.md) and [Finance/Account acceptance](../../tasks/2026-12-12-finance-account-delivery-acceptance.md). The previous task path is preserved in the [exact pre-relocation revision](https://github.com/im-tnyx/TK-Money/blob/b804056b2ed5dc1dc105f67caf52103e8a169025/.ai/tasks/2026-12-12-direct-amount-save.md); earlier path-retention statements refer to their original checkpoint. Preserve unresolved gates and all original evidence; only documentation link destinations are rebased. Project/local sync remains PENDING_SYNC where recorded in the active follow-up.

> **HISTORICAL EVIDENCE — 2026-12-13 IST classification.** D04.6b.3 local Calculator Save correction evidence. PR #40 is the recorded synthetic V10 delivery; this historical local receipt does not prove native touch/blur/press ordering, device acceptance, or acceptance of all monetary-field interactions. Start with the [compact Account handoff](../../tasks/active/account-persistence.md) and [canonical delivery acceptance](../../tasks/2026-12-12-finance-account-delivery-acceptance.md). All original status rows, assignments, instructions, headings and test results below are retained as evidence at their recorded revisions, not current authority or acceptance. [Immutable original](https://github.com/im-tnyx/TK-Money/blob/ef9cc789bc49069760f47baac423a28107658209/.ai/tasks/2026-12-12-direct-amount-save.md).

| Field | Value |
| --- | --- |
| Status | Locally validated correction; publication review pending; native interaction acceptance open |
| Objective | Save complete literal/evaluated keypad amounts without mandatory OK, using a verified new form render |
| Implementation owner | Codex; self-review and automated host/controller evidence |
| Coordinating owner | Repository owner |
| Approval evidence | Owner D04.6b.3 instruction; local correction only, no publication/build dispatch |
| Branch / baseline | feat/account-v10-integration / a9f753b1c9e1d1075ff43af449804f97e4fc9b98 |
| Baseline tree | 12137123dbe86b34fdc26e5e778fd5529b44daf6 |
| PR / canonical Issue | Existing Draft https://github.com/im-tnyx/TK-Money/pull/40 / open Issue #9 |
| Project sync | PENDING_SYNC, 2026-12-12 UTC; live canonical Project #3 item/status capability unavailable; no board changes or Done claim |

## Required context

Read root AGENTS.md, current pointer, finance rules, amount policy, Project/review guidance and current calculator/keypad/form/editor/confirmation contracts. Verified clean baseline/branch and live Draft PR head. Prior typography brief is historical: D04.6b.2 published the exact candidate; its native root cause and rendering acceptance remain open and unchanged here.

## Scope and decisions

- Calculator centrally classifies complete monetary literals, blank, unresolved exact expressions and invalid/incomplete/rejected drafts. Leading unary minus is only a sign. Explicit '=' produces a literal result eligible for Save; OK keeps its existing optional explicit evaluation/application path. BigInt arithmetic, percentage/precision/limit/sign rules unchanged.
- The owning route projects the captured semantic monetary field onto a prospective form through the existing guarded reducer, with exact field/form/money/currency identity. All ten monetary fields across six groups are covered. Hidden Loan detail fields are inadmissible. The existing form/review validators decide required/optional blanks and financial eligibility; positive literals do not excuse another invalid form field. Negative opening remains Bank-only.
- Keypad claims one exact session/revision/canonical amount before application, protects it from outside cancellation/reentrant keys and closes the input. The route installs the prospective session and next edit revision; it never calls the stale Save closure. An effect waits for the exact closed publication plus rendered session/edit/origin/preferences/owner/focus, then consumes the intent before invoking that render's original Save/review callback. No timer or artificial delay.
- Any conflicting native/form edit, currency preference change, unavailable/recovering owner, field/route change, blur/unmount or explicit close cancels continuation. Stale publications/duplicate callbacks cannot resume it. Readiness/lease/recovery/verified-readback guards remain. Loan/Investment open their original review and require final affirmative confirmation before a financial write.
- Shared Button/TopBar add only an optional passive press-in callback, used to retire a pending outside touch before Save. It neither saves on press-in nor adds feedback. Field metadata is semantic rather than label-derived. No visual layout, keypad arrangement, font, tokens, dependencies, database/schema/migration or financial contracts changed.
- Allowed writes: calculator classification, shared keypad/session/hook and passive toolbar callback, Account field metadata/pure prospective mapper/controller admission, focused Domain/Theme/Data/Preview tests, amount-contract documentation and this pointer/brief. No protected workflows, service, polling, background work or publication.

## Validation and review

Focused host tests cover literal/decimal/negative Bank, unresolved expressions, explicit '=', invalid/rejected/overflow/division/precision, required/optional blanks, stale field/currency/form/owner/focus, duplicate/reentrant Save and stale render acknowledgements. Twelve actual synthetic SQLite cases cover every monetary field across six groups, decimal/literal/evaluated amounts, duplicate Save/confirmation, verified readback and no pre-confirmation Loan/Investment writes. Loan tests verify entered terms separately from attested remaining-principal balance; amortization rules remain untouched.

Locked npm ci, Expo compatibility, TypeScript and both Android/iOS JS exports PASS. Domain 267/267, Data 891/891, Theme 316/316, Preview 557/557; 2031 unique app cases. Attribution 501/501 and integrity 18/18; guard-inclusive total 2550, zero failed/skipped/cancelled/todo. Full and production audit each report 6 moderate affected entries / 5 distinct advisories, zero high/critical (exit 1); existing findings remain open, without waiver. Complete exact-tree patch, 25-path manifest, validation receipt and logs are recorded in /workspace/d046b3-review. Evidence is pure/controller/SQLite plus source contracts; no mounted React/native event-order or physical-device acceptance is claimed. Preserve existing typography/device/security gates. Self-review found no material admission defect; no independent financial/security review performed. Initial fixture/source-contract failures were corrected to retain existing Loan balance/visibility rules and narrowly update authorized OK-only/source assertions; final full suites pass.

## Handoff

Return locally validated candidate tree, complete correction patch and receipt. Do not commit/push, merge, create another PR or dispatch APK builds. Native Android/iOS checks remain: rapid typing→Save, touch/blur/press-in ordering, outside touch/drag, keyboard closing, cached field/currency changes, all monetary fields and explicit Loan/Investment confirmations; verify no previous amount, duplicate write or unintended navigation. Project PENDING_SYNC remains open.
