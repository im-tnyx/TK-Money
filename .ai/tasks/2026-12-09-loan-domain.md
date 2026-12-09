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

## C6a verified; C6b decision proposal

Exact baseline `d5ac38728ea02a43c89ee913b8afdfceae8d762d`: [Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48345098970/job/148449876651) and attribution fixtures PASS. All 1381 tests pass (256 theme, 194 domain, 579 data, 352 preview), locked install, TypeScript, Expo compatibility and both bundles PASS. Three moderate dependency warnings and esbuild install-script warning remain. Owner Next authorizes continuation of the Loan design slice, not an unstated opening policy. Current issue #9 is open. Existing six-group objective explicitly retains separate financial, metadata, identity, migration and lifecycle approval gates. Inspected existing Loan brief/domain, entered terms, structural ledger and Card opening contracts and relevant issue/PR discussions; no explicit Loan opening approval found.

Recorded the concrete [C6b proposed existing-loan opening position](../../docs/architecture/LOAN-DOMAIN.md#c6b-proposal-explicit-existing-loan-opening-position-not-approved): original principal and required explicit outstanding, informational optional fee, no asset movement or automatic posting, one negative opening only for positive actual debt, explicit zero has no event. The extra shared Outstanding Amount field, positive-principal/zero-outstanding admission and fee treatment are proposed, not approved. Rate/EMI schedule semantics stay deferred. Need owner decision on this specific contract before creating a durable command or migration. No UI, source code, financial record, dependency, workflow, protection, native activation, new PR/branch or merge change. Docs-only scope; previously validated source unchanged. Local worktree and independent review unavailable; Project #3 PENDING_SYNC (canonical item unavailable); Bank pointer preserved. Reminder owner/schema, Save/Bell, Billing/Amount Due/Pay, Loan and Investment persistence/runtime and all-six-group device/security/integrity acceptance remain pending.
