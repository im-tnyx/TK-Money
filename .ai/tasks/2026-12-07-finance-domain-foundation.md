# Finance domain foundation — A1 contract proposal

| Field | Value |
| --- | --- |
| Status | In progress — A1 design prepared; financial implementation blocked pending owner decisions and review |
| Objective | Prepare a reviewable Finance Domain contract for ledger-first accounts, before SQLite and real Account Save |
| Implementation owner | ChatGPT, GitHub-connected session, sole writer for A1 |
| Coordinating owner | Repository owner |
| Approval evidence | Owner "go next" after the explicit A1 plan; [scope record](https://github.com/im-tnyx/TK-Money/issues/9#issuecomment-7485845787). Design only; no new finance policy or implementation approval. |
| Branch / base SHA | `feat/finance-domain-foundation` / `0d8052f5e7d133af1ffa0c32f56a2cefd9e9d7ab` |
| Last implementation commit | No executable implementation; A1 candidate head in linked PR |
| PR | Draft PR linked in canonical Issue #9 after publication |
| Tracking Issue / Project item | [Issue #9](https://github.com/im-tnyx/TK-Money/issues/9); [Project #3](https://github.com/users/im-tnyx/projects/3), actual item unavailable |
| Project status / metadata | Actual live status unknown. Issue planning metadata P0 / Transactions / Task / v0.2.0 retained; no board/assignee changes. |
| Project sync | PENDING_SYNC at 2026-12-07T14:52:07Z; canonical item inaccessible in connector, intended In Progress for assigned design, Blocked for implementation if required approvals missing; preserve all other fields. |

## Required context

- [AGENTS.md](../../AGENTS.md), [finance rules](../core/finance.md), [foundation boundaries](../../docs/architecture/FOUNDATION.md), [currency policy](../../docs/architecture/CURRENCY-PREFERENCES.md), [Project tracking](../../.github/PROJECTS.md), [review guide](../../.github/REVIEW_GUIDE.md).
- [Proposed Finance Domain contract](../../docs/architecture/FINANCE-DOMAIN.md), canonical #9; related [#8 SQLite](https://github.com/im-tnyx/TK-Money/issues/8), [#10 Accounts](https://github.com/im-tnyx/TK-Money/issues/10), [#11 Transactions](https://github.com/im-tnyx/TK-Money/issues/11) and [#12 Transfers](https://github.com/im-tnyx/TK-Money/issues/12).
- Current main includes PR #30 archive reconciliation with all exact-main checks passed (mobile 487, attribution fixtures 519, Android/iOS bundles, audit and Projects-card publication). No current domain or SQLite implementation; existing display catalog and Account Setup drafts are presentation-only; Save stays disabled. Existing source is authoritative for delivered UI.
- PR #26 is separate, open/Blocked at `96b0c70ba19606b860fb6c61c09563ab11ef367b`, integrated with this base. No takeover, protected workflow change or production dispatch. Preserve [Currency acceptance](2026-12-05-currency-settings.md), [Account Setup acceptance](2026-12-06-account-setup-foundation.md) and [Expo follow-up](2026-11-29-expo-validation-follow-up.md).

## Scope and decisions

A1 allowed write paths: this task, `.ai/current.md`, `docs/architecture/FINANCE-DOMAIN.md` only. No code, dependency, lockfile, workflow, database, preference migration, UI, account persistence, cloud/auth or FX posting. Use the existing issue rather than a duplicate. Branch from exact main; no force, main write, merge, issue closure or branch deletion.

The contract distinguishes existing finance requirements from proposed FD-01–FD-10. Document money representation/parser/overflow, account classification, ledger/event identities, date and signs, opening balance, transfers, immutable reversals, idempotency, storage boundary and deterministic fixtures. Explicitly retain pending limits, Default Cash, card/loan/investment semantics, custom group mapping, negative balances, archive/deletion, date/rounding and SQLite recovery decisions.

Acceptance for A1: proposed decisions traceable and reviewable; all outstanding decisions marked pending; no executable change; relative links valid; immutable Git diff limited to allowed paths; current-task pointer refers to active contract and next approval, not a stale merge command. Issue #9's implementation/test acceptance is not met by A1.

## Validation and review

Verified baseline `0d8052f5e7d133af1ffa0c32f56a2cefd9e9d7ab`, exact tree `72a899f82af9d7ababaf07f53ccae842cde07696`, all four post-merge check contexts success. Reviewed existing source and approved folder plan and finance constraints. GitHub-only; local worktree, literal git diff --check and device execution unavailable. Check added/changed whitespace, relative file targets and candidate tree before publishing. Fresh exact-head CI and genuine attribution/integrity checks required before merge consideration; existing checks do not execute proposed domain fixtures. Independent review pending (no formal approval inferred).

After A1 approval, execute A2–A8 in approved bounded slices on this branch; update evidence and run domain tests explicitly plus existing CI. Existing test globs do not cover a future tests/domain directory; obtain separate authorization for any necessary protected workflow integration. Do not claim new tests ran until actual logs verify them. #8 database and #10 Account Save require later scoped authorization and applicable contracts.

## Handoff

Next action: review the proposed FD-01–FD-10 register with owner; obtain explicit applicable finance contract decisions and A2 implementation scope. Retain unapproved decisions as open and do not enable financial Save or install SQLite. Issue #9 remains open; Project #3 PENDING_SYNC; separate merge authorization required.
