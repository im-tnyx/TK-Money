# Finance domain foundation — A2 Money candidate

| Field | Value |
| --- | --- |
| Status | In progress — A2 candidate prepared; exact-head checks and review pending; A3 and financial posting blocked pending decisions |
| Objective | Deliver bounded, independently testable Money rules before account models, SQLite or real Account Save |
| Implementation owner | ChatGPT, GitHub-connected session, sole writer for A1/A2; no ownership transfer |
| Coordinating owner | Repository owner |
| Approval evidence | Owner "go next" after the explicit A1 plan; [scope record](https://github.com/im-tnyx/TK-Money/issues/9#issuecomment-7485845787). A1 design only. Later owner Go after audit authorizes FD-01/02 and A2 only; [A2 scope record](https://github.com/im-tnyx/TK-Money/issues/9#issuecomment-7488241228). |
| Branch / base SHA | `feat/finance-domain-foundation` / `0d8052f5e7d133af1ffa0c32f56a2cefd9e9d7ab` |
| Last implementation commit | A1 baseline `8113e2c7007d67b4f7f598306733bb45b70bf957`; A2 candidate in [PR #31](https://github.com/im-tnyx/TK-Money/pull/31), exact new head recorded in Issue #9 after publication |
| PR | [Draft PR #31](https://github.com/im-tnyx/TK-Money/pull/31) |
| Tracking Issue / Project item | [Issue #9](https://github.com/im-tnyx/TK-Money/issues/9); [Project #3](https://github.com/users/im-tnyx/projects/3), actual item unavailable |
| Project status / metadata | Last verified checkpoint in [Issue #9](https://github.com/im-tnyx/TK-Money/issues/9): In Progress, P0 / Transactions / Task / Sprint 1 (Dec 01–14), v0.2.0 direction. Current direct board read unavailable; no board/assignee changes. |
| Project sync | Prior PENDING_SYNC superseded by Issue #9's recorded live verification. Current A2 reconciliation (2026-12-07 IST) PENDING_SYNC for fresh direct read; intended In Progress -> In Progress for bounded A2; no board write or duplicate; preserve fields. |

## Required context

- [AGENTS.md](../../AGENTS.md), [finance rules](../core/finance.md), [foundation boundaries](../../docs/architecture/FOUNDATION.md), [currency policy](../../docs/architecture/CURRENCY-PREFERENCES.md), [Project tracking](../../.github/PROJECTS.md), [review guide](../../.github/REVIEW_GUIDE.md).
- [Proposed Finance Domain contract](../../docs/architecture/FINANCE-DOMAIN.md), canonical #9; related [#8 SQLite](https://github.com/im-tnyx/TK-Money/issues/8), [#10 Accounts](https://github.com/im-tnyx/TK-Money/issues/10), [#11 Transactions](https://github.com/im-tnyx/TK-Money/issues/11) and [#12 Transfers](https://github.com/im-tnyx/TK-Money/issues/12).
- Current main includes PR #30 archive reconciliation with all exact-main checks passed (mobile 487, attribution fixtures 519, Android/iOS bundles, audit and Projects-card publication). Main has no finance domain or SQLite implementation; existing display catalog and Account Setup drafts are presentation-only; Save stays disabled on main and A2. Existing source is authoritative for delivered UI.
- PR #26 is separate, open/Blocked at `96b0c70ba19606b860fb6c61c09563ab11ef367b`, integrated with this base. No takeover, protected workflow change or production dispatch. Preserve [Currency acceptance](2026-12-05-currency-settings.md), [Account Setup acceptance](2026-12-06-account-setup-foundation.md) and [Expo follow-up](2026-11-29-expo-validation-follow-up.md).

## Scope and decisions

Historical A1 allowed write paths: this task, `.ai/current.md`, `docs/architecture/FINANCE-DOMAIN.md` only. A2 extends these to `src/domain/money/{currency,money,parser,arithmetic}.ts`, `tests/domain/money.test.ts`, and `package.json` (test script only). No dependency, lockfile, protected workflow, database, preference migration, UI, account persistence, cloud/auth or FX posting. Use the existing issue rather than a duplicate. Branch from exact main; no force, main write, merge, issue closure or branch deletion.

The contract distinguishes approved FD-01/02 from pending FD-03–FD-10. Document money representation/parser/overflow, account classification, ledger/event identities, date and signs, opening balance, transfers, immutable reversals, idempotency, storage boundary and deterministic fixtures. Explicitly retain pending limits, Default Cash, card/loan/investment semantics, custom group mapping, negative balances, archive/deletion, date/rounding and SQLite recovery decisions.

Acceptance for A1: proposed decisions traceable and reviewable; all outstanding decisions marked pending; no executable change; relative links valid; immutable Git diff limited to allowed paths; current-task pointer refers to active contract and next approval, not a stale merge command. Issue #9's implementation/test acceptance is not met by A1.

## Validation and review

Verified baseline `0d8052f5e7d133af1ffa0c32f56a2cefd9e9d7ab`, exact tree `72a899f82af9d7ababaf07f53ccae842cde07696`, all four post-merge check contexts success. Reviewed existing source and approved folder plan and finance constraints. GitHub-only; local worktree, literal git diff --check and device execution unavailable. Check added/changed whitespace, relative file targets and candidate tree before publishing. Fresh exact-head CI and genuine attribution/integrity checks required before merge consideration; existing checks do not execute proposed domain fixtures. Independent review pending (no formal approval inferred).

### A2 scope, acceptance and evidence

- A2 approves INR/USD/EUR/GBP with exponent 2; safe signed integer minor units; strict ASCII decimal parsing without rounding; explicit signed input; zero normalization; exact checked arithmetic. No narrower business limit or future rounding policy adopted.
- Four pure TypeScript modules, no runtime imports outside the domain; runtime validation and immutable Money; exact `bigint` intermediate arithmetic with final safe-number range check. Existing display catalog stays unchanged. Add dedicated `npm run test:domain` without modifying protected CI.
- A1 exact head `8113e2c7007d67b4f7f598306733bb45b70bf957`: verified both required App 5032971 check runs success directly, mobile and fixture checks success, main publisher skipped. Active main rulesets `28285552` and `28328823` require the two App checks; no change made. Prior board observation reconciled above.
- A2 isolated local strict TypeScript 5.8.3 compilation targeting ES2022 and Node 22.16.0 test run: 11/11 passing (registry, parsing, negative zero, safe boundaries, mixed currencies, arithmetic and exact sum). The five Git blob hashes match the tested source byte-for-byte. Not a full local repo checkout or declared Node 24/TypeScript 6/tsx run; full exact-head CI, direct dedicated command with declared toolchain, and device checks not claimed. The existing CI scripts do not invoke the new domain command; separate authorization needed for protected integration before merge.
- Previous design review findings: idempotency, reversal and date/balance policy are now explicit deferred gates; they are not resolved product policy. CI coverage remains open; tracking drift reconciled with known evidence. No formal or independent review of A2 yet.
- A2 acceptance: supported registry, parser, validation, checked addition/subtraction/sum and synthetic tests; no UI, persistence, account model or workflow changes. Execute A3–A8 only in separately approved bounded slices. #8 database and #10 Account Save require later scoped authorization and applicable contracts.

## Handoff

Next action: verify exact A2 head and request independent focused Money review. Record new CI and App guard conclusions, retain dedicated declared-toolchain and CI-integration gap. Obtain FD-03/09 decisions and separate A3 scope before account implementation. Issue #9 remains open; PR #31 remains Draft; Project #3 fresh direct read PENDING_SYNC. No financial Save, SQLite or merge authorization.
