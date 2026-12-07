# Account persistence foundation — A9 group isolation

| Field | Value |
| --- | --- |
| Status | A9 design in progress; implementation approval pending |
| Objective | Working offline Add Account, Account list and Manage Accounts, one group-specific vertical slice at a time |
| Implementation owner | ChatGPT, GitHub-connected session; A9 documentation only; same PR #31 implementation owner |
| Coordinating owner | Repository owner |
| Approval evidence | [Owner Go and group-isolation scope](https://github.com/im-tnyx/TK-Money/pull/31#issuecomment-7490445552) |
| Branch / base SHA | feat/finance-domain-foundation / b9a1f93084ae2d4ccf72f4b10e6c78650a2e35a3 (initial base 0d8052f5e7d133af1ffa0c32f56a2cefd9e9d7ab) |
| Last implementation commit | 4bf2ee5f447c96daebd721422d0fb5736504b7a7 (A8 CI integration; A9 documentation head to be recorded in PR) |
| PR | [Draft PR #31](https://github.com/im-tnyx/TK-Money/pull/31) |
| Tracking Issue / Project item | [#8 SQLite](https://github.com/im-tnyx/TK-Money/issues/8), [#10 Accounts](https://github.com/im-tnyx/TK-Money/issues/10), [#9 Domain](https://github.com/im-tnyx/TK-Money/issues/9), [Project #3](https://github.com/users/im-tnyx/projects/3); exact item URLs unavailable |
| Project status / metadata | #9 last recorded Blocked after PR #32 merge, P0 / Transactions / Task / Sprint 1; #8 and #10 last recorded Backlog, current status unverified; #8 P0/Foundation/Feature and #10 P1/Accounts/Feature per issue metadata |
| Project sync | PENDING_SYNC, 2026-12-07 (IST; exact comment timestamp available in GitHub); fresh direct Project read/write unavailable; intended #9 Blocked for merge integrity gate, #8/#10 design dependency tracking only until actual implementation authorization; preserve all fields, no board mutation or duplicate |

## Required context

[AGENTS.md](../../AGENTS.md), [finance rules](../core/finance.md), [Project tracking](../../.github/PROJECTS.md), [finance domain](../../docs/architecture/FINANCE-DOMAIN.md), [A9 contract](../../docs/architecture/ACCOUNT-PERSISTENCE.md), [A8 brief](2026-12-07-finance-domain-foundation.md). Existing six UI drafts, custom group display preferences, and disabled Save remain unchanged. PR #32 delivered account screen and keyboard regression paths via squash merge b9a1f93084ae2d4ccf72f4b10e6c78650a2e35a3; PR #31 incorporates the exact incoming paths via merge b32f736c31c94d9373bf40861bab07b3a6e740cb. Existing UI preserved; detailed native acceptance remains pending. No new UI implementation or overlapping edits authorized by reconciliation.

## Scope and decisions

A9 documentation-only allowed paths: docs/architecture/ACCOUNT-PERSISTENCE.md, docs/architecture/FINANCE-DOMAIN.md, .ai/tasks/2026-12-07-account-persistence.md, .ai/tasks/2026-12-07-finance-domain-foundation.md, .ai/current.md. No source, DDL, dependency, lockfile, UI, workflow, protection, merge, closure or release. Group-specific commands/adapters and shared finance/persistence boundary accepted as design direction by owner request; remaining financial and security choices are proposed, not approved. Cash first, then Bank and Wallet proposed; special accounts individually gated. Design acceptance: traceable scope, clear group boundaries, proposed schema and atomic/replay contract, explicit pending decisions, acceptance tests, nonoverlap with #32 and no duplication of canonical issues.

## Validation and review

Baseline exact-head executable CI 1093/1093 PASS (87 domain), Node 24.22.3, [mobile](https://github.com/im-tnyx/TK-Money/actions/runs/47877035679/job/146831377455), [fixtures](https://github.com/im-tnyx/TK-Money/actions/runs/47877035836), App 5032971 [attribution PASS](https://github.com/im-tnyx/TK-Money/runs/146832584136), [integrity FAIL](https://github.com/im-tnyx/TK-Money/runs/146832603385) solely for authorized mobile workflow change. [Prior evidence](https://github.com/im-tnyx/TK-Money/issues/9#issuecomment-7490224136). This is prior revision evidence, not A9 exact-head CI. GitHub-only session: no local checkout, literal git diff --check, independent review or native runtime testing. A9 candidate validation: verify exact changed paths, relative links and trailing whitespace; read back immutable published SHA. Independent review deferred; required guard failure remains blocking and no bypass authorized.

## Handoff

No ownership transfer, keep PR Draft. A9 review must explicitly approve the applicable FD-10 driver/schema/migration/security design and B1 scope before installation. Cash admission decisions before B2. PR #32 integration completed; applicable native acceptance and separately authorized UI wiring remain pending. Project PENDING_SYNC. Keep canonical issues open and prior A8 acceptance evidence intact. Next: review A9 decision register and authorize bounded B1, not all future slices.

## Reconciliation checkpoint (2026-12-07 IST)

Owner requests PR #31 align with main. See [finance reconciliation evidence](2026-12-07-finance-domain-foundation.md#main-reconciliation-after-pr-32-2026-12-07-ist). No new A9 contract or executable change. Prior 1093/1093 tests and pending protected workflow integrity gate are retained as historical evidence; fresh integrated CI required. B1 approval remains pending; no driver installation, DDL, Save enablement or posting. Preserve Issue #9 Blocked, #8/#10 Backlog as last recorded, Project direct sync and local checkout PENDING_SYNC.
