# Mobile QA Build — current coordination handoff

| Field | Value |
| --- | --- |
| Status | Android dual-ABI ephemeral and persistent build/signing foundations DELIVERED; remaining device/versioning/upgrade/platform acceptance OPEN |
| Objective | Preserve verified manual Android build contract and route remaining acceptance without replaying old repair milestones |
| Implementation owner | No new build or versioning assignment; current maintenance is documentation only |
| Coordinating owner | Repository owner |
| Approval | Owner-directed PR #36 evidence separation; no further signing activation, build dispatch, versioning implementation, release or merge |
| Delivered candidate | [PR #35](https://github.com/im-tnyx/TK-Money/pull/35) HEAD `441e1c1437945a6d7ea256499d64d052c0061a5e`; squash `6c855788e280bc59ebf131509cd1788fc3393d8c` |
| Canonical tracker | [PR #33](https://github.com/im-tnyx/TK-Money/pull/33), existing Project item `PVTI_lAHOEDS0mc4BuGYZzhQGMuA`; related #7/#8/#9/#28 are non-closing references |
| Sync | OWNER_CLI_VERIFIED membership and earlier Blocked; owner subsequently reported In Review, post-change read-back PENDING_SYNC. No duplicate, local sync PENDING_SYNC. |

## Required context

Read [root instructions](../../../AGENTS.md), [workflow](../../core/workflow.md), [operator contract](../../../docs/MOBILE-QA-BUILD.md), and this handoff. Read the [full historical QA record](../../evidence/2026/2026-12-09-mobile-qa-build.md) only for specific receipt or policy evidence. The old repair checkpoints are not current tasks.

## Verified delivery at recorded revisions

PRs [#33](https://github.com/im-tnyx/TK-Money/pull/33), [#34](https://github.com/im-tnyx/TK-Money/pull/34) and [#35](https://github.com/im-tnyx/TK-Money/pull/35) are merged; candidate and reviewed main tree match for #35. [Candidate native run](https://github.com/im-tnyx/TK-Money/actions/runs/48566714853) and [main manual ephemeral run](https://github.com/im-tnyx/TK-Money/actions/runs/48590973655) passed, with owner-local artifact/digest/signature verification. One separately authorized [persistent-test run](https://github.com/im-tnyx/TK-Money/actions/runs/48604311976) passed, including protected transport/signing, final native/payload checks and owner-local signature verification. Owner reports persistent APK worked on physical Android and emulator; not an independently witnessed complete matrix. Full public artifact receipts, hashes and test limits remain in the [original record](https://github.com/im-tnyx/TK-Money/blob/36aa9ff9488e1f596d8fc463d359bad91284455f/.ai/tasks/2026-12-09-mobile-qa-build.md#current-delivery-reconciliation-and-next-action-2026-12-10-ist).

The verified artifacts are one com.tanik / Tanik debug APK, arm64-v8a and x86_64, versionName 0.1.0, versionCode 1, synthetic-only, QA OTA disabled, allowBackup=false. Static ELF alignment is not actual 16 KiB device acceptance. Original build-time deviceAccepted=false remains immutable; runtime attestations belong to separate evidence. Normal pushes/merges do not compile an APK; preserve manual dispatch and separate exact-checkpoint native candidate policy.

## Open acceptance

| Gate | Current disposition |
| --- | --- |
| Signing reset | PENDING_CONFIRMATION: owner must verify `MOBILE_SIGNING_ENABLED=false` after the controlled test. Live value unavailable; no new activation or Environment/key mutation. |
| QA5c detailed Android and preview regressions | OPEN: exact binary/device/OS/ABI, navigation/offline/cold launch, actual 16 KiB device, EAS/Expo Go/Codespaces regression. Candidate and main runtime receipts differ; do not promote general owner acceptance to full matrix. |
| PS3 | OPEN: separately authorize and implement monotonic QA versionCode, preserve EAS/Expo Go/production. |
| PS4 | NOT RUN: actual higher-version in-place update with verified same persistent certificate; never uninstall/reset to simulate upgrade. Preserve synthetic baseline while available. |
| Financial persistence | OPEN: D04.9/D04.10 synthetic development delivered (PR #40/#43); prior QA artifact predates D03. Detailed persistence, upgrade, Expo Go and native QA acceptance remain separate. No real-data test or passing persistence claim. See [Account handoff](account-persistence.md). |
| QA6/QA7/QA8 | iOS, all-platform orchestration, release: planned, separately approved. |
| QA9/QA10 | Integrated acceptance and secure finance/native activation remain separate. |
| QA8d/PS5 | Documentation reconciliation in PR #36; exact-head review and checks remain open. |
| QA8e/QA8f | Local synchronization and PR #33 Project status post-change read-back PENDING_SYNC. Do not repeat owner-reported transition or mark Done. |

## Handoff

Next safe action: confirm signing reset (owner verification, not an agent change) and obtain separately authorized PS3/PS4 work after applicable acceptance planning. Keep Android foundation delivered but this follow-up open. No signing activation, new APK dispatch, production release, finance activation, issue closure or merge here. No local checkout, executable/device validation or independent review in this documentation slice. [Project guide](../../../.github/PROJECTS.md) and [post-merge sync](../../../.github/POST-MERGE-SYNC.md) still apply.
