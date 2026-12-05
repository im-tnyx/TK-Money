# App settings navigation on More

| Field | Value |
| --- | --- |
| Status | Implemented on PR #6 branch; local validation and code-revision GitHub checks passed, native acceptance pending |
| Objective | Move the existing More preferences to one dedicated App settings screen without changing their behavior |
| Implementation owner | Codex |
| Approval evidence | Owner requested the App settings hub on 2026-12-05 and explicitly chose the existing PR #6 branch after confirming that PR #6 remains open. This supersedes the earlier separate-PR and post-merge sequencing for this focused navigation change. |
| Branch / base SHA | `feat/bottom-navigation-appearance` / `615ee4e1c06c7fff7fa628a03cdd52bc9a691a23` |
| PR | Existing [PR #6](https://github.com/im-tnyx/TK-Money/pull/6) |

## Required context

- [Repository instructions](../../AGENTS.md), [navigation brief](2026-11-29-bottom-navigation-appearance.md), [More appearance brief](2026-12-02-more-appearance-sheets.md), [foundation architecture](../../docs/architecture/FOUNDATION.md), and [theme guidance](../../src/shared/theme/README.md).
- Preflight: PR #6 was open and unmerged at `615ee4e` with remote main at `bf83ecf`. Local working tree was clean on the existing PR branch. The owner's latest branch choice authorizes this focused addition to PR #6; no merge authorization was given.

## Scope and decisions

- More becomes one App settings navigation card with an SVG settings icon and chevron. The nested `src/app/(tabs)/more/` Stack owns `index` and `settings`, leaving the four-tab bar and shared providers in place.
- The App settings screen owns the existing Theme, Surface style, Accent color, Font, and Haptic controls, grouped in the same two Appearance cards and one Interaction card. Appearance sheets and preference providers remain shared, with unchanged storage keys and recovery behavior.
- A shared settings scroll scaffold retains the same safe-area padding, Liquid backdrop, 50 dp bars, Android elastic gesture and Reduce Motion behavior on both routes. Focused screens register their own Android blur target; an older screen can clear only its own target. Expo Router's removal prevention dismisses an open sheet before the nested screen is popped.
- No other settings, placeholders, finance contracts, storage migrations, dependencies, security policy, Actions workflow, preview allowlist or Ruleset changes are in scope.

## Validation and review

- Linux Node 24.22.3 on the working tree based on `615ee4e`: clean `npm ci`, offline Expo SDK compatibility metadata, TypeScript, 34/34 theme tests, 109/109 preview tests, Android/iOS Expo exports, changed Markdown links and whitespace checks passed. Online `expo install --check` could not reach the Expo catalog through this Cloud HTTP proxy (`Forbidden`); the offline metadata check passed with Expo's reliability warning. The route test uses Expo Router's route discovery to assert that `settings` is nested under More with the same four tabs. A focused target-ownership test verifies that an old More cleanup cannot clear App settings' blur target. No new package was installed.
- Code revision `071d901e3d487a5b57b0220244522aeb9396a06a` passed GitHub `TypeScript and mobile bundles`, `Commit attribution fixture tests`, and trusted `Attribution guard runner`. Both required checks, `Commit attribution guard` and `Attribution guard integrity`, passed on that revision from App ID `5032971`. A canceled earlier runner was superseded by a successful run after the PR description update; it is historical evidence, not a current blocker. Reverify on any subsequent documentation revision.
- Android/iPhone Expo Go acceptance remains separate: More → App settings → Back and system gesture/hardware Back; tab switching and return; sheet open/dismiss; every preference and relaunch persistence; Light/Dark and Solid/Liquid; safe-area scrolling, elastic gesture, blur target ownership, font retry and haptic recovery. No connected device or simulator was available at preflight.
- Self-review is not independent approval. Do not merge without separate owner authorization.

## Handoff

Publish only to the existing PR #6 branch, inspect required checks, then stop for independent review and owner device acceptance.
