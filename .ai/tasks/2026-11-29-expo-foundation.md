# Expo foundation

| Field | Value |
| --- | --- |
| Status | Ready for review |
| Objective | Open the TK Money title screen through Expo Router on Android and iOS |
| Implementation owner | Codex |
| Approval evidence | Owner requested the PR #3 architecture setup in this conversation on 2026-11-29 |
| Branch / base SHA | `feat/expo-foundation` / `efced0c33215f11a6f67915740dd7f12f3fcde41` |
| PR | [TK-Money #3](https://github.com/im-tnyx/TK-Money/pull/3) |

## Scope and decisions

- Route ownership is `src/app/` with Expo Router and the `expo-router/entry` package entry. Keep the root free of an `app/` directory.
- The title screen composes a shared text component and theme colors. `src/platform/` owns the first concrete device integration, the system status bar.
- Finance, SQLite, settings, and additional device integrations follow the implementation milestones in [foundation boundaries](../../docs/architecture/FOUNDATION.md). Their contracts and tests are added with the respective behavior.

## Validation and review

- Linux Node 24.22.3. TypeScript and the offline Expo SDK dependency check passed. Android and iOS bundles exported from Expo Router. The online Expo dependency endpoint returned HTTP 403 from the environment proxy.
- Pending review of the final PR head and Android/iOS Expo Go launches on devices. The owner has not authorized a merge.

## Handoff

Review the PR head, GitHub checks, and device behavior before the merge decision.
