# Current task

| Field | Value |
| --- | --- |
| Status | Draft PR #29 open; uniform 46dp InputField CI passed at e04f5b7; A1 monetary origin revision candidate validation pending |
| Active Task | [Account setup foundation](tasks/2026-12-06-account-setup-foundation.md) |
| Next action | Validate A1 per-draft monetary revisions, live preference dispatch and currency/group/revision-keyed input remounts; then separately scope A2/A3 shared Currency selection and reset communication, and remaining audit findings. Preserve uniform 46dp InputField height for both variants (24dp outline radius, 0.5dp stroke, zero default padding, explicit inset opt-in); shared controlled BottomSheet safe-area/keyboard/dismissal behavior and shared SelectionRow navigation/dropdown/switch behavior, Card layout/material reuse and swipe composition, controlled shared InputField, its geometry/text roles and account form adoption, compact Button nominal heights (36/40/46 dp), independent touch targets, shared TopBar adoption, theme token API and Custom Group sheet reuse, visible disabled Save and restored Credit Card; regression-check all other Account Setup and Account Groups previews on `feat/account-setup-foundation` for [Issue #28](https://github.com/im-tnyx/TK-Money/issues/28), verify exact-head CI, integrated review and device visual checks; no financial account management, financial persistence or merge authorization. |

## Currency delivery reconciliation

- PR #22 merged into `main` as `f2c4247441f05cd25581ffbcb60a9053c6930391`; verified post-merge attribution, fixture and mobile runs 47675025243, 47675025115 and 47675025158 succeeded. Preserve the [Currency Settings brief](tasks/2026-12-05-currency-settings.md) and outstanding Project #3 PENDING_SYNC and task-level acceptance evidence; local post-merge sync unavailable. Do not claim Done or issue closure.
- PR #26 remains a separate Codespaces scope and is not reassigned or modified by this task.

## Preserved follow-ups and delivery evidence

- [Expo device validation follow-up](tasks/2026-11-29-expo-validation-follow-up.md) remains blocked/pending detailed device evidence; no acceptance or owner assignment changes.
- [Expo foundation](archive/2026/2026-11-29-expo-foundation.md), PR #3 merged as `8af594934c0763e379583828a8dc086f35730c3a`.
- PR #4 delivered [Expo preview and main Projects card](archive/2026/2026-11-29-main-project-card.md) in `bf83ecf`; phone refresh acceptance remains pending.
- PR #6 delivered [bottom navigation](archive/2026/2026-11-29-bottom-navigation-appearance.md), [appearance sheets](archive/2026/2026-12-02-more-appearance-sheets.md) and [App settings](archive/2026/2026-12-05-app-settings-navigation.md) as `d27836d2b26fbaa3dd930221b1f8596273f568b5`. Owner-reported visual acceptance is separate from deferred scenario-level runtime checks and P3 risks.
- PR #19 [guard acceptance archive](archive/2026/2026-11-28-commit-attribution-guard.md) merged at `d913fd0a07476af38700cc7f7dafe1dee9e8002e` on 2026-12-05, verified via GitHub. Post-merge attribution, fixtures and mobile runs succeeded. Project #3 reconciliation remains PENDING_SYNC; no board completion claim.
