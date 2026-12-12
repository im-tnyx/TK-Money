# D1 — Payment Reminders and Expo Go runtime correction

| Field | Value |
| --- | --- |
| Status | In progress; owner merge checkpoint required |
| Objective | Correct SDK 58 admission before integrating the frozen reminder modules with additive V11 and guarded live integration |
| Implementation owner | Codex, single writer |
| Coordinating owner | Repository owner |
| Approval evidence | Owner's combined D1 instruction in this session, including explicit V11 migration and guarded live integration authorization |
| Branch / base SHA | `feat/payment-reminders` / `aabb7d4816c165476673d498b1aad77c4d67bd3d`, remote verified 2026-12-12 UTC |
| Source | `20428930fd8c8161a150db8ca1838a23587fa453`; 19 D1 paths from frozen PR #31 ownership manifest |
| PR | Pending, exactly one combined PR; PR #31 remains integration reference |
| Tracking Issue / Project item | [Issue #9](https://github.com/im-tnyx/TK-Money/issues/9), `PVTI_lAHOEDS0mc4BuGYZzhNcJdY` |
| Project status / metadata | Open / Blocked; P0, Transactions, Task, Sprint 1 preserved |
| Project sync | VERIFIED read-only 2026-12-12 UTC; maintain Blocked for acceptance/security gates, no duplicate item |

## Required context

Root AGENTS.md, finance rules, current pointer, Project and review guides, D04.10 brief, Account V10 integration/preflight and immutable delivery manifest. User authority supersedes the stale current pointer's D04.10 work. Remote main matches expected main; clean original checkout on `work` at 0346e70 was behind main. Only the authorized delivery branch was created. No nested AGENTS.md.

## Scope and decisions

Complete D1.0 before reminder integration. Preserve Default Cash atomic provisioning, six-group V10 behavior, scoped reserved filename, existing data/refinements and production restrictions. Extract only the 19 D1 paths, reconstruct the nine mixed Wallet reminder cases per the existing preflight recipe, review notification dependency and provide an additive V11 migration and guarded live owner integration. Unsupported capabilities must fail independently of Account startup. Local notifications only; no push registration, tokens, server or financial automation.

No bulk PR #31 merge, extra branch/PR, APK, protected workflow change, database reset, production activation, D2 or D05. Stop before merge. Only after explicit owner merge authorization: squash and verify exactly one new GitHub-signed Verified main commit, then exact-main automatic Projects-card publication. Physical Android/iOS Account, fresh Default Cash, V10 preservation, six-group Save/restart and applicable reminders remain pending until actually tested.

## D1.0 evidence

Inspected locked expo-constants 58.0.16 and expo-sqlite 58.0.19; Expo native contracts at 7f21e49013b23d006ea1eb12170ebf475c374942: ConstantsBinding.kt, EXConstantsBinding.m, EXReactAppManager.mm, EXKernelAppRecord.m, ExperienceKey.kt and ScopedContext.kt; manifest runtime declaration. `Constants.expoRuntimeVersion` is native client metadata; loaded `Constants.manifest2.runtimeVersion` is the update contract. Require exact `exposdk:58.0.0`. Both native platforms supply storeClient/expo ownership. iOS scoped directory uses raw scopeKey; Android uses Java URLEncoder (encodes !~'(), unlike encodeURIComponent). Corrected Android encoding and rejected malformed Unicode before encoding. Focused 6/6 admission cases passed before reminder extraction; TypeScript pending completion. No provisioning or historical SQL changed.

## Validation and review

Node 24.22.3/npm 11.19.1. `npm ci --ignore-scripts --no-audit --no-fund --cache /workspace/work/npm-cache` passed (564 packages), no dependency changes at D1.0. First install failed because default npm cache was unwritable; retry used workspace cache. First typecheck included downloaded intermediate TS under repository work/; moved intermediates outside source tree and reran. Full suites, exports, advisory review and exact-head GitHub checks pending. Independent review unavailable in this single-agent assignment; self-review and automated feedback will be recorded separately.

Active main rules: required Commit attribution guard and Attribution guard integrity (App 5032971); signatures, CODEOWNERS, resolved threads, squash only. No bypass authorized.

## Handoff

Continue integration and validation on this branch; one PR with title `feat(reminders): integrate payment reminders and correct Expo Go account runtime`. Keep native acceptance, security disposition and explicit merge authorization pending.
