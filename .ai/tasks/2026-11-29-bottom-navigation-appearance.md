# Bottom navigation and Appearance

| Field | Value |
| --- | --- |
| Status | Draft PR open, device acceptance pending |
| Objective | Launch into Transactions with a themed four-tab bar and editable appearance |
| Implementation owner | Codex |
| Approval evidence | Owner requested implementation on 2026-11-29, then a draft PR and centered top-bar titles on 2026-11-30 |
| Branch / base SHA | `feat/bottom-navigation-appearance` / `bf83ecf55fde0a587d4a1e7a6895db08d4203d2b` |
| PR | [TK-Money #6](https://github.com/im-tnyx/TK-Money/pull/6) |

## Required context

- [Repository instructions](../../AGENTS.md), [foundation boundaries](../../docs/architecture/FOUNDATION.md), and [theme guidance](../../src/shared/theme/README.md).
- [PR #4](https://github.com/im-tnyx/TK-Money/pull/4) is merged at the base SHA. Main Projects card publication and device acceptance are tracked in the [preview brief](2026-11-29-main-project-card.md).

## Scope and decisions

- Expo Router keeps the in-app splash interval at 1.2 seconds after the theme loads. The splash replaces itself with Transactions and fades in the tab group. Tab changes fade the content without moving the bar. Both fades respect Reduce Motion.
- The tab group orders Transactions, Stats, Account, and More. Home remains a standalone route for future reuse. Transactions, Stats, and Account show only the top bar and tabs. The shared bottom bar uses the 50 dp theme token plus the device inset.
- The shared top bar centers the title on each tab and on Appearance. It matches the bottom bar's surface color and takes its 50 dp content height from the theme plus the top safe-area inset. The Appearance Back button uses the nested native stack's back action.
- The Transactions tab displays `Trans.` in its top and bottom bars. The bottom navigation bundles the four owner-selected [Material Symbols](../../src/shared/assets/material-symbols/README.md). Icons and labels use weight 200 when idle and 300 when selected, with the selection applied to their tint and weight.
- More opens Appearance in a nested stack and shows the chosen preference. Appearance uses the existing local AsyncStorage key and serializes writes. The mode changes after a successful write. A failed write keeps the previous mode and shows a retry message.
- Changes cover app routes, settings UI, shared theme and UI, the Reduce Motion adapter, and current navigation documentation. Finance, dependencies, native configuration, and publication behavior are outside this slice.

## Validation and review

- Tested the initial draft head `8ee8f917204f47b32cdc544912a1cfa42f8fc273` on Linux x86_64 with Node 24.22.3 and npm 11.19.1. Follow-up validation is recorded on the PR.
- TypeScript, all four theme tests, route tree and path resolution, Android and iOS Expo bundle exports, relative paths, and whitespace checks passed. Route validation checked the launch target, both layout anchors, More → Appearance, and the retained Home route.
- The `tsx` CLI could not open a local pipe. The theme tests passed with `node --import tsx --test --test-isolation=none tests/theme/*.test.ts`. Expo dependency validation passed against bundled SDK metadata in offline mode. The online check was blocked by the environment's network restriction.
- The preview-tooling suite had the same 97 passing cases and 11 failures on both the working tree and the archived base. Affected fixtures require local listeners, child processes, or Git operations restricted in this environment.
- Codex self-review performed. Independent review unavailable. Android and iOS Expo Go checks are pending because the environment has no connected device or simulator.

## Handoff

- Verify per platform that the splash fades into Transactions and stays out of Back history, the tab bar stays visible at 50 dp plus the safe area, and Reduce Motion skips both fades.
- Verify More → Appearance and Back, each option, relaunch persistence, the System appearance toggle, and write-failure recovery.
- Verify one centered title on each tab and Appearance, matching top and bottom surfaces in Light and Dark, 50 dp top-bar content plus the top inset, and Back on Appearance.
- Verify the four symbols and `Trans.` label in both themes, and that selection changes only the icon and label.
