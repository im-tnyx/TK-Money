# C7 Investment Add Account

| Field | Value |
| --- | --- |
| Status | C7a candidate; fresh exact-head CI required; C7b financial contract gated |
| Objective | Pure entered terms and actual retained Investment form admission |
| Implementation owner | Current PR #31 implementation agent (ChatGPT) |
| Coordinating owner | Repository owner |
| Approval evidence | Owner: C7a Investment Entered Terms & Form Validation, same PR #31 |
| Branch / base SHA | feat/finance-domain-foundation / `7d0d9e004bd7a1d26e5d923d0b60fe05829741d1` |
| PR | https://github.com/im-tnyx/TK-Money/pull/31 (Draft) |
| Tracking Issue / Project item | [Issue #9](https://github.com/im-tnyx/TK-Money/issues/9) open; Project #3 item unavailable |
| Project status / sync | PENDING_SYNC; preserve existing card/fields, intended in-progress slice with existing integrity blocker; no capability to verify or write Project item |

## Required context

[Investment domain and decision gate](../../docs/architecture/INVESTMENT-DOMAIN.md), [amount policy](../../docs/architecture/ACCOUNT-AMOUNT-POLICY.md), [finance rules](../core/finance.md), [Loan task](2026-12-09-loan-domain.md), [Foundation dumb screen contract](../../docs/architecture/FOUNDATION.md#dumb-screen-contract). Existing Bank primary pointer preserved.

## Scope and decisions

- Add pure typed Investment entered facts, shared optional tenure grammar, and application form adapter. Reuse existing Name/Amount/Start Date/Tenure controls unchanged; draft keeps exact old API. Capture Money as safe integer minor units; require a complete nonnegative amount, allow explicit zero as input fact only; blank tenure is null, explicit zero distinct; keep raw origin and civil date independent of clock. Reject malformed, unavailable currency, invalid revisions, extra financial facts, rejected money input, unfinished overlays and caller-blocked interaction. No new UI or live Save admission.
- Owner has not yet selected financial Amount semantics, opening effective date, zero-capital or future-date eligibility. Do not infer cost/current market value, maturity, return, purchase, funding, expense, income or ledger event. No command/receipt, schema/migration, new identity, persistence, repayment, runtime V10, dependency, native provider/opener, workflow/protection change, main write, new branch/PR or merge.
- In the same scoped publication, correct C6b10a isolated Loan read screen/controller boundary without weakening the existing architecture or revision checks. The Loan fee fixture correction already passed persistence. See Loan brief for evidence.

## Validation and review

Baseline `7d0d9e004bd7a1d26e5d923d0b60fe05829741d1` [Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48364871222/job/148521006138): TypeScript/Expo/install PASS, theme 259/259, domain 245/245, data 628/628, preview 354/355 (dumb screen boundary); bundles skipped. Commit attribution and fixture PASS, integrity FAIL. C7a adds six domain, six form and one file-backed V9 refusal regression (expected 265 theme + 251 domain + 629 data + 355 preview = 1500). Update existing Loan source assertions for controller extraction; leave architecture test unchanged. Fresh locked Node/TypeScript/data/Preview and both bundles pending. Local git checkout unavailable (DNS); remote Git publication only; no independent reviewer or physical-device execution. Decisions without separate visual or financial specification: preserve existing input envelope, numeric tenure with raw text in origin, explicit zero non-posting, same commit for prerequisite architecture correction. No production activation.

## Handoff

Verify exact-head full CI and document bounded Loan acceptance. C7b requires owner decision on the explicit opening-position contract in the Investment domain document before durable financial Save. Project #3 PENDING_SYNC, integrity/security, physical and independent review remain open.

## Focused pre-publication evidence

Exact prepared candidate `8784d377adeef486b040d128783de5cfc028d2b9`: evaluated six new Domain test bodies against the fetched source with explicit TypeScript syntax stripping and an in-memory JavaScript assertion adapter (87/87 assertions PASS); 37/37 direct Investment form assertions PASS using a synthetic session, not the actual reducer tests. Corrected Loan source regression 20/20 assertions PASS, 4/4 guard-removal mutations rejected (history metadata binding, revision, disabled Add and screen orchestration). This is not locked Node/TypeScript/SQLite/mobile execution. Only documentation changes after that candidate; verify final published HEAD with fresh CI.

## C7a verified; C7b bounded opening candidate (2026-12-09 IST)

Owner requests C7b Investment Opening Position Contract, same Draft PR #31. Exact C7a head `444e261339948f1d31aeece1fe10efb5edcbc8ba` [Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48366161716/job/148525579487): locked install, Expo compatibility, TypeScript, theme 265/265, domain 251/251, data 629/629, preview 355/355 (including Loan screen boundary and Investment refusal), Android and iOS bundles PASS; total 1500/1500. Commit attribution and fixtures PASS; integrity/runner FAIL. Three moderate dependency warnings remain. C6b10 bounded automated acceptance now verified; independent and physical acceptance, integrity and native activation remain open.

Scope: `src/domain/accounts/investment/basic-opening.ts`, `tests/domain/basic-investment-opening.test.ts`, Investment domain/task and Loan audit evidence docs. Implement only the [C7b proposed Basic Investment model](../../docs/architecture/INVESTMENT-DOMAIN.md#c7b-proposed-basic-investment-opening-position-candidate-2026-12-09-ist): explicit recorded existing position on supplied civil as-of date, original start no later than as-of, no capital/current market value inference, positive exact same-currency Money only after attestation, explicit zero candidate with no event requirement, optional tenure informational. These are implementation-agent choices within the requested pure contract-design slice; they are NOT separately owner-approved durable write semantics. Keep C7c gated on explicit owner acceptance. No new ID, account or ledger record, actual confirmation UI, receipt, migration, persistence, existing basic-account eligibility change, runtime, dependency, workflow/protection, native provider or route activation. Eleven new focused domain tests (expected 1511 total). Fresh exact-head locked CI, independent review and physical acceptance pending. Remote-only Git, local worktree unavailable. Canonical [Issue #9](https://github.com/im-tnyx/TK-Money/issues/9) open; Project #3 canonical item read/write unavailable, PENDING_SYNC (preserve status/fields, record existing integrity blocker and C7c decision gate). Bank primary pointer unchanged. Agent ChatGPT. No new branch/PR, main write or merge.

### Focused pre-publication evidence

Exact prepared candidate `17f4a8fd43963adfa7318a8f4994ac52b46c03ff`: evaluated all eleven new Basic Investment opening test bodies with fetched source, explicit TypeScript syntax stripping and an in-memory JavaScript assertion adapter; 231/231 assertions PASS. All five guard-removal mutations rejected (before-start eligibility, exact confirmation, zero opening-event rule, effective-date binding and explicit model). This is not locked Node/TypeScript/SQLite/device execution. Only task documentation changes after this candidate; final exact-head CI required.

## C7b verified; C7c canonical command and receipt candidate (2026-12-09 IST)

Owner requests Canonical Create Command & Receipt after explicit C7b approval-gated handoff, interpreted as approval to carry the documented Basic recorded existing position semantics into this isolated codec. No actual Save or persistence approval inferred. Exact baseline `7e4dbfc70d8f3809e0f1e8be13b81b580b831a21` [Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48367056246/job/148528758667): locked install, Expo, TypeScript, theme 265/265, domain 262/262, data 629/629, preview 355/355, Android/iOS bundles PASS (1511/1511). Attribution fixture/commit PASS, integrity/runner FAIL; three moderate dependency warnings remain.

Scope: Investment entered terms, basic opening, new create-codec, focused domain tests and Investment domain/task docs. Independent payload v7 selected after Loan v6; NOT a SQLite schema version. Reuse existing ledger record validators to plan one positive opening entry or null for zero; immutable canonical command and independent receipt evidence, exact version/byte/replay validation; structural retained decoding independent of new name/amount caps with fixed v1 tenure and currency precision. No new ID, clock, posted record, schema/migration, receipt dispatcher, existing basic eligibility, runtime V10, dependency, workflow/protection, native activation, new branch/PR or merge. Future serialized storage must verify actual rows, global identities, aggregate limits, receipts and recovery before success. See [C7c contract](../../docs/architecture/INVESTMENT-DOMAIN.md#c7c-canonical-basic-investment-command-and-receipt-candidate-2026-12-09-ist). Fresh exact-head CI required. Local checkout unavailable (remote Git only); independent review and physical acceptance pending. Agent ChatGPT; Issue #9 open; Project #3 PENDING_SYNC, canonical item capability unavailable, preserve status/fields with existing integrity blocker. Bank primary pointer unchanged. Next separately authorized C7d isolated SQLite persistence.

### Focused pre-publication evidence

Exact prepared candidate `7cdd576bc3da14ee568bbad49cc59014c6305f38`: 12 new domain test bodies, 263/263 assertions PASS using fetched code with explicit TypeScript syntax stripping and an in-memory JavaScript assertion adapter, including actual domain ledger validators. All 7 guard-removal mutations rejected: distinct operation keys, byte-exact JSON, independent payload comparison, replay identity, zero event prohibition, separate new-write limits and exact attestation. Earlier harness attempts stopped at tool limits or adapter syntax stripping, not at application test failures. This is not locked Node/TypeScript/SQLite/device execution. Only task documentation changes after prepared candidate. Expected fresh full CI: theme 265, domain 274, data 629, preview 355 = 1523. No real receipt persisted. Independent reviewer and physical validation unavailable.
