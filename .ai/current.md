# Current task

| Field | Value |
| --- | --- |
| Status | Guard activation residual risks accepted; PR #20 protected delivery verified. This PR #19 archive candidate still requires independent review, merge and post-merge verification. Expo device validation remains pending. |
| Active Task | [Expo device validation follow-up](tasks/2026-11-29-expo-validation-follow-up.md) after this archive candidate merges; [guard acceptance record](archive/2026/2026-11-28-commit-attribution-guard.md) remains the PR #19 review source. |
| Next action | Independently review PR #19 at its exact clean head, verify both genuine App checks, then obtain separate owner merge authorization. After verified merge and audit, reconcile Project #3; collect the pending Android/iPhone device evidence separately. |

Completed delivery: [Expo foundation](archive/2026/2026-11-29-expo-foundation.md), squash-merged through PR #3 as `8af594934c0763e379583828a8dc086f35730c3a`; post-merge mobile, fixture and attribution checks passed.

PR #4 delivered the [Expo preview and main Projects card](archive/2026/2026-11-29-main-project-card.md) in `bf83ecf`. Android and iOS SDK publication passed. The PR #6 main revision also passed its Projects card publication job; phone refresh acceptance remains pending.

PR #6 delivered [bottom navigation](archive/2026/2026-11-29-bottom-navigation-appearance.md), [appearance sheets](archive/2026/2026-12-02-more-appearance-sheets.md) and [App settings](archive/2026/2026-12-05-app-settings-navigation.md) in squash commit `d27836d2b26fbaa3dd930221b1f8596273f568b5`. The owner reported Android/iPhone visual acceptance and explicitly deferred scenario-level runtime checks. Those checks and accepted P3 risks remain in the App settings archive and the [device validation follow-up](tasks/2026-11-29-expo-validation-follow-up.md); they are not marked passed.

Guard acceptance evidence and owner-accepted residual risks are in the [archive candidate](archive/2026/2026-11-28-commit-attribution-guard.md). This pointer change takes effect only after PR #19 is merged and verified; do not mark the live Project item Done before then. The [device-validation follow-up](tasks/2026-11-29-expo-validation-follow-up.md) retains its outstanding acceptance criteria. Confirm live Git and GitHub state before acting on a branch, PR, or SHA recorded here.
