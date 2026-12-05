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

## Preview reliability dependency (2026-12-05)

The separate [Codespaces preview reliability task](2026-12-05-codespaces-preview-reliability.md) tracks the live Git selection, Metro source-map verification and label-free authorization fixes. Re-establish verified live preview before relying on it for device smoke or Fast Refresh evidence. Existing physical device, preferences, native build and OTA acceptance remains pending and is not closed by infrastructure fixes.
