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

## GitHub Actions publication — owner follow-up

- Owner reports the iPhone preview works, asks about Android, then requests Action-based publication like Tio-Money instead of repeated terminal commands. Base PR head is `bb7a791df1aa7929c57daf6bf9409b7860c90b16`; Codex remains implementation owner. Android device acceptance is not yet evidenced.
- Add `publish_expo_go` to the existing owner/main-restricted Tanik EAS preview Action, using its existing source-only PR identity/label/revalidation gates and trusted Environment. Both preparation/export and final publication select SDK runtime; use the same-run prepared artifact and expose Expo credentials only in the final step. Preserve installed-build OTA channel checks and native build gates.
- Expand the manual command to `all` by default and optional `--platform android|ios|all`. Allowed paths additionally include `.github/workflows/eas-preview.yml`, `.github/scripts/eas/select-eas-preview.mjs`, and `tests/preview/pr-and-eas.test.mjs`. No dependency, UI, finance, secret-value, environment, ruleset or merge changes.
- Reference source: Tio-Money's current `tio-money-eas-pr-preview.yml` keeps automatic push signals limited to Codespaces live preview; EAS publish/build operations are manually dispatched. This change follows that behavior and does not add automatic EAS publication on every push.
- Acceptance: operation/platform validation, both-platform SDK runtime/export, workflow validation, credential separation and regression checks. After authorized merge, the owner can choose `publish_expo_go` and `all` from main for an eligible source-only PR without Codespace terminal work. Actual trusted-environment execution remains pending.
- Linux Node 24.22.3/npm 11.19.1: 87 preview tests, TypeScript, Android+iOS SDK-runtime export and OTA artifact containment, relative documentation links, whitespace and Actionlint 1.7.7 pass. Actionlint binary checksum was verified against its release checksums; ShellCheck/Pyflakes were disabled. Self-review confirms unchanged owner/main/first-attempt dispatch restrictions, repeated immutable source revalidation, same-run artifact consumption and token exposure only in the final publisher. Exact published SHA/tree and remote CI are recorded in PR #4.
