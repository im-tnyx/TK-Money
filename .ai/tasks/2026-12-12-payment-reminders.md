# D1 — Payment Reminders and Expo Go runtime correction

| Field | Value |
| --- | --- |
| Status | Owner-requested continued self-review corrected and locally validated; revised-head hosted checks pending; keep Draft and unmerged |
| Objective | Correct SDK 58 admission before integrating the frozen reminder modules with additive V11 and guarded live integration |
| Implementation owner | Codex, single writer |
| Coordinating owner | Repository owner |
| Approval evidence | Owner's combined D1 instruction in this session, including explicit V11 migration and guarded live integration authorization |
| Branch / base SHA | `feat/payment-reminders` / `aabb7d4816c165476673d498b1aad77c4d67bd3d`, remote verified 2026-12-12 UTC |
| Source | `20428930fd8c8161a150db8ca1838a23587fa453`; 19 D1 paths from frozen PR #31 ownership manifest |
| PR | [Draft PR #46](https://github.com/im-tnyx/TK-Money/pull/46), exactly one combined PR; PR #31 remains integration reference |
| Last implementation commit | Initial `7fa53b1492704593ad0ef01032e3a720412b29d3`; continued review corrections follow baseline `b903afee9e810d4eececf141b76a85261eecc804` on the same branch. Exact revised head/checks are in PR #46 metadata. |
| Tracking Issue / Project item | [Issue #9](https://github.com/im-tnyx/TK-Money/issues/9), `PVTI_lAHOEDS0mc4BuGYZzhNcJdY` |
| Project status / metadata | Open / Blocked; P0, Transactions, Task, Sprint 1 preserved |
| Project sync | VERIFIED read-only 2026-12-12 UTC; maintain Blocked for acceptance/security gates, no duplicate item |

## Required context

Root AGENTS.md, finance rules, current pointer, Project and review guides, D04.10 brief, Account V10 integration/preflight and immutable delivery manifest. User authority supersedes the stale current pointer's D04.10 work. Remote main matches expected main; clean original checkout on `work` at 0346e70 was behind main. Only the authorized delivery branch was created. No nested AGENTS.md.

## Scope and decisions

Complete D1.0 before reminder integration. Preserve Default Cash atomic provisioning, six-group V10 behavior, scoped reserved filename, existing data/refinements and production restrictions. Extract only the 19 D1 paths, reconstruct the nine mixed Wallet reminder cases per the existing preflight recipe, review notification dependency and provide an additive V11 migration and guarded live owner integration. Unsupported capabilities must fail independently of Account startup. Local notifications only; no push registration, tokens, server or financial automation.

No bulk PR #31 merge, extra branch/PR, APK, protected workflow change, database reset, production activation, D2 or D05. Stop before merge. Only after explicit owner merge authorization: squash and verify exactly one new GitHub-signed Verified main commit, then exact-main automatic Projects-card publication. Physical Android/iOS Account, fresh Default Cash, V10 preservation, six-group Save/restart and applicable reminders remain pending until actually tested.

## D1.0 evidence

Inspected locked expo-constants 58.0.16 and expo-sqlite 58.0.19; Expo native contracts at 7f21e49013b23d006ea1eb12170ebf475c374942: ConstantsBinding.kt, EXConstantsBinding.m, EXReactAppManager.mm, EXKernelAppRecord.m, ExperienceKey.kt and ScopedContext.kt; manifest runtime declaration. `Constants.expoRuntimeVersion` is native client metadata; loaded `Constants.manifest2.runtimeVersion` is the update contract. Require exact `exposdk:58.0.0`. Both native platforms supply storeClient/expo ownership. iOS scoped directory uses raw scopeKey; Android uses Java URLEncoder (encodes !~'(), unlike encodeURIComponent). Corrected Android encoding and rejected malformed Unicode before encoding. Focused 6/6 admission cases passed before reminder extraction; TypeScript passed before extraction. No provisioning or historical SQL changed.

## Validation and review

Node 24.22.3/npm 11.19.1. `npm ci --ignore-scripts --no-audit --no-fund --cache /workspace/work/npm-cache` passed (564 packages), no dependency changes at D1.0. First install failed because default npm cache was unwritable; retry used workspace cache. First typecheck included downloaded intermediate TS under repository work/; moved intermediates outside source tree and reran. Full suites, exports, advisory review and exact-head GitHub checks pending. Independent review unavailable in this single-agent assignment; self-review and automated feedback will be recorded separately.

Active main rules: required Commit attribution guard and Attribution guard integrity (App 5032971); signatures, CODEOWNERS, resolved threads, squash only. No bypass authorized.

## Handoff

Continue integration and validation on this branch; one PR with title `feat(reminders): integrate payment reminders and correct Expo Go account runtime`. Keep native acceptance, security disposition and explicit merge authorization pending.

## D1 integration and review receipt

All 19 D1-owned paths were initially extracted with exact frozen blob verification. Fifteen remain exact. Reconciled paths: `shared-account-reminder-target.ts` adds full V10 financial history on actual V11; `payment-reminder-schema.ts` documents its reserved V11 owner; `native-payment-reminder-scheduler.ts` adds independently checked native capability admission and issued Expo Go preview permits; its test adds those admission regressions. The mixed Wallet companion is exactly reconstructed from original lines 1–99 and 301–495, blob `9d0dee9a961f7ff270f7e448dc1478b4440c598c`; all nine original cases retained. No D2/D05 source or protected workflow copied. Source manifest remains on PR #31.

The existing exclusive owner now verifies idle exact V10, performs additive V11 and retains the V10 financial contract under an exact transaction-scoped V11 capability. Every schema object and actual version remain visible; no PRAGMA spoofing or extra connection. Pending V10 recovery stays accessible before upgrade; cold restart after explicit recovery admits V11. New-file Default Cash still commits atomically through unchanged V10 provisioning before V11. Existing V10 is not backfilled. Existing exact V10 entrypoints reject V11.

The existing Card reminder sheet now loads preferences, saves revision-bound commands, retains uncertain commands for retry/reload, offers separate permission and scheduling actions, and disables rules with an explicitly saved empty list. Actual startup settlement and foreground reconcile only configured Cards; no implicit permission or opt-in. Three-month horizon, conservative 60 pending budget, device timezone/DST checks, one-shot Android best-effort and iOS UTC calendar triggers. One owner excludes financial writers/editors/recovery/close during reminder operations. Missing/partial SDK capabilities, native construction/import failure and preference corruption fail independently of Account Runtime.

See [Payment Reminders contract](../../docs/architecture/PAYMENT-REMINDERS.md) for data, rollback, scheduling, platform and privacy boundaries. No remote notification/token/server path or financial posting is activated. Notification content is generic; OS metadata includes the synthetic account/occurrence identity and trigger. Expo Go inventory capacity is not proof of total host capacity across other experiences. Existing APKs can lack local notification modules; no APK build is included.

Self-review performed on the integrated diff: migration/version/object admission, both pending lanes, current due-day evidence, six-group history and Save, unknown SQLite/native responses, lifecycle exclusion, native lazy-load graph, permission separation, generic content, foreground horizon and production restrictions. Added tests cover twelve V11 scenarios including six-group creation/reopen, Bank rename/payment-mode add, Cash rename/zero archive, fresh provisioning, unchanged existing V10, both V10 recovery phases, DDL rollback, unknown native capability and corrupted preferences. Independent review remains unavailable in this single-agent assignment; no formal GitHub approval or merge authority inferred.

Validation inventory: 66 Data files / 1014 cases = 917 main + 2 runtime admission + 81 frozen D1 + 12 V11 + 2 native capability/permit cases. Bridge inventory and bounded timeout reconciled (300s child / 330s outer; initial concurrent export/Data run took 230.5s). Domain 31 files / 291 cases; Theme 316. The existing startup/provider source assertions were reconciled to retain inert selection, automatic startup, cleanup and fail-closed contracts while requiring the new reminder facade.

Locked install in an isolated directory passed (569 packages); package/lock inputs read back unchanged. Exactly five added entries: expo-notifications 58.1.11, expo-application 58.1.2, abort-controller 3.0.0, event-target-shim 5.0.1 and badgin 1.2.3. All existing non-root lock entries unchanged; Expo 58.1.3, SQLite 58.0.19, React/RN/toolchain retained. Full and production-only audits: six moderate, zero high/critical; entire advisory inventory identical to main (including newly published css-what/minimatch advisories). No forced remediation or inherited risk acceptance. This PR needs its own owner security disposition.

Online Expo compatibility initially failed because api.expo.dev is blocked by this Cloud environment's network policy. Offline locked SDK compatibility passed; exact-head hosted online check pending. Normal and SDK-preview Android/iOS JS exports and read-only publication --check passed. No card was published from this branch. Final normal export rerun after provider lifecycle changes passed. TypeScript passed. Attribution fixtures 501/501 and integrity fixtures 18/18 passed.

Full Preview run executed Data 1014/1014 and Domain 291/291, but reported three credential-free APK fixture failures because inherited GitHub credentials were present, one stale provider source assertion, and one JDK17-only skip under default JDK21. The stale assertion was corrected without changing application behavior. All four affected tests passed in a credential-free focused rerun. Final credential-free rerun with isolated checksum-verified Temurin OpenJDK 17.0.17+10 passed Preview 566/566, zero failures/cancellations/skips/todo, including Data 1014/1014 and Domain 291/291. These are synthetic signing fixtures, not an APK build or physical acceptance.

Next: finalize exact-head hosted evidence and open only the combined PR; stop at owner merge checkpoint. Preserve Issue #9 Open/Blocked and Project metadata. Native physical acceptance, unsupported notifications, independent review, PR-specific risk disposition and owner merge authorization remain pending.

Final self-review also corrected scheduling-only feedback so unconfigured preferences are never described as saved, and guarded retained uncertain commands against stale row-edit callbacks. TypeScript and normal/preview exports were rerun after that hook refinement. Both normal and SDK-preview Android/iOS exports passed on the final application tree, as did the final 23/23 focused Detail/provider source checks and publication preflight. Hosted online compatibility/checks remain pending. Local full Preview covers the final storage/platform contracts; exact-head hosted CI must validate the final complete tree. No protected files changed.

## Published owner checkpoint

[Draft PR #46](https://github.com/im-tnyx/TK-Money/pull/46) was opened with the exact requested title on the only delivery branch. Implementation head `7fa53b1492704593ad0ef01032e3a720412b29d3`, base `aabb7d4816c165476673d498b1aad77c4d67bd3d`, 48 changed paths. Local commit attribution and protected-path integrity passed against that exact range (the integrity checker requires full SHA arguments). Main was reverified unchanged before publication. Project #3 reread at 2026-12-12 18:27 UTC: canonical Issue #9 remains Blocked, P0/Transactions/Task/Sprint 1 unchanged; VERIFIED read-only, no duplicate item or field mutation. PR is attached to the chat. Required App guards and executable hosted checks are pending; final PR metadata will record their exact head/run evidence. Keep Draft and do not merge. Owner security/review/merge gates and physical acceptance remain open.


## Owner-requested continued review (2026-12-12 UTC)

The owner explicitly chose “Continue review; keep PR #46 unmerged.” This grants no merge authorization, advisory acceptance or independent/formal approval. Reviewed baseline `b903afee9e810d4eececf141b76a85261eecc804`; main remains `aabb7d4816c165476673d498b1aad77c4d67bd3d`; local branch/tree initially clean. GitHub reviews, inline threads and comments were empty. Required guards and executable mobile checks were passing on that baseline. Project canonical Issue #9 reread Open/Blocked with metadata preserved.

Continued self-review confirmed an availability defect: an unsettled local notification load/call kept `reminderBusy` held indefinitely, preventing Account refresh/editor admission. Three deterministic native regressions failed against the baseline (no deadline). Correction bounds native crossings to 15 seconds, or 60 seconds for an explicit OS permission prompt. On timeout the API remains unavailable until a full restart, because an in-flight effect may still commit; it cannot start late effects after a delayed import or replay on a late acknowledgment. Normal import failures still allow later explicit retry. No fabricated permission denial or empty inventory. Two same-owner SQLite integration cases exercise both reconciliation and confirmed preference Save: expiration returns a scheduling retry result, retains the correct stored revision, releases Account refresh/editor actions, and prevents all further native effects without resetting data.

Editor review also confirmed that callbacks from an earlier render could submit old rules under an unchanged preference revision, and refocus during a pending read could drop the replacement load. A narrow focus/display admission gate now invalidates old actions synchronously on edit/claim/completion, retains exclusive pending work across focus changes, and loads only the latest still-active selection afterward. Six behavioral gate regressions cover stale Save, edit-before-render, refocus, blur, rapid replacement and foreign release. UI feedback distinguishes disabled preferences from verified notification cancellation. No financial command, schema, dependency, project identity, platform scope or production admission contract is changed.

Focused validation: 33/33 tests (13 native binding, 14 V11, 6 editor admission), zero skips; TypeScript passed. Full regression/export validation is in progress; final exact tested head and hosted evidence will be recorded in the same PR. Independent review remains unavailable; these findings and corrections are self-review plus executed regressions. Keep the existing PR Draft and unmerged.


The review also reproduced a retained-owner admission defect: an original V11 owner could survive Fast Refresh with its old unbounded scheduler because the startup policy token was unchanged. A new retained-owner regression failed before the correction. The startup policy now distinguishes the bounded implementation (`atomic-default-cash-v1-v11-reminders-bounded-v2`), requires full restart for the old owner and does not open, close, replace, reset or migrate that retained capability. The SQLite filename/schema and public Expo preview marker are unchanged. Final Data inventory is 67 files / 1027 cases (1014 baseline + 4 native deadlines + 2 V11 timeout isolation + 6 editor admission + 1 retained-owner admission).


Final continued-review local results: Data **1027/1027** in 67 files, zero failures/cancellations/skips/todo; focused current native/owner/editor cases **55/55**; Theme **316/316**; Preview **566/566**, zero skips (its Data bridge ran 1026 cases before the final retained-owner case; the final standalone Data run includes all 1027); embedded Domain **291/291**. TypeScript, normal and SDK-preview Android/iOS exports, publication `--check` and `git diff --check` passed after the startup-policy correction. Final application/test changes are limited to these review fixes. No dependency/lockfile, migration SQL, financial storage or protected workflow changed. Earlier advisory/installation evidence remains applicable. Revised-head hosted full CI and required App guards must pass before handoff; exact links/results will be updated in the existing PR body without another source commit. Owner explicitly requires PR #46 remain unmerged, and has not accepted the six advisory findings. No independent/formal review or physical native acceptance is claimed.
