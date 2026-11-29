# Tanik Expo Go Projects card

| Field | Value |
| --- | --- |
| Status | Ready for owner-side publication and device acceptance |
| Objective | Publish an Expo Go-compatible iOS preview so Tanik's Projects card has a launch target |
| Implementation owner | Codex |
| Approval evidence | Owner requested "Mujhe ye project bhi eneble karna h" with an iPhone screenshot of the grey Tanik Projects card |
| Branch / base SHA | `feat/codespaces-expo-preview` / `f3d0e5043ad48ed27a525feb14b3a60b7ade93ef` |
| PR | [PR #4](https://github.com/im-tnyx/TK-Money/pull/4) |

## Required context

- [Repository instructions](../../AGENTS.md), [preview setup](2026-11-29-codespaces-preview.md), [preview guide](../../docs/EXPO-PREVIEW.md).
- Owner's authenticated `eas project:info` output confirms `@tnyx-23/tanik`, project `2c9820da-ab05-4bd0-9cf5-f6c646667cc5`. Metro reports a healthy tunnel; iPhone Projects card remains grey.

## Scope and decisions

- Expo Go iOS source confirms the row dims without updates in the returned iOS branches and Home tap returns without launching. Correct identity and Metro readiness alone cannot supply that published inventory.
- Add an explicit `preview:publish:expo-go` command and opt-in SDK runtime config for its subprocess. Publish only iOS on `expo-go-preview` using the locked EAS CLI and Expo `preview` environment. Preserve normal fingerprint build/OTA config, existing routing, app UI, dependencies, native IDs and finance behavior.
- Allowed paths: `app.config.js`, `package.json`, `scripts/expo-go/`, `tests/preview/expo-go-preview.test.mjs`, preview guide and task records. Publish code to the existing PR branch. No main write, merge or protection bypass.
- Acceptance: dry check resolves the authenticated existing identity's public configuration and SDK runtime, default config remains fingerprint-based, iOS export passes, then owner-side publication returns a matching iOS update and the refreshed card opens in SDK-compatible Expo Go.

## Validation and review

- Linux Node 24.22.3/npm 11.19.1: all 86 preview tests, TypeScript, the real CLI config dry check, Expo Go-mode iOS export, relative documentation links and whitespace checks pass. Runtime resolution is `exposdk:58.0.0`; normal config remains fingerprint-based. Published tree/SHA and final-head CI are recorded in PR #4. Review type is Codex self-review; independent review is unavailable in this single-agent task.
- Expo credentials are available in the owner's Codespace, not this Cloud runtime. The final publish command must run there; no token value is requested or read. Card brightness, SDK compatibility and successful physical launch require owner-side evidence.

## Handoff

- Previous setup owner and current implementation owner are Codex. Existing setup and merge gates remain in the linked brief.
- Next: run the command in the owner's Codespace, obtain its publication result and verify iPhone card launch. Actual update publication has not run in this environment.
