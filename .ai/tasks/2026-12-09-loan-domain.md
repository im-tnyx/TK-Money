# C6 Loan Add Account

| Field | Value |
| --- | --- |
| Status | In progress; C6a non-posting candidate |
| Owner scope | Next Go after Wallet final audit, Loan setup |
| Implementation owner | Current PR #31 implementation agent |
| Coordinating owner | Repository owner |
| Branch / base | feat/finance-domain-foundation / `b8690e7e709229cafd2aaa2cf1236ce2ba020742` |
| PR | https://github.com/im-tnyx/TK-Money/pull/31 (Draft) |
| Tracking | Issue #9 open; Project #3 PENDING_SYNC |

## Scope and acceptance

[Loan domain](../../docs/architecture/LOAN-DOMAIN.md), existing [amount policy](../../docs/architecture/ACCOUNT-AMOUNT-POLICY.md), [finance rules](../core/finance.md), [Wallet final audit](2026-12-09-wallet-domain.md). Approved UI fields unchanged. C6a implements only pure entered-term input admission and retained form context; optional blank != zero, exact integer Money, raw decimal percentage text (no rate-period/range/rounding contract), valid date, no debt inference or creation identity. V8 Save continues rejecting Loan. No UI, existing runtime change, schema/DDL, actual account/ledger write, notification, dependency, new branch/PR or merge.

Exact baseline [Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48344095845/job/148446276132): 250 theme + 188 domain + 579 data + 352 preview = 1369/1369 PASS; TypeScript, Expo compatibility, both bundles and attribution fixtures PASS. Wallet correction validated, final isolated source self-review recorded separately. Three moderate dependency warnings and esbuild install-script warning remain. New six domain and six form tests (expected 1381 total) require new exact-head CI. GitHub-only source/anchor/whitespace review; no local checkout or locked execution, independent review or physical acceptance. Project #3 PENDING_SYNC (canonical item unavailable), existing Bank current pointer preserved.

## Handoff

C6b blocked on explicit Loan actual-outstanding/opening/disbursement/fee semantics before financial Save/receipt/migration. EMI schedule and rate interpretation separately gated. See the domain decision gate. Do not infer outstanding from principal or treat optional blank as zero. Investment, final Reminder owner/schema/Save/Bell, Credit Card billing/Amount Due/Pay, integrated all-six-group and separately approved native activation remain pending.
