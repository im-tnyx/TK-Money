# Preview validation, sync budgets and Codespace recovery

| Field | Value |
| --- | --- |
| Status | Code ready for review; Codespace rebuild and native device acceptance pending |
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
- Devcontainer: public registry checks found HTTP 404 for `1-24-bookworm` and HTTP 200 for `24-bookworm`; declared SSHD `1.1.0` also returned 200. Correct the image tag. The owner's creation log is unavailable; actual rebuild remains unverified. Recovery `/home/codespace` permission messages are symptoms, not a confirmed separate root cause.
- Allowed paths: existing source probe, pull/starter helpers, EAS worker and new summary helper, focused tests, devcontainer image, guide and task/acceptance records. No app UI, finance, dependency locks, credential values, native identifiers, merge or protection changes.
- Native acceptance is tracked in [the device record](../../docs/NATIVE-PREVIEW-ACCEPTANCE.md). Existing builds remain unknown because the owner's read-only history command could not run without Node. Do not infer no builds or choose application identifiers from this failure.

## Validation and review

- Public manifest checks ran against MCR/GHCR on 2026-11-29. They prove reference availability only; no Codespace was rebuilt here.
- Linux Node 24.22.3/npm 11.19.1: all 97 preview tests pass, including platform regressions in both directions, sync budgets, safe build summaries and the real process lifecycle test. TypeScript, Actionlint 1.7.7 (ShellCheck/Pyflakes disabled), 8 relative documentation links, devcontainer JSON and whitespace checks pass. Exact published tree/SHA are recorded in PR #4. The restricted sandbox reports only file-level Node test wrappers, so the actual 97-test result was obtained with subprocess support outside that sandbox.
- Self-review only; independent review unavailable in this turn. Formal approval and required exact-head check results remain separate.
- Native EAS history/authentication, signing, build completion and device installation/OTA are unavailable in this Cloud environment. No native build was submitted.
- Merge/bypass are not authorized.

## Handoff

Codex retains implementation ownership. Publish tested changes to the existing PR, then rebuild the owner's existing Codespace using the corrected configuration and inspect EAS history before resolving native identifier/signing decisions.
