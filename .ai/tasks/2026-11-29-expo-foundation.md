# Expo foundation

| Field | Value |
| --- | --- |
| Status | Ready for review |
| Objective | Open Tanik splash and blank home through Expo Router with System, Light, and Dark themes |
| Implementation owner | Codex |
| Approval evidence | Owner requested the PR #3 architecture setup in this conversation on 2026-11-29 |
| Branch / base SHA | `feat/expo-foundation` / `efced0c33215f11a6f67915740dd7f12f3fcde41` |
| PR | [TK-Money #3](https://github.com/im-tnyx/TK-Money/pull/3) |

## Scope and decisions

- Route ownership is `src/app/` with Expo Router and the `expo-router/entry` package entry. Keep the root free of an `app/` directory.
- The owner supplied the GitHub mobile dark palette as the visual reference. The Tanik dark canvas and text use charcoal and cool-white values, with a matching native splash background. The launch route shows the Tanik splash, waits for theme preference load, then replaces itself with a blank home route. `src/shared/theme/` owns semantic modes and colors. `src/data/preferences/` persists the appearance setting locally. `src/platform/` owns the system status bar. The Expo display name is Tanik, while the package and slug remain tk-money.
- Finance, SQLite, settings, and additional device integrations follow the implementation milestones in [foundation boundaries](../../docs/architecture/FOUNDATION.md). Their contracts and tests are added with the respective behavior.
- The owner requested a Tio-Money-like shared foundation. The current shared theme separates physical values, semantic tokens, mode resolution, and provider state. `src/shared/README.md` records the extension rules. Additional shared modules are added when corresponding app behavior exists.
- The owner confirmed the final staged folder tree. [Foundation boundaries](../../docs/architecture/FOUNDATION.md) records existing modules and the destinations for milestones 02–04.

## Validation and review

- Tested source commit `21bcf9c8d910386da6b0b7eb328ca7d2cc40ae1a` on Linux with Node 24.22.3. Clean `npm ci`, TypeScript, four theme mode tests, Actionlint, offline Expo SDK dependency check, Android and iOS bundle exports, and both Expo Go platform manifests passed. [GitHub mobile checks](https://github.com/im-tnyx/TK-Money/actions/runs/46235230006) passed on that commit. The online Expo dependency endpoint returned HTTP 403 from the environment proxy.
- The palette revision `0bcf34d5fda60c72e85c4deb99cf9494eccdd643` passed TypeScript, four theme tests, public Expo config inspection, and `git diff --check` on Linux. Dark canvas and text contrast is 17.39:1. [GitHub mobile checks](https://github.com/im-tnyx/TK-Money/actions/runs/46235892778) passed on that commit.
- The Tio-Money-like shared refactor `efabf92424f4206c759ee6cf1bef485066770e44` passed TypeScript, four theme tests, Android and iOS Expo bundle exports, and `git diff --check` on Linux. The current palette and launch behavior remain the same. [GitHub mobile checks](https://github.com/im-tnyx/TK-Money/actions/runs/46236861511) passed on that commit.
- Pending review of the final PR head and Android/iOS Expo Go launches on devices. The owner has not authorized a merge.

## Handoff

Review the PR head, GitHub checks, and device behavior before the merge decision.
