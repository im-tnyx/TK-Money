# iPhone Expo Go Projects-card reopening

| Field | Value |
| --- | --- |
| Status | Merged in PR #4. Device acceptance is tracked separately. |
| Objective | Make the bright Tanik Projects card reopen a compatible published app after Expo Go History is cleared |
| Implementation owner | Codex |
| Approval evidence | Owner clarified iPhone Expo Go History works, but clearing History leaves a bright Projects card whose tap does nothing; owner supplied authenticated branch inventory |
| Branch / base SHA | `feat/codespaces-expo-preview` / `5536c735c00f0232920fbbfd300e6d6611628f3e` |
| PR | [PR #4](https://github.com/im-tnyx/TK-Money/pull/4) |

## Required context

- [Repository instructions](../../../AGENTS.md), [preview guide](../../../docs/EXPO-PREVIEW.md), [previous native/recovery brief](2026-11-29-preview-validation-and-recovery.md).
- Current upstream iPhone [ProjectsSection.swift](https://github.com/expo/expo/blob/main/apps/expo-go/ios/Client/SwiftUI/Views/ProjectsSection.swift) lights the card based on any returned branch with updates but opens only the first branch's first iOS update. [Queries.swift](https://github.com/expo/expo/blob/main/apps/expo-go/ios/Client/SwiftUI/GraphQL/Queries.swift) requests the first two branches with platform-filtered updates.
- Owner's branch inventory: first `tk-preview`, no iOS updates; second `expo-go-preview`, iOS update `01a227f1-35a3-76d8-92f6-4eaa57820ed3`, runtime `exposdk:58.0.0`. This matches the reported bright-card/no-op symptom.

## Scope and decisions

- Fix the existing manual Expo Go publisher. Read branch order before publishing. Reuse the first branch if it belongs to the SDK preview family; otherwise choose a fresh `expo-go-preview-<UUID>` branch. Publishing into an older branch cannot be assumed to change server ordering.
- Creating a new first branch requires explicit `all` platform publication, preventing an iPhone-only repair from leaving Android's first branch empty. Once an SDK branch is first, individual platform refreshes remain supported.
- Post-check the first returned branch, latest selected-platform update IDs/groups and exact SDK runtime. A failure after possible publication requires inspection before retrying; do not loop publications, delete/rename branches or alter native channels.
- Keep native fingerprint configuration, `tk-preview` routing, four Action modes and label gates unchanged. No Apple signing or IPA build is needed for this Expo Go card repair. No automatic publication/action/keepalive is introduced.
- Allowed paths: existing Expo Go publisher and tests, preview guide, current/task records and correction of native acceptance evidence. No app UI/native inputs/dependencies/credentials/protection or merge changes.
- Correct earlier acceptance: the owner's clarification concerns iPhone Expo Go, so previous Android installed-APK launch inference is withdrawn. Android final build completion/installation, same-app native OTA, and iPhone native acceptance remain pending. Last supplied build status was `IN_PROGRESS`; the native OTA preflight stopped before publication.

## Validation and review

- Reproduce the exact first-native-empty/second-SDK-iOS branch order using synthetic fixtures. Verify one explicit publication, both selected SDK updates, no native/channel mutations, subprocess-local SDK mode and fail-closed inventory/publication/post-check races.
- Preserve offline dry checks and run the complete preview suite, TypeScript, documentation links and whitespace validation. Exact tested tree/published SHA and remote CI are recorded in PR #4.
- Self-review only; independent review unavailable. Actual authenticated publication and iPhone History-clear/Projects-card reopen remain owner-side and unverified here.
- Linux Node 24.22.3/npm 11.19.1: all 101 preview tests pass, including four new branch-order/publication regressions. TypeScript, Android/iOS SDK-runtime exports and asset containment, 12 relative documentation links and whitespace checks pass. No native configuration/workflow/dependency change was needed.
- No merge/bypass authorization.

## Implementation handoff before merge

Owner confirmed "ab kaam kar raha h" after repair instructions: Projects-card reopening is working on iPhone. Exact newly published SDK update/group IDs and a separately stated Codespace-off repeat were not supplied. Continue with [automatic main alignment](2026-11-29-main-project-card.md); native installed-app acceptance remains unverified.

The [merged delivery record](2026-11-29-main-project-card.md) contains the final main SHA and CI evidence.
