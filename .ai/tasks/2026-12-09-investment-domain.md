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
