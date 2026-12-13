# Expo device validation follow-up

| Field | Value |
| --- | --- |
| Status | Blocked — detailed device evidence pending |
| Objective | Retain the unverified device and preference-recovery checks after the accepted Expo delivery was merged |
| Implementation owner | Unassigned for new implementation; repository owner supplies device evidence |
| Coordinating owner | Repository owner |
| Approval evidence | Owner approved PR #3 delivery and then requested archive compliance; this is a tracking handoff, not approval for new device integrations or app behavior |
| Branch / base SHA | Recorded from main `8af594934c0763e379583828a8dc086f35730c3a` |
| Last implementation commit | PR #3 source `a3da8fa51d75e0cd8a65495329c7a0541ff5160e`, merged as `8af594934c0763e379583828a8dc086f35730c3a` |
| PR | [TK-Money #3, merged](https://github.com/im-tnyx/TK-Money/pull/3) |
| Tracking / Project sync | OWNER_CLI_VERIFIED: canonical Issue #7 and historical PR #23 each present once / Blocked; PR #26 remains separate, no field change needed at snapshot |

## Required context

- [Archived delivery](../archive/2026/2026-11-29-expo-foundation.md), [owner follow-up review](https://github.com/im-tnyx/TK-Money/pull/3#pullrequestreview-6102511816), [device instructions](../../README.md#expo-go-development), and [theme contract](../../src/shared/theme/README.md).

## Scope and acceptance

- Record Android/iOS device, OS, Expo Go version and tested SHA; report splash-to-home navigation, live system-theme changes, reload and reopen results for each available platform. Unavailable checks stay pending.
- Obtain saved-preference restoration and read-failure fallback evidence through an approved test approach; there is no settings UI in the foundation. This tracking record does not authorize adding one.
- Keep synthetic data only. No financial persistence, identity, dependency upgrades or native integrations are approved by this follow-up.

## Current evidence and review

- The owner reports that the app opens on mobile. Earlier messages refer to Android and iPhone, but complete platform-specific results and versions were not provided. The white Tanik screen was clarified as occurring during loading; no in-app theme defect was confirmed from that report.
- Main CI, four theme unit tests and Android/iOS bundle exports passed for the delivered source. These do not establish device lifecycle behavior or AsyncStorage failure handling.
- Independent owner review of the foundation identified these remaining checks; this handoff was prepared and self-reviewed by Codex. No independent approval of future validation changes is claimed.
- Dependency disposition was accepted for the merged delivery as documented in the archive. The installed advisory remains a monitoring item; reassess if glob options/tooling or the SDK-compatible upstream fix changes.

## Handoff

Merged delivery owner: Codex. Validation execution owner: not assigned beyond the repository owner's reported smoke check. Next action: collect a platform-specific result matrix, then agree any additional automated validation scope before implementation. Archive this follow-up only after the checks are verified or explicitly dispositioned by the owner.

## PR #4 device handoff

The owner confirmed the earlier iPhone card repair. After [main publication](../archive/2026/2026-11-29-main-project-card.md), reopen Tanik from Expo Go Projects on Android and iPhone and record the platform, Expo Go version, merged SHA `bf83ecf` and persistent home title. Both post-merge phone results are pending. Track installed APK/IPA and native OTA evidence separately in [native preview acceptance](../../docs/NATIVE-PREVIEW-ACCEPTANCE.md).

## PR #6 release validation handoff

PR #6 added App settings after the original Expo foundation record. The owner accepted the merged foundation implementation for this PR while explicitly deferring scenario-level runtime checks until before production release. Track Android and iPhone navigation/back gestures, saved preference restoration across relaunch, System/Inter/Nunito cold and cached switching, font load/save failure recovery, Light/Dark and Solid/Liquid, haptics, RTL runtime, accessibility scaling, Reduce Motion, safe areas, scrolling and backdrop lifecycle. Native APK/IPA installation and Projects-card phone refresh remain unverified. Record the exact tested build SHA, device, OS and results before closing any item. Preserve the [archived App settings risk assessment](../archive/2026/2026-12-05-app-settings-navigation.md#post-merge-closure-2026-12-05); the accepted P3 limits are not passed tests or authorization for a recovery refactor.

## Codespaces delivery and retained runtime acceptance (2026-12-10 IST)

The delivered infrastructure slices are now historical archives, not open implementation assignments:

| Delivered slice | Receipt |
| --- | --- |
| [Codespaces preview reliability](../archive/2026/2026-12-05-codespaces-preview-reliability.md) | [PR #23](https://github.com/im-tnyx/TK-Money/pull/23) merged `bf6bdbfb53e29df9561b32593c30483e78e1c75e`; post-merge mobile/fixtures/audit PASS |
| [Production preview runtime recovery](../archive/2026/2026-12-06-production-preview-runtime.md) | [PR #24](https://github.com/im-tnyx/TK-Money/pull/24) merged `c6dd6acdab791fae2cab802017e395bf4a55fd74`; post-merge mobile/fixtures/audit PASS |
| [Codespaces SSH context diagnosis](../archive/2026/2026-12-06-codespaces-ssh-context.md) | [PR #25](https://github.com/im-tnyx/TK-Money/pull/25) merged `acdfa77d974f0cf9126f1eb931db1072cb840eaf`; post-merge mobile/fixtures/audit PASS |
| [Codespaces source-policy hardening](../archive/2026/2026-12-06-codespaces-preview-source-hardening.md) | [PR #27](https://github.com/im-tnyx/TK-Money/pull/27) merged `9a34d336fbf59c0288818b547cdae9ff22de3bc7`; post-merge mobile/fixtures/audit PASS |

**Canonical runtime acceptance remains BLOCKED / OPEN.** Keep [Issue #7](https://github.com/im-tnyx/TK-Money/issues/7) and existing [PR #26](https://github.com/im-tnyx/TK-Money/pull/26); PR #23's historical standalone Project card was last reported Blocked. The separately owned PR #26 is not merged. Inspected head `3c275f10e82850e1ffd33cca7ba6e2dfaf45f614` is reconciled with main `6c855788e280bc59ebf131509cd1788fc3393d8c`. [Mobile](https://github.com/im-tnyx/TK-Money/actions/runs/48591042387) and [fixtures](https://github.com/im-tnyx/TK-Money/actions/runs/48591042782) PASS; [App attribution](https://github.com/im-tnyx/TK-Money/runs/149311922732) PASS, [required integrity](https://github.com/im-tnyx/TK-Money/runs/149311943814) FAIL. A later skipped metadata-only check does not supersede executable CI. Read the [active branch brief at inspected SHA](https://github.com/im-tnyx/TK-Money/blob/3c275f10e82850e1ffd33cca7ba6e2dfaf45f614/.ai/tasks/2026-12-06-codespaces-ssh-login-context.md) and rolling Issue #7/PR #26 handoff for the latest source, evidence and assignment. The active implementation owner remains unchanged.

Remaining gates, not new implementation authorization:

- P1-01 actual private SSH/provider startup and transitive executable provenance; P1-03 credential/Expo session/observer isolation or a separately reviewed and owner-authorized disposition; P1-02 protected workflow delivery and exact-head independent review; supported authenticated non-waking transport. Static source restrictions, diagnostic booleans and same-UID test fixtures do not prove these. Retain the post-fetch resource-consumption limit and all other recorded residual risks in the archived briefs.
- Obtain sanitized read-only evidence from the already-running dedicated preview Codespace with actual private terminal access under owner control. Do not synthesize identity, expose credentials, repeat known failing production Live, add wake paths or weaken guards. The existing PR #26 owns its runbook and implementation. No source or provider action is authorized by this archive.
- After separately authorized delivery, verify manual Live, exact selected PR source/maps, Android/iPhone Expo Go, actual eligible new commit refresh and tunnel reuse, no unchanged/unrelated/duplicate refresh, stop during refresh and repeated Shutdown, selected PR merge/close revocation, no automatic re-arm/wake after stop/close/reopen, fresh provisioning and cross-PR selection where applicable. The current transitional polling does not satisfy the approved zero-polling target. Do not infer service lifecycle acceptance from synthetic fixtures or SDK card publishing.
- Preserve the working non-Live paths: owner reported Merge, Draft Preview and EAS Update/OTA working; [Draft OTA receipt 47627700875](https://github.com/im-tnyx/TK-Money/actions/runs/47627700875) is a specific successful publication with owner mobile receipt, not a full Ready/Draft/native platform matrix. Record remaining native install/OTA and physical device/OS/Expo Go/exact SHA, preference recovery and Fast Refresh results separately. The persistent main Android QA APK smoke acceptance in [Mobile QA brief](../evidence/2026/2026-12-09-mobile-qa-build.md) does not close Expo Go or Codespaces Live acceptance.
- Project #3: owner CLI snapshot received 2026-12-11 IST verifies Issue #7 and historical PR #23 Blocked; retain both, no duplicate, Done, field change or issue closure. Prior direct-access PENDING_SYNC is historical for this read checkpoint. Local checkout PENDING_SYNC. Keep this active follow-up until applicable evidence is collected or explicitly dispositioned by the owner.

Archive relocation changes documentation paths only. The preview runbook's archive reference is rebased without changing operational instructions. When PR #26 is separately synchronized with this future main, reconcile its historical diagnostic task link to the new archive path and retain its existing functional/runbook changes. No PR #26 or #31 branch update is part of PR #36's archive slice.

## Project #3 sync checkpoint

Owner-supplied authenticated PowerShell read-back received 2026-12-11 IST: `gh project item-list 3 --owner im-tnyx --limit 100 --format json`. Parsed complete JSON: 17 items, totalCount 17, 17 distinct item IDs and content URLs, all im-tnyx/TK-Money. Capture timestamp is not printed in the transcript; date is the receipt date, not a fabricated API timestamp. This is owner-side CLI evidence, not a direct connector Project read or a post-write read-back. [Issue #7](https://github.com/im-tnyx/TK-Money/issues/7) item `PVTI_lAHOEDS0mc4BuGYZzhNcJc0`: observed Blocked, intended Blocked; P0 / Foundation / Task / Sprint 1 (starts 2026-12-01, 14 days) / v0.1.0 returned. Historical [PR #23](https://github.com/im-tnyx/TK-Money/pull/23) item `PVTI_lAHOEDS0mc4BuGYZzhOuFwE`: observed Blocked, intended Blocked; other planning fields not returned. Both present exactly once; OWNER_CLI_VERIFIED, no write needed. [PR #26](https://github.com/im-tnyx/TK-Money/pull/26) absent from supplied item listing, keep Issue #7 canonical and retain existing historical PR #23 card. No claim of production acceptance. The connector still cannot write Project fields. No Project update, creation, removal, issue closure, metadata reassignment or permission/automation change was performed. Re-read the same exact item before any separately authorized Status-only correction and verify the resulting field afterwards. Unreturned fields are unknown, not assumed empty. Local sync PENDING_SYNC. Earlier unavailable read checkpoint retained in [previous revision](https://github.com/im-tnyx/TK-Money/blob/d1dcf07d32e8d9d2c88d9bf942b2e3f118e946ea/.ai/tasks/2026-11-29-expo-validation-follow-up.md). See [coordination checkpoint](../current.md#project-3-reconciliation-checkpoint).
