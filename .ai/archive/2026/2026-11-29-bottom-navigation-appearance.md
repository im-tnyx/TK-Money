# Bottom navigation and Appearance

| Field | Value |
| --- | --- |
| Status | Complete; archived after PR #6 squash merge `d27836d2b26fbaa3dd930221b1f8596273f568b5`. Historical initial navigation record; deferred release checks are in the App settings record. |
| Objective | Launch into Transactions with a themed four-tab bar and editable appearance |
| Implementation owner | Codex |
| Approval evidence | Owner requested implementation on 2026-11-29, then a draft PR and centered top-bar titles on 2026-11-30 |
| Branch / base SHA | `feat/bottom-navigation-appearance` / `bf83ecf55fde0a587d4a1e7a6895db08d4203d2b` |
| PR | [TK-Money #6](https://github.com/im-tnyx/TK-Money/pull/6) |

## Required context

- [Repository instructions](../../../AGENTS.md), [foundation boundaries](../../../docs/architecture/FOUNDATION.md), and [theme guidance](../../../src/shared/theme/README.md).
- [PR #4](https://github.com/im-tnyx/TK-Money/pull/4) is merged at the base SHA. Main Projects card publication and device acceptance are tracked in the [preview brief](2026-11-29-main-project-card.md).

## Current behavior and historical scope

The bullets below record the initial implementation. PR #6 merged with More → App settings in the existing nested Stack. App settings has two Appearance cards (Theme/Surface style, Accent color/Font) and one Interaction card (Haptic feedback). Solid and Liquid are the current selectable surface names; the saved Liquid value remains `glass`. Tinted is obsolete. The [App settings brief](2026-12-05-app-settings-navigation.md) owns current navigation validation and device acceptance. The [shared layout contract](../../../src/shared/theme/README.md#horizontal-layout-contract) now defines 16 dp screen/sheet/card gutters and the TopBar inset. All implementation, handoff, device observations and validation below (including later dated follow-ups) are historical evidence at their stated revisions, not the final merge gate. For the current owner-reported visual acceptance and outstanding scenarios see the [archived checklist](2026-12-05-app-settings-navigation.md#completion-checklist).

- Expo Router keeps the in-app splash interval at 1.2 seconds after the theme loads. The splash replaces itself with Transactions and fades in the tab group. Tab changes fade the content without moving the bar. Both fades respect Reduce Motion.
- The tab group orders Transactions, Stats, Account, and More. Home remains a standalone route for future reuse. Transactions, Stats, and Account show only the top bar and tabs. The shared bottom bar uses the 50 dp theme token plus the device inset.
- The shared top bar centers the title on each tab and on Appearance. Both bars use the chosen theme surface and a content-facing separator. Their 50 dp content heights come from the theme plus their respective safe-area insets. The Appearance Back button uses the nested native stack's back action.
- The Transactions tab displays `Trans.` in its top and bottom bars. The bottom navigation bundles the four owner-selected [Material Symbols](../../../src/shared/assets/material-symbols/README.md). Icons and labels use weight 200 when idle and 300 when selected, with the selection applied to their tint and weight.
- More opens Appearance in a nested stack and summarizes the saved theme and surface style. Appearance keeps the existing theme key and adds a separate Solid, Tinted, or Glass key. Writes are serialized and apply after storage succeeds. A failed write keeps the previous selection and shows a retry message.
- Appearance adds independent accent swatches for Green (default), Blue, Violet, Teal, and Red. The accent applies to the selected tab and radio indicators. Tinted surfaces use the accent's Light or Dark shade. The settings summary includes the saved accent.
- The shared surface background provides Solid, Tinted, and Glass to both bars and the settings cards. Its card surface can be reused when bottom sheets are implemented. Expo SDK 58's `expo-blur` provides the Glass effect. Glass renders as Solid when the device cannot blur or iOS Reduce Transparency is enabled.
- Changes cover app routes, settings UI, shared theme and UI, local appearance preferences, the accessibility adapters, the blur dependency, and navigation documentation. Finance, native configuration, and publication behavior are outside this slice.

## Initial validation and review (historical)

- Tested the initial draft head `8ee8f917204f47b32cdc544912a1cfa42f8fc273` on Linux x86_64 with Node 24.22.3 and npm 11.19.1. Follow-up validation is recorded on the PR.
- TypeScript, all four theme tests, route tree and path resolution, Android and iOS Expo bundle exports, relative paths, and whitespace checks passed. Route validation checked the launch target, both layout anchors, More → Appearance, and the retained Home route.
- The `tsx` CLI could not open a local pipe. The theme tests passed with `node --import tsx --test --test-isolation=none tests/theme/*.test.ts`. Expo dependency validation passed against bundled SDK metadata in offline mode. The online check was blocked by the environment's network restriction.
- The preview-tooling suite had the same 97 passing cases and 11 failures on both the working tree and the archived base. Affected fixtures require local listeners, child processes, or Git operations restricted in this environment.
- Codex self-review performed. Independent review unavailable. Android and iOS Expo Go checks are pending because the environment has no connected device or simulator.

## Initial handoff (historical; superseded)

- Verify per platform that the splash fades into Transactions and stays out of Back history, the tab bar stays visible at 50 dp plus the safe area, and Reduce Motion skips both fades.
- Verify More → Appearance and Back, each option, relaunch persistence, the System appearance toggle, and write-failure recovery.
- Verify one centered title on each tab and Appearance, matching top and bottom surfaces in Light and Dark, 50 dp top-bar content plus the top inset, and Back on Appearance.
- Verify the four symbols and `Trans.` label in both themes, and that selection changes only the icon and label.
- Verify the separators and all three styles in both themes. Reopen the app to verify independent preferences. Verify Glass on iOS and Android API 31+ and the Solid fallback with Reduce Transparency or a lower Android API.
- Verify all five accent swatches and their selected indicators. Reopen the app to confirm the saved accent, then change Theme and Surface style independently.

## Vector tab icons (2026-12-04)

- Owner clarified that the four bottom tab symbols should be SVG, with idle/selected weights passed as values 200/300 instead of maintaining separate image assets. Replaced eight PNG files with one reusable `MaterialTabIcon` component. Each tab names one symbol and passes the selected weight and current theme color. Initial hand-drawn stroke presets approximated the symbols; after the owner supplied the exact Google Fonts selections, the component now selects the actual variable-font outline at each weight from the pinned Material Symbols Outlined source.
- `react-native-svg 15.16.0` matches Expo SDK 58's bundled native module version. Local TypeScript and offline Android/iOS Expo exports passed on Node 24.22.3. Verify icon shapes, thickness, tint, and tab selection on Android and iPhone Expo Go. Required GitHub checks must be read on the final pushed head; merge authorization is not granted.
- The four 200-weight and four 300-weight glyph outlines extracted from the pinned Google font exactly match the corresponding outlines in Google's current upstream Material Symbols Outlined font. The corrected SVG component passed TypeScript, Android/iOS offline Expo exports, documentation links and whitespace checks on Linux Node 24.22.3. Native device rendering remains to be checked.
