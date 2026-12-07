# Navigation foundation and visual regression

| Field | Value |
| --- | --- |
| Status | Candidate implementation; runtime acceptance pending |
| Objective | Remove the reported rectangular bottom-navigation artifact and unify primary-tab TopBar/scaffold ownership without redesigning approved navigation |
| Implementation owner | Current coding agent (ChatGPT) |
| Coordinating owner | Repository owner |
| Approval evidence | Owner supplied five Android screenshots (2026-12-07) showing the Trans. Light/Liquid patch and subtler Dark/Liquid contrast versus More/App settings; approved the separate correction with "Go" |
| Branch / base SHA | `fix/navigation-visual-regression` / `0d8052f5e7d133af1ffa0c32f56a2cefd9e9d7ab` |
| Tracking Issue / Project item | Non-closing [Issue #28](https://github.com/im-tnyx/TK-Money/issues/28), related VR02 navigation acceptance; Project #3 item URL unavailable |
| Project status / metadata | Historical follow-up status In Progress; current status/fields not observable; no duplicate item or inferred metadata |
| Project sync | PENDING_SYNC (2026-12-07 UTC); intended In Progress during fix, In Review after candidate evidence; connector exposes no live Project item operations |
| Local sync | PENDING_SYNC; GitHub-only, local working tree and device runtime unavailable |

## Required context

- [AGENTS.md](../../AGENTS.md), [theme contract](../../src/shared/theme/README.md#shared-navigation-material), [Account Setup post-merge follow-up](2026-12-06-account-setup-foundation.md), [VR02 matrix](../../docs/architecture/ACCOUNT-SETUP-VISUAL-REGRESSION.md), [Project tracking guide](../../.github/PROJECTS.md).
- Verified main at the base above. PR #29 is merged. Finance design PR #31 and Codespaces PR #26 remain separate; leave their branches and primary task pointer unchanged. No change to Account Setup follow-up ownership, its broader acceptance, or issue status.

## Scope and decisions

- Reported visual artifact is confirmed by the owner screenshots: a light rectangular layer behind labels on Transactions extending toward the system navigation area, absent on supplied More/App settings screens; Dark contrast is less pronounced. Exact native cause is not proven. Candidate removes competing default navigator elevation/shadow and inactive item fill, and uses actual theme canvas-backed focused scenes consistently. Do not restore route-specific opaque backgrounds, change color tokens, hide the system buttons, or apply a feature-local workaround.
- All primary tabs use ScreenScaffold (static tab profile for Transactions/Stats/Account, existing settings profile for More). Keep one tab navigator, disabled navigator headers, existing titles/labels/actions, root Add Account route, isolated editor provider, current settings/editor gesture and keyboard profiles and existing metrics. The static profile has governed screen padding and reserves the top bar/inset and Liquid bottom bar/inset. The backdrop is real full-width scene canvas, not a synthetic blur target. Apply horizontal safe areas once to content and independently once to chrome; keep editor bottom inset.
- Allowed paths: `src/shared/ui/{bottom-navigation,screen-scaffold}.tsx`, primary tab routes/layout, AccountScreen, focused navigation integration/architecture tests, root/theme/feature/foundation README documentation and this brief. No dependency, package lock, protected path, workflows, finance, ledger, persistence, overlays (Card/BottomSheet/PopupMenu), system scrim override, or merge/closure/release change.
- Acceptance: no rectangular patch or unintended shadow; consistent full-width TopBar and bottom surface with no extra inset on all four tabs; retain existing More/App settings visual reference, Account Add action, disabled editor Save, route focus transitions and scroll/keyboard behavior.

## Validation and review

- Source-level targeted regression checks cover single header/scaffold ownership, real themed backdrop, horizontal safe-area ownership, full bottom inset, transparent items and no competing shadows; existing Account navigation assertions updated to the shared contract. GitHub exact-head mobile/typecheck/theme/preview/attribution checks are the executable validation path. No local test execution or device result claimed.
- Retest actual owner Android (Light/Dark x Solid/Liquid; all tabs and More/App settings, including switching and theme changes), Android three-button and gesture navigation, API below/above 31, iOS Light/Dark and Reduce Transparency, RTL/landscape/large text. Record device, OS, Expo Go version, exact candidate SHA, settings and screenshots. Confirm existing More and editor behavior unchanged. Unavailable cases remain NOT_RUN.
- Independent review: unavailable in this connector session; request exact-head independent review before merge. No formal approval or owner merge authorization. Historical PR #29 acceptance does not close this regression.

## Handoff

- Verify draft PR exact head, changed paths and required CI; collect actual device evidence before declaring the defect fixed. Project #3 PENDING_SYNC and local synchronization unavailable. No changes to finance design or Codespaces work.

## Sequential slice B: shared editor keyboard and focus scrolling (2026-12-07 IST)

- Owner reported that clicking a lower Add Account TextField opens the keyboard but leaves the focused field obscured, and authorized the focused correction with "Go". Same Draft [PR #32](https://github.com/im-tnyx/TK-Money/pull/32), prior exact head `1a31688130f9eb8bb32b0d6372f017bd9cfb19d6`. Prior [mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/47858950836) passed 202 theme + 288 preview tests and both exports; [fixture checks](https://github.com/im-tnyx/TK-Money/actions/runs/47858950863) and [attribution/integrity](https://github.com/im-tnyx/TK-Money/actions/runs/47858951615) passed. No submitted reviews or inline threads; prior native acceptance pending. Main remains `0d8052f5e7d133af1ffa0c32f56a2cefd9e9d7ab`. Only root AGENTS.md exists in prior tree.
- Expanded write scope: shared ScreenScaffold/InputField, editor focus context and keyboard hook, shared pure keyboard viewport policy and unchanged BottomSheet API re-export, AddAccountScreen composition, focused theme/preview tests, theme/foundation/VR06 documentation and this brief. No native configuration, dependency, BottomSheet rendering/gesture changes, persistence, finance, workflow, merge or primary-pointer change.
- One real measured host and one editor scroll viewport. On Android and iOS subtract only residual IME overlap, replace rather than add bottom safe area, and preserve 16dp content clearance. Native focus tracking is context-scoped to the main scroll content; overlays are siblings. Coalesce keyboard/focus/host-layout/content-layout events with cancellable frame and generation guards, verify current native focus and refs before measuring/scrolling, clamp correction to content bounds, stop pending focus reveal on manual drag, and disable animated focus scrolling for Reduce Motion. Suspend while a sheet/popup owns interaction. Fixed TopBar and existing form geometry/drafts/Save remain unchanged. Unsupported iOS floating/split keyboard is not treated as a docked bottom inset; OEM coordinate and older Android event limitations require native verification.
- [React Native keyboard](https://reactnative.dev/docs/keyboard), [ScrollView](https://reactnative.dev/docs/scrollview), [layout measurements](https://reactnative.dev/docs/the-new-architecture/layout-measurements) and [Expo keyboard guidance](https://docs.expo.dev/guides/keyboard-handling/) informed the correction. The pure shared geometry tests exercise resize/no-resize, docked/invalid frames, minimal bounded focus scrolling and covered safe area; source integration guards cover ownership and lifecycle. Actual native timing and coordinate parity are not proven by these tests.
- Fresh exact-head CI, independent review, and native VR06 retest pending. Test Loan expanded lower fields and Investment Tenure first; also Cash/Bank/Wallet/Credit Card, input switching with keyboard open, close/hide/reopen, currency/group replacement, popup/sheet/Back, Android three-button/gesture navigation and iOS, Solid/Liquid, large fonts, RTL/landscape and Reduce Motion. No stale preview or claim of complete device acceptance. Project #3 remains PENDING_SYNC, local worktree unavailable; preserve Issue #28 and other PRs.
