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
