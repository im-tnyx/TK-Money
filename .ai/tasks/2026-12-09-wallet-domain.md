# C4 Wallet Add Account

| Field | Value |
| --- | --- |
| Status | In progress; C4a candidate |
| Objective | Wallet offline Add Account through the existing shared Save and recovery flow |
| Implementation owner | Current PR #31 implementation agent |
| Coordinating owner | Repository owner |
| Approval evidence | Owner: Go, Credit Card final audit then Wallet Add Account setup (2026-12-09 IST) |
| Branch / base SHA | feat/finance-domain-foundation / `7dee09bf50d64337e55133b007387b04b9608a2b` |
| PR | https://github.com/im-tnyx/TK-Money/pull/31 (open Draft) |
| Tracking | Issue #9; Project #3 PENDING_SYNC |
| Project sync | PENDING_SYNC: connector does not expose canonical Project item/field access; do not claim Done |

## Required context and scope

[Wallet domain](../../docs/architecture/WALLET-DOMAIN.md), [amount policy](../../docs/architecture/ACCOUNT-AMOUNT-POLICY.md), [Card final audit](2026-12-09-credit-card-domain.md). Owner-approved existing balance form: Name, Opening Amount, Currency. No UI redesign or extra metadata. C4a writes only Wallet codec, shared form/identity helper, focused tests and task/domain audit records. No schema, old receipt rewrite, actual writer, native provider/route, dependency/workflow/protection or production data change. No merge or new PR. Blank optional basic opening zero at form boundary; unsigned amount, exact minor units, one positive event or none. Payload v5 binds exact identities independently of older receipts; reuse existing ledger planner and balance form, not another runtime owner. Future V8 isolated storage contract requires review of exact schema and mixed history.

## Validation and review

Exact baseline `7dee09bf50d64337e55133b007387b04b9608a2b` [mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48309195395/job/148321524667) 1214/1214 PASS, TypeScript, both bundles and attribution fixtures PASS; three moderate dependency warnings. Card isolated final self-review recorded in its existing task brief. Eight domain/six form/one Preview Wallet cases added. New exact-head CI pending. Local working tree and locked execution unavailable; independent review unavailable; physical-device and production/native acceptance deferred. Preserve intervening sticky-summary work, Bank baseline/security/integrity and Project #3 gates. Native Save remains blocked for Wallet, no real data.

## Handoff

Next C4b: additive Wallet storage support, same journal/manager, full mixed verification and atomic Save/recovery. Avoid unnecessary Wallet metadata or parallel controller. Then runtime/list integration and final audit, Loan, Investment; all-six-group integrated audit before separately approved native activation.

## C4b: additive V8 and shared atomic Wallet journal (2026-12-09 IST)

Owner Next go on same Draft PR #31. Baseline `4a21e053a8d005bc84f9e342d4132019e6694b8b`, [exact CI](https://github.com/im-tnyx/TK-Money/actions/runs/48310651552/job/148326592733) 1229/1229 PASS, TypeScript/bundles/attribution PASS; three moderate dependency warnings. Scope: V8 migration with empty-slot and exact V7 history preflight; one Wallet original-command evidence table; full mixed receipt/ledger verifier; transaction-only Wallet writer; V8 extension of existing shared dispatcher and Cash/Bank/Card helpers; typed V8 port and same-manager history; 26 file-backed tests and this brief/domain record. Preserve V1–V7, all old triggers/records, provider, UI and older owner contracts. No new Wallet metadata/balance table, movement/lifecycle, native activation, production data, dependency/workflow/protection, new PR/branch or merge. New CI, local locked execution, independent review, physical acceptance and Project #3 PENDING_SYNC remain. Next C4c Wallet runtime/list admission and final audit; Loan and Investment after Wallet.
