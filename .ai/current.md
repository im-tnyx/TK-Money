# Current task

| Field | Value |
| --- | --- |
| Status | PR #31 B1a schema/manager and partial B1b injected Expo adapter candidate implemented; 8 prior + 4 new isolated SQLite tests pass. Native install/lockfile/binding, declared-toolchain data CI, privacy/backup and B2 admission pending; integrity blocker remains. |
| Active Task | [Account persistence foundation](tasks/2026-12-07-account-persistence.md); [Finance domain foundation A8](tasks/2026-12-07-finance-domain-foundation.md) remains open |
| Next action | Complete blocked B1b in registry-accessible checkout: install expo-sqlite with Expo CLI, verify exact lockfile and native type binding, approve local storage/security/recovery and test on devices. Then authorize bounded Cash B2; no financial Save yet. |

## Verified delivery and remaining acceptance (2026-12-07 IST)

- [Currency Settings archive](archive/2026/2026-12-05-currency-settings.md) — PR #22 delivered `f2c4247441f05cd25581ffbcb60a9053c6930391`, main CI/audit/Expo Go card passed. [Issue #21 follow-up](tasks/2026-12-05-currency-settings.md) remains open; detailed device evidence and Project #3 PENDING_SYNC.
- [Account Setup Foundation archive](archive/2026/2026-12-06-account-setup-foundation.md) — PR #29 delivered `02557f7405c7634c2f8c5c3b72a9f4479374ca89`, main 487 mobile + 519 fixture tests, both bundles, audit and Expo Go card passed. [Issue #28 follow-up](tasks/2026-12-06-account-setup-foundation.md) remains open; owner acceptance is not independent full device matrix evidence. Financial Save is still disabled. Project #3 PENDING_SYNC.
- [PR #32](https://github.com/im-tnyx/TK-Money/pull/32) squash-delivered at [`b9a1f93`](https://github.com/im-tnyx/TK-Money/commit/b9a1f93084ae2d4ccf72f4b10e6c78650a2e35a3); [main mobile/Expo Go Projects-card publication](https://github.com/im-tnyx/TK-Money/actions/runs/47880235592), [main attribution audit](https://github.com/im-tnyx/TK-Money/actions/runs/47880235613) and [fixtures](https://github.com/im-tnyx/TK-Money/actions/runs/47880235675) PASS. [Navigation and keyboard task](tasks/2026-12-07-navigation-visual-regression.md) and Issue #28 retain outstanding detailed native VR02/VR06 acceptance; owner UI report is not a full exact-head device test. PR #31 incorporates the delivery without editing UI source.
- Local checkout synchronization unavailable in connector-only session. Do not mark tasks Done or close issues based on delivery alone.
- PR #26 is separately owned Codespaces Live recovery, [canonical Issue #7](https://github.com/im-tnyx/TK-Money/issues/7), open/Blocked; its verified reconciliation head `96b0c70ba19606b860fb6c61c09563ab11ef367b` and protected workflow/security blockers are unaffected.
- [PR #30 archive delivery](https://github.com/im-tnyx/TK-Money/pull/30) verified at `0d8052f5e7d133af1ffa0c32f56a2cefd9e9d7ab`; main 1006/1006 automated tests, both bundles, audit and Expo Go Projects-card publication passed. Existing [Issue #9](https://github.com/im-tnyx/TK-Money/issues/9) is the authorized A8 audit/domain task; [Issue #8 SQLite](https://github.com/im-tnyx/TK-Money/issues/8) and [Issue #10 accounts management](https://github.com/im-tnyx/TK-Money/issues/10) follow after approved contracts. Only FD-01/02 and bounded FD-03–09 pure domain slices, existing-invariant A8 remediation and narrow mobile workflow domain-test step are authorized; no other protected workflow, protection setting, dependency, schema, finance policy or merge approval inferred.
- [Archive index](archive/2026/README.md). Historical pre-merge handoff: [prior pointer at merged SHA](https://github.com/im-tnyx/TK-Money/blob/02557f7405c7634c2f8c5c3b72a9f4479374ca89/.ai/current.md); detailed account and Currency histories retained in full.

## Preserved follow-ups and delivery evidence

- [Expo device validation follow-up](tasks/2026-11-29-expo-validation-follow-up.md) remains blocked/pending detailed device evidence; no acceptance or owner assignment changes.
- [Expo foundation](archive/2026/2026-11-29-expo-foundation.md), PR #3 merged as `8af594934c0763e379583828a8dc086f35730c3a`.
- PR #4 delivered [Expo preview and main Projects card](archive/2026/2026-11-29-main-project-card.md) in `bf83ecf`; phone refresh acceptance remains pending.
- PR #6 delivered [bottom navigation](archive/2026/2026-11-29-bottom-navigation-appearance.md), [appearance sheets](archive/2026/2026-12-02-more-appearance-sheets.md) and [App settings](archive/2026/2026-12-05-app-settings-navigation.md) as `d27836d2b26fbaa3dd930221b1f8596273f568b5`. Owner-reported visual acceptance is separate from deferred scenario-level runtime checks and P3 risks.
- PR #19 [guard acceptance archive](archive/2026/2026-11-28-commit-attribution-guard.md) merged at `d913fd0a07476af38700cc7f7dafe1dee9e8002e` on 2026-12-05, verified via GitHub. Post-merge attribution, fixtures and mobile runs succeeded. Project #3 reconciliation remains PENDING_SYNC; no board completion claim.
