# Currency Settings — post-merge acceptance follow-up

| Field | Value |
| --- | --- |
| Status | Delivered; detailed device acceptance open; Project read reconciliation verified by owner CLI |
| Objective | Preserve unresolved acceptance for the merged Currency Settings delivery; no new implementation |
| Implementation owner | Unassigned for new implementation; repository owner supplies device evidence |
| Coordinating owner | Repository owner |
| Approval evidence | Owner authorized PR #22 squash merge and on 2026-12-07 requested post-merge archive reconciliation only |
| Delivered SHA | `f2c4247441f05cd25581ffbcb60a9053c6930391` |
| PR / tracker | [PR #22 (merged)](https://github.com/im-tnyx/TK-Money/pull/22), [Issue #21 (open)](https://github.com/im-tnyx/TK-Money/issues/21) |
| Project status / metadata | Owner CLI snapshot: In Review, canonical item PVTI_lAHOEDS0mc4BuGYZzhOs2b0; other planning fields not returned |
| Project sync | OWNER_CLI_VERIFIED (received 2026-12-11 IST): observed In Review -> intended In Review, no field mutation needed; preserve existing metadata |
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

Owner-supplied authenticated PowerShell read-back received 2026-12-11 IST: `gh project item-list 3 --owner im-tnyx --limit 100 --format json`. Parsed complete JSON: 17 items, totalCount 17, 17 distinct item IDs and content URLs, all im-tnyx/TK-Money. Capture timestamp is not printed in the transcript; date is the receipt date, not a fabricated API timestamp. This is owner-side CLI evidence, not a direct connector Project read or a post-write read-back. [Issue #21](https://github.com/im-tnyx/TK-Money/issues/21) item `PVTI_lAHOEDS0mc4BuGYZzhOs2b0` appears exactly once, observed In Review, intended In Review. OWNER_CLI_VERIFIED, no write needed. Other planning fields are not returned; preserve them. Issue remains OPEN for detailed native/device/recovery acceptance. The connector still cannot write Project fields. No Project update, creation, removal, issue closure, metadata reassignment or permission/automation change was performed. Re-read the same exact item before any separately authorized Status-only correction and verify the resulting field afterwards. Unreturned fields are unknown, not assumed empty. Local sync PENDING_SYNC. Earlier unavailable read checkpoint retained in [previous revision](https://github.com/im-tnyx/TK-Money/blob/d1dcf07d32e8d9d2c88d9bf942b2e3f118e946ea/.ai/tasks/2026-12-05-currency-settings.md). See [coordination checkpoint](../current.md#project-3-reconciliation-checkpoint).
