# Currency Settings — post-merge acceptance follow-up

| Field | Value |
| --- | --- |
| Status | Delivered; detailed device acceptance and Project reconciliation pending (open) |
| Objective | Preserve unresolved acceptance for the merged Currency Settings delivery; no new implementation |
| Implementation owner | Unassigned for new implementation; repository owner supplies device evidence |
| Coordinating owner | Repository owner |
| Approval evidence | Owner authorized PR #22 squash merge and on 2026-12-07 requested post-merge archive reconciliation only |
| Delivered SHA | `f2c4247441f05cd25581ffbcb60a9053c6930391` |
| PR / tracker | [PR #22 (merged)](https://github.com/im-tnyx/TK-Money/pull/22), [Issue #21 (open)](https://github.com/im-tnyx/TK-Money/issues/21) |
| Project status / metadata | Historical authenticated In Review, verified in Issue #21 and subsequent Issue #28/#9 board checkpoints; actual current item/status unavailable |
| Project sync | PENDING_SYNC (2026-12-10T18:45:41Z (2026-12-11 IST)): intended retain In Review; no live read/write/read-back or duplicate; preserve all metadata |
| Local sync | PENDING_SYNC: connector-only, local worktree unavailable |

## Required context

- [Archived delivery and full historical brief](../archive/2026/2026-12-05-currency-settings.md), [Currency contract](../../docs/architecture/CURRENCY-PREFERENCES.md), [AGENTS.md](../../AGENTS.md), [post-merge guide](../../.github/POST-MERGE-SYNC.md), [Expo follow-up](2026-11-29-expo-validation-follow-up.md).
- Current source after PR #29 supersedes the historical three-Sub/new-add and swipe behavior: verify the actual checked-in cap, legacy preservation, configured-currency exclusion and direct swipe removal rules; do not implement old checkpoints.

## Remaining acceptance

- Record actual Android/iOS device, OS, Expo Go version, tested SHA, viewport and relevant settings for Main/Sub/Detail routes, navigation, theme/material, text scaling, RTL and accessibility.
- Verify persistence/restart, failed read/write recovery, atomic Main/Sub collision behavior, independent display preferences, and legacy-record handling using synthetic data only; do not manipulate real user records.
- Verify current Sub Currency swipe/direct delete, cancellation and failed-write recovery, and public reference quote online/offline/loading/error/cache behavior without financial conversion or new traffic policy. Apply only currently approved rules.
- Owner reported mobile testing complete; retain that report separately from NOT_RUN platform/scenario evidence. Main CI and Projects-card publication succeeded; actual device reopen, installed APK/IPA and OTA are separate.
- Keep any further code corrections separately scoped. No SQLite, ledger, FX policy, dependency, credential or release change authorized.

## Validation and handoff

PR #22 exact reviewed tree and merged main were verified; merged-main 291 mobile tests + 519 fixtures, both bundles, attribution audit and Expo Go card passed. See the archive for exact run links and historical evidence. No independent new native execution. Collect the remaining applicable evidence or an explicit owner disposition; re-read canonical Project #3 item when access is available, preserve other fields, then request separate issue-closure authorization if acceptance is complete. Do not mark Done or close this task on merge alone.

## Project #3 sync checkpoint

2026-12-10T18:45:41Z (2026-12-11 IST): [Issue #21](https://github.com/im-tnyx/TK-Money/issues/21) remains OPEN; PR #22 delivery and owner-reported acceptance retained. Recorded board read-back in Issue #21 on 2026-12-07 and subsequent Issue #28/#9 reconciliation verified In Review. This historical evidence supersedes earlier denied/unknown transitions for that checkpoint, but not the need for a fresh read. PENDING_SYNC for fresh Project read/write: GitHub connection exposes no Project item operations; connected browser tab inventory has no Project board open. No live membership/Status read, attempted field mutation or read-back; no inferred permissions or duplicate items. Intended Status In Review; actual current fields unknown. No closure, reassignment or new implementation. Collect detailed device/recovery evidence and owner-side board read-back before any separately authorized completion. See [coordination checkpoint](../current.md#project-3-reconciliation-checkpoint).
