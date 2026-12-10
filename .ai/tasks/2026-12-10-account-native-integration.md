# C8 Native Account Integration (2026-12-10 IST)

| Field | Value |
| --- | --- |
| Status | C8a design recorded; C8b awaits separate owner instruction; native activation blocked |
| Objective | One exclusive version-aware synthetic V10 owner preserving retained history/recovery and existing UI |
| Implementation owner | ChatGPT, C8a documentation only |
| Coordinating owner | Repository owner for shared scope, finance and activation decisions |
| Approval evidence | Owner Go after C7h explicit C8a handoff, then Continue after link-validation interruption |
| Branch / base SHA | feat/finance-domain-foundation / `49a9a336501e12ce9d7d52254a9f0dd17edefe9d` |
| Last implementation commit | C7g application cc2ecc23e6a06623adee303bd573824fab624ff6; C7h audit `49a9a336501e12ce9d7d52254a9f0dd17edefe9d`; ChatGPT |
| PR | [Draft #31](https://github.com/im-tnyx/TK-Money/pull/31) |
| Tracking Issue / Project item | [Issue #9](https://github.com/im-tnyx/TK-Money/issues/9) open; Project #3 canonical item URL unavailable |
| Project status / metadata | Last recorded Blocked; actual live fields not verified |
| Project sync | PENDING_SYNC; preserve existing fields and Blocked reason for unresolved integrity/device gates; item capability unavailable |

## Required context

[Repository rules](../../AGENTS.md), [finance rules](../core/finance.md), [C7h audit](../../docs/architecture/ACCOUNT-GROUP-READINESS.md), [Bank baseline gate](2026-12-09-bank-lifecycle.md), [storage policy](../../docs/architecture/ACCOUNT-STORAGE-RECOVERY.md). Preserve [current.md](../current.md) Bank primary pointer. Current native synthetic owner V3, isolated V5 and V6-V10, blocked production null location. Read actual provider, native opener, migration gates, recovery journals, manager close semantics, shared runtime and current route hooks. No application change.

## Scope and decisions

C8a permitted paths: this brief, [native integration contract](../../docs/architecture/ACCOUNT-NATIVE-INTEGRATION.md), additive [readiness handoff](../../docs/architecture/ACCOUNT-GROUP-READINESS.md). Proposed adjacent guarded checkpoints V0/2 -> V3 -> V4 -> V5 -> V6 -> V7 -> V8 -> V9 -> V10; block retained V1 pending a separate policy decision. Exact old-version recovery; both durable lanes V5+; distinct Continue Upgrade after recovery. One active generation/connection, verify close, retire wrapper to prevent lazy reopen; no next open on uncertainty. Exact V10 runtime owner on existing V10, not migration-only fixture. Proposed same reserved synthetic development file and full process restart only after separate owner approval and exact V3 baseline. Existing UI tokens and geometry unchanged. C8b recovery adapter and C8c composition remain unimplemented. Repeated/backward-clock fresh-intent identity acceptance is an unresolved decision item; do not modify production identity or financial contracts. No application code, native provider, migration SQL, new route, real-data admission, PR #33/APK/Metro changes, branch, merge, history rewrite, protection bypass or issue closure.

## Validation and review

[Exact C7h baseline CI](https://github.com/im-tnyx/TK-Money/actions/runs/48464880100/job/148874239143): locked install, Expo compatibility, TypeScript, theme 265/265, domain 279/279, data 686/686, preview 358/358, Android/iOS bundles PASS (1588/1588). Attribution fixture/commit PASS; integrity/runner FAIL; six moderate warnings. Active rules and exact independent approval not verified in C7h. Remote source self-review only; M01-M09/U01-U03/D01-D07 are proposed acceptance tests, not executed C8 tests. Initial documentation link checker misparsed Expo Router parentheses; use percent-encoded route links and decode targets for validation. New relative links, new whitespace and exact changed-path scope checked before publication. No local checkout or git diff --check; independent review and physical acceptance unavailable. Fresh doc-head checks separate.

## Handoff

C8a design record only. Next C8b isolated version-aware migration/recovery orchestrator and file-backed tests M01-M09; separate next-stage authorization required, no provider activation. Review latest branch, AGENTS and allowed paths again. C8c/C8d/C8e and C2 separate. Issue #9 remains open; Project #3 PENDING_SYNC, actual board update not performed. Preserve current Bank pointer. Agent ChatGPT.
