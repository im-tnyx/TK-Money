# Preview validation, sync budgets and Codespace recovery

| Field | Value |
| --- | --- |
| Status | Codespace recovered; native IDs approved; signing and native device acceptance pending |
| Objective | Correct platform evidence and manual sync limits, distinguish queued native builds, and repair the invalid container image reference |
| Implementation owner | Codex |
| Approval evidence | Owner said "go" to the three proposed improvements, then supplied recovery-mode output while requesting existing build-history inspection |
| Branch / base SHA | `feat/codespaces-expo-preview` / `f6be7b8fccf7d216b0b57cd626f365b5f92f3bfb` |
| PR | [PR #4](https://github.com/im-tnyx/TK-Money/pull/4) |

## Required context

- [Repository instructions](../../AGENTS.md), [previous controls brief](2026-11-29-expo-go-project-card.md), [preview guide](../../docs/EXPO-PREVIEW.md).
- [Platform finding](https://github.com/im-tnyx/TK-Money/pull/4#discussion_r4731407144): a changed Android module must not require iOS source-map evidence, and vice versa.

## Scope and decisions

- Source probe: select applicable changed modules for each native platform, preserving full served-source integrity checks and same-platform evidence requirements. Cover both directions and native/shared fallbacks.
- Manual pull: separate metadata/fetch/preflight/sync budgets. Stream the long-running sync; bound npm installation to 10 minutes inside a 15-minute sync budget.
- Native build worker: preserve four operations, manual-only dispatch, identifier/signing gates and `--no-wait`. Validate returned build identity/platform/commit and emit a safe submission summary. Failed/partial submissions require inspection before retrying.
- Devcontainer: public registry checks found HTTP 404 for `1-24-bookworm` and HTTP 200 for `24-bookworm`; declared SSHD `1.1.0` also returned 200. Correct the image tag. The owner subsequently supplied a missing-container resume failure log, then successful Node/npm, Expo authentication and tunnel output after full-rebuild guidance; details below. Recovery `/home/codespace` permission messages are not a confirmed separate root cause.
- Original allowed paths: existing source probe, pull/starter helpers, EAS worker and new summary helper, focused tests, devcontainer image, guide and task/acceptance records. The owner-approved native identifier extension below adds `preview/project.json`. No app UI, finance, dependency locks, credential values, merge or protection changes.
- Native acceptance is tracked in [the device record](../../docs/NATIVE-PREVIEW-ACCEPTANCE.md). The initial history command failed without Node; after recovery the authenticated query returned `[]`. The owner subsequently approved both exact native identifiers. Signing, build completion and installed-app OTA acceptance remain pending.

## Validation and review

- Public manifest checks ran against MCR/GHCR on 2026-11-29. They prove reference availability only; no Codespace was rebuilt here.
- Linux Node 24.22.3/npm 11.19.1: all 97 preview tests pass, including platform regressions in both directions, sync budgets, safe build summaries and the real process lifecycle test. TypeScript, Actionlint 1.7.7 (ShellCheck/Pyflakes disabled), 8 relative documentation links, devcontainer JSON and whitespace checks pass. Exact published tree/SHA are recorded in PR #4. The restricted sandbox reports only file-level Node test wrappers, so the actual 97-test result was obtained with subprocess support outside that sandbox.
- Self-review only; independent review unavailable in this turn. Formal approval and required exact-head check results remain separate.
- Direct authenticated EAS access is unavailable in this Cloud environment; recovery and empty-history evidence came from the owner's Codespace output. Signing, build completion and device installation/OTA remain unverified. No native build was submitted.
- Merge/bypass are not authorized.

## Handoff

Codex retains implementation ownership. Publish the approved identifier configuration to the existing PR, then verify/configure signing privately and complete Android-first native acceptance after authorized setup merge. No merge/bypass authorization is inferred from identifier approval.

## Owner-approved native identifiers and recovery evidence

- Base head `60358e7723a870b409a36ee44c043e0e7f3931e6`; Codex remains implementation owner. Owner rejected proposed `com.tnyx.tanik` with "nahi com.tanik.tio", approving `com.tanik.tio` for both Android package and iOS bundle identifier. Set both exact values in `preview/project.json`; existing `app.config.js` consumes them. Expo owner, slug and UUID remain unchanged.
- Owner-supplied creation log showed `--expect-existing-container` failing with `The expected container does not exist`, followed by successful Alpine recovery-container startup. The log did not attempt to build the corrected Node image. After full-rebuild guidance, the owner supplied Node 24.22.3/npm 11.19.1 output, authenticated Expo `whoami` = `tnyx-23` and a ready managed Metro/tunnel on port 8081. Actual phone display after this recovery remains unverified.
- The owner then ran the pinned, authenticated, unfiltered build-history query successfully and supplied `[]`. No EAS native build records were returned for this project. Signing credentials and Apple identifier/device registration remain unverified; no build is submitted by this configuration change.
- Adapt existing missing-identifier regression fixtures to unset each identifier explicitly, retaining the fail-closed build gate. Verify native identifiers through the actual Expo config resolver in both native fingerprint mode and Expo Go SDK mode. Validation and exact published SHA/tree are recorded in PR #4.
- Validation of this identifier change: all 97 preview tests, TypeScript, both actual Expo config resolutions, 8 relative documentation links and whitespace checks pass under Linux Node 24.22.3/npm 11.19.1. Self-review only; no independent approval or native device acceptance is claimed.
