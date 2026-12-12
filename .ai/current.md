# Current task

| Field | Value |
| --- | --- |
| Status | PR #40 merged as `00b8759f504f28a3d9063368fa3ff31d30ae1ddf` with reviewed tree `e2dc8c8107f129ec4fa0c917d89f9caf7449c9ab`; D04.9 verified main CI, attribution fixtures/audit and exact-main Expo Go Projects-card publication. Android/iOS native acceptance and dependency remediation remain open; its temporary security risk acceptance is PR #40-specific. |
| Active Task | [D04.10 Default Cash Account Provisioning and Expo Go preview runtime](tasks/2026-12-12-default-cash-account-provisioning.md) on `feat/default-cash-account`, published as [Draft PR #42](https://github.com/im-tnyx/TK-Money/pull/42). The owner authorized exactly-once provisioning per verified empty V0 database lifecycle, including indistinguishable recreated empty V0 synthetic storage. The completed [Account V10 integration](tasks/2026-12-11-account-v10-integration-preflight.md) and its unresolved acceptance records remain intact. |
| Next action | Complete D04.10d.1 exact-head hosted checks and targeted independent re-review of the two corrected P2 findings. A separate PR #42 security disposition and owner merge authorization remain required. Issue #9 and its canonical Project #3 item remain Open/Blocked. Then D1, D2, D05 and final PR #31 reconciliation; no production activation. |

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
