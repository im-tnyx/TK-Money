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

## C4c: isolated V8 Wallet runtime and verified list/detail

Owner Go Next continues existing Draft PR #31 after Reminder CI correction. Exact baseline `99f0ceebe1f980832922f69cfe85ce58fd8955f5`: [Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48342177550/job/148439354248) passed locked install, Expo compatibility, TypeScript, 250 theme + 188 domain + 570 data + 352 preview = 1360/1360 tests, both bundles and attribution fixtures. Three moderate dependency warnings and esbuild install-script warning remain. Issue #9 open; Project #3 PENDING_SYNC (canonical item access unavailable); Bank current pointer preserved. Scope: shared runtime generic command union, shared verified read surface extracted from V7 without changing its admission, isolated V8 runtime, nine new data regressions, existing preview source guard and Wallet domain/brief. No live provider or owner activation.

One existing editor lease/recovery state machine accepts Wallet only in V8 through the retained Name/Opening Amount/Currency form and v5 identity factory. No new form/controller, storage writer, metadata, balance table or money movement. Blank optional opening becomes zero only in form adapter. Exact v5 replay allowed only for same account ID and verified saved list; no replacement Save, duplicate commit or premature acknowledgment. Verify every row and global account identity before partitioning, preserve strict V7 validation for Cash/Bank/Card, Wallet active nonnegative same-currency balance, no Bank/Card metadata. Verify Wallet saved account and amount from canonical command. Reuse existing overview model (separate currency summaries, Wallet basic asset) and same revision/editor/recovery-gated detail projection; Wallet history admits only its verified opening or empty zero. Existing monthly summary excludes opening. V3-V7 public forms/repository contracts unchanged; runtime generic widened, not their admission.

File-backed V8 tests exercise mixed groups with positive/zero and USD Wallet, list/detail restart, stale and double Save, invalid post-commit refresh, prepared/committed recovery, exact replay, row/metadata isolation, stale detail and fabricated movement rejection. Preview guard retains old V7/native exclusion. New locked CI pending; local checkout/locked execution and independent review unavailable. No UI, DDL/migration version, dependency/lockfile, live native owner, new branch/PR, workflow/protection or merge changes. Native Save is still gated. Next after green: Wallet final audit, then Loan and Investment before combined native acceptance. Reminder schema registration and Save activation remain coordinated with the final versioned owner.

## C4c1: Wallet currency fixture correction

Owner Go authorizes the latest Wallet CI correction on existing Draft PR #31. Exact baseline `123f782f583bf84be15d8648b736a8e6e8bd25c0`: [Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48343190132/job/148443064578) passed locked install, Expo compatibility, TypeScript, 250/250 theme and 188/188 domain; data 578/579 (eight of nine new Wallet runtime cases passed), preview and both bundles skipped. Attribution fixtures passed. Failure in shared-v8-account-runtime.test.ts setup line 36 expected a currency confirmation despite the fresh draft having no entered money. Existing account-setup-session reducer immediately replaces a blank draft's currency and advances its origin; confirmation is required only for a populated money draft. The existing Wallet theme test covers the populated-draft confirmation and clearing path.

Correct only the runtime fixture to assert the actual immediate USD selection and absent confirmation before entering the USD amount with the new origin. Preserve all nine file-backed runtime cases, exact INR/USD sums, zero and positive opening histories, duplicate/restart/replay and stale-detail checks. No production runtime, UI, financial semantics, schema, dependency/lockfile, CI/workflow/protection, new branch/PR or native activation changes. GitHub-only exact source/anchor/whitespace review; local locked execution and independent review unavailable. Last fully green head 99f0ceebe1f980832922f69cfe85ce58fd8955f5, 1360/1360. Corrected exact-head CI pending; expected 1369 tests. Issue #9 open; Project #3 PENDING_SYNC (canonical item unavailable); Bank current pointer unchanged. Next green: Wallet final audit, Loan then Investment; Reminder owner/schema integration, Save and Bell, Billing, Amount Due and Pay remain explicitly pending before combined native acceptance. No scope removed.
