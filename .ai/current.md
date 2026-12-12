# Current task

| Field | Value |
| --- | --- |
| Status | PR #41 merged as `1aa38a3973aeec83cc4290544ed85317ea568288`; main Mobile CI, attribution audit, fixtures and Expo Go Projects-card publication passed. Existing Draft PR #40 is synchronized with that main for continued review. |
| Active Task | [Account V10 integration](tasks/2026-12-11-account-v10-integration-preflight.md) in Draft PR #40, including [direct amount Save](tasks/2026-12-12-direct-amount-save.md), [native typography](tasks/2026-12-12-native-font-rendering.md), [Account continuity](tasks/2026-12-12-account-continuity.md), and the [trusted native baseline](tasks/2026-12-12-native-baseline-preflight.md). |
| Next action | Review synchronized exact-head checks, resolve remaining security and native device acceptance, then separately authorize any APK dispatch or PR merge. Project #3 Issue #9 remains Blocked while those gates are open; do not activate production use. |

## Verified delivery and remaining acceptance (2026-12-07 IST)

- [Currency Settings archive](archive/2026/2026-12-05-currency-settings.md) — PR #22 delivered `f2c4247441f05cd25581ffbcb60a9053c6930391`, main CI/audit/Expo Go card passed. [Issue #21 follow-up](tasks/2026-12-05-currency-settings.md) remains open; detailed device evidence and Project #3 PENDING_SYNC.
- [Account Setup Foundation archive](archive/2026/2026-12-06-account-setup-foundation.md) — PR #29 delivered `02557f7405c7634c2f8c5c3b72a9f4479374ca89`, main 487 mobile + 519 fixture tests, both bundles, audit and Expo Go card passed. [Issue #28 follow-up](tasks/2026-12-06-account-setup-foundation.md) remains open; owner acceptance is not independent full device matrix evidence. Financial Save is still disabled. Project #3 PENDING_SYNC.
- Local checkout synchronization unavailable in connector-only session. Do not mark tasks Done or close issues based on delivery alone.
- PR #26 is separately owned Codespaces Live recovery, [canonical Issue #7](https://github.com/im-tnyx/TK-Money/issues/7), open/Blocked; its prior reconciliation head `32783f0c41b1bdcf96b4829b874d7c5522158bd5` and protected workflow/security blockers are unaffected.
- Existing [Issue #8 SQLite](https://github.com/im-tnyx/TK-Money/issues/8), [Issue #9 domain models](https://github.com/im-tnyx/TK-Money/issues/9) and [Issue #10 accounts management](https://github.com/im-tnyx/TK-Money/issues/10) are candidates for the separately approved next design. No implementation, dependency, data schema, finance or ledger decision inferred.
- [Archive index](archive/2026/README.md). Historical pre-merge handoff: [prior pointer at merged SHA](https://github.com/im-tnyx/TK-Money/blob/02557f7405c7634c2f8c5c3b72a9f4479374ca89/.ai/current.md); detailed account and Currency histories retained in full.

## Preserved follow-ups and delivery evidence

- [Expo device validation follow-up](tasks/2026-11-29-expo-validation-follow-up.md) remains blocked/pending detailed device evidence; no acceptance or owner assignment changes.
- [Expo foundation](archive/2026/2026-11-29-expo-foundation.md), PR #3 merged as `8af594934c0763e379583828a8dc086f35730c3a`.
- PR #4 delivered [Expo preview and main Projects card](archive/2026/2026-11-29-main-project-card.md) in `bf83ecf`; phone refresh acceptance remains pending.
- PR #6 delivered [bottom navigation](archive/2026/2026-11-29-bottom-navigation-appearance.md), [appearance sheets](archive/2026/2026-12-02-more-appearance-sheets.md) and [App settings](archive/2026/2026-12-05-app-settings-navigation.md) as `d27836d2b26fbaa3dd930221b1f8596273f568b5`. Owner-reported visual acceptance is separate from deferred scenario-level runtime checks and P3 risks.
- PR #19 [guard acceptance archive](archive/2026/2026-11-28-commit-attribution-guard.md) merged at `d913fd0a07476af38700cc7f7dafe1dee9e8002e` on 2026-12-05, verified via GitHub. Post-merge attribution, fixtures and mobile runs succeeded. Project #3 reconciliation remains PENDING_SYNC; no board completion claim.
