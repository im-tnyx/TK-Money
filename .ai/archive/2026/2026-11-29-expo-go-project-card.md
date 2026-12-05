# Tanik preview controls and Expo Go Projects card

| Field | Value |
| --- | --- |
| Status | Merged in PR #4. Device acceptance is tracked separately. |
| Objective | Publish an Expo Go-compatible iOS preview so Tanik's Projects card has a launch target |
| Implementation owner | Codex |
| Approval evidence | Owner requested "Mujhe ye project bhi eneble karna h" with an iPhone screenshot of the grey Tanik Projects card |
| Branch / base SHA | `feat/codespaces-expo-preview` / `f3d0e5043ad48ed27a525feb14b3a60b7ade93ef` |
| PR | [PR #4](https://github.com/im-tnyx/TK-Money/pull/4) |

## Required context

- [Repository instructions](../../../AGENTS.md), [preview setup](2026-11-29-codespaces-preview.md), [preview guide](../../../docs/EXPO-PREVIEW.md).
- Owner's authenticated `eas project:info` output confirms `@tnyx-23/tanik`, project `2c9820da-ab05-4bd0-9cf5-f6c646667cc5`. Metro reports a healthy tunnel; iPhone Projects card remains grey.

## Scope and decisions

- Expo Go iOS source confirms the row dims without updates in the returned iOS branches and Home tap returns without launching. Correct identity and Metro readiness alone cannot supply that published inventory.
- Add an explicit `preview:publish:expo-go` command and opt-in SDK runtime config for its subprocess. Publish only iOS on `expo-go-preview` using the locked EAS CLI and Expo `preview` environment. Preserve normal fingerprint build/OTA config, existing routing, app UI, dependencies, native IDs and finance behavior.
- Allowed paths: `app.config.js`, `package.json`, `scripts/expo-go/`, `tests/preview/expo-go-preview.test.mjs`, preview guide and task records. Publish code to the existing PR branch. No main write, merge or protection bypass.
- Acceptance: dry check resolves the authenticated existing identity's public configuration and SDK runtime, default config remains fingerprint-based, iOS export passes, then owner-side publication returns a matching iOS update and the refreshed card opens in SDK-compatible Expo Go.

## Validation and review

- Linux Node 24.22.3/npm 11.19.1: all 86 preview tests, TypeScript, the real CLI config dry check, Expo Go-mode iOS export, relative documentation links and whitespace checks pass. Runtime resolution is `exposdk:58.0.0`; normal config remains fingerprint-based. Published tree/SHA and final-head CI are recorded in PR #4. Review type is Codex self-review; independent review is unavailable in this single-agent task.
- Expo credentials are available in the owner's Codespace, not this Cloud runtime. The final publish command must run there; no token value is requested or read. Card brightness, SDK compatibility and successful physical launch require owner-side evidence.

## Implementation handoff before merge

- Previous setup owner and current implementation owner are Codex. Existing setup and merge gates remain in the linked brief.
- Next: run the command in the owner's Codespace, obtain its publication result and verify iPhone card launch. Actual update publication has not run in this environment.

## GitHub Actions publication — owner follow-up

- Owner reports the iPhone preview works, asks about Android, then requests Action-based publication like Tio-Money instead of repeated terminal commands. Base PR head is `bb7a791df1aa7929c57daf6bf9409b7860c90b16`; Codex remains implementation owner. Android device acceptance is not yet evidenced.
- Add `publish_expo_go` to the existing owner/main-restricted Tanik EAS preview Action, using its existing source-only PR identity/label/revalidation gates and trusted Environment. Both preparation/export and final publication select SDK runtime; use the same-run prepared artifact and expose Expo credentials only in the final step. Preserve installed-build OTA channel checks and native build gates.
- Expand the manual command to `all` by default and optional `--platform android|ios|all`. Allowed paths additionally include `.github/workflows/eas-preview.yml`, `.github/scripts/eas/select-eas-preview.mjs`, and `tests/preview/pr-and-eas.test.mjs`. No dependency, UI, finance, secret-value, environment, ruleset or merge changes.
- Reference source: Tio-Money's current `tio-money-eas-pr-preview.yml` keeps automatic push signals limited to Codespaces live preview; EAS publish/build operations are manually dispatched. This change follows that behavior and does not add automatic EAS publication on every push.
- Acceptance: operation/platform validation, both-platform SDK runtime/export, workflow validation, credential separation and regression checks. After authorized merge, the owner can choose `publish_expo_go` and `all` from main for an eligible source-only PR without Codespace terminal work. Actual trusted-environment execution remains pending.
- Linux Node 24.22.3/npm 11.19.1: 87 preview tests, TypeScript, Android+iOS SDK-runtime export and OTA artifact containment, relative documentation links, whitespace and Actionlint 1.7.7 pass. Actionlint binary checksum was verified against its release checksums; ShellCheck/Pyflakes were disabled. Self-review confirms unchanged owner/main/first-attempt dispatch restrictions, repeated immutable source revalidation, same-run artifact consumption and token exposure only in the final publisher. Exact published SHA/tree and remote CI are recorded in PR #4.

## Final four-operation controls — owner clarification

- Owner requests uppercase `TANIK EAS PREVIEW`, label only for commit-push live refresh, and exactly four operations including Draft. Owner answered the runtime-target clarification with "jesa ki tio-money m h" and the Tio-Money repository link. This supersedes the earlier three-operation EAS button: the visible dropdown is now `codespaces_live`, `publish_update`, `publish_draft_update`, `build_preview`.
- Base head: `5040d4f2742a605724cbf230b846649906fe17f3`; Codex remains implementation owner. Unified manual controls live in `expo-pr-preview.yml`; `eas-preview.yml` becomes a same-revision reusable worker, without a separate manual entrypoint. Owner/main/first-attempt gates and separate credential Environments remain.
- Only live mode requires `tk-preview`, permits either Draft state, and reacts to eligible commit pushes. EAS selection omits the shared validator's label requirement explicitly; live callers retain the default requirement. Update/build require ready PRs; Draft OTA requires Draft at every revalidation. PR number and platform remain required inputs.
- As in Tio-Money, both OTA modes use native fingerprints. Normal OTA keeps `tk-preview` channel isolation; Draft OTA publishes only to unmapped `pr-draft-<PR>`, checks channel isolation before/after, validates its artifact and independently resolved native fingerprints, then verifies publication result metadata. The existing SDK-runtime Expo Go card command remains separate.
- Draft helpers and behavioral fixtures are adapted from read-only Tio-Money at `6077e0d8d210060c020319066f021aab23eb3ff1`, with Tanik dashboard/repository paths. Allowed scope additionally includes the shared immutable validator, unified caller, reusable worker, Draft/scope helpers and focused tests. No UI, finance, dependencies, secret values, merge or protection changes.
- Validation evidence and exact published tree/SHA are recorded in PR #4. Native build/signing and live reusable-Action publication remain unverified; owner-reported iPhone Expo Go card launch remains separate evidence.
- Linux Node 24.22.3/npm 11.19.1: all 96 preview tests, TypeScript, Actionlint 1.7.7 on both caller/worker, six relative documentation links and whitespace checks pass. The real managed resolver returns independent 40-character Android/iOS native fingerprints; a native-mode both-platform export passes generic containment and strict Draft bundle validation. Self-review confirms four dispatch choices, no label requirement on EAS selection, retained default live label enforcement, required Draft-state checks, isolated Draft routing, pre/post isolation and same-run artifact use. Workflow execution and native device acceptance are not inferred from these local checks.

## Label-gated automatic work and fresh manual live sessions

- Owner requests no unnecessary automatic Action/Codespace runs without the live tag, explicit manual build/publication, and a manual Live rerun that closes the old owned port/session and restarts after cleanup or session expiry. Base PR head `44dcb6f1fec4ce5fd410cb2f4805163f3b2806eb`; Codex remains implementation owner.
- Replace the all-non-main-push signal workflow with trusted-main `pull_request_target` labeled/synchronize events, job-gated on `tk-preview`, exact owner/sender and same-repository PR before runner allocation. Delete the obsolete signal file and its provenance checks; replace them with delivered-PR event/head checks plus independent live API revalidation. No branch/PR source is executed on the privileged runner. Unlabeled automatic events may produce a GitHub skipped record but allocate no preview job/credentials/Codespace. Required validation CI is outside this gate and remains unchanged.
- Existing manual `--manual` sync already forces a fresh owned process at unchanged SHA, while automatic compatible sync reuses it. Export the existing lifecycle functions for a real synthetic integration test; behavior is unchanged. The test restricts fixture ports to non-system 8084, replaces healthy Metro, then recovers a stopped session with a stale ownership record. Process ownership, safe shutdown and foreign-listener refusals remain enforced. No public port forwarding or arbitrary kill-by-port is added.
- Four manual operations and EAS label-free/Draft-state gates remain unchanged. No automatic EAS build/OTA publication or keepalive timer is introduced. Removing a label stops future automatic work; stopping an already-running session is explicit.
- Allowed paths: unified live workflow, obsolete signal workflow deletion, live authorizer, existing lifecycle exports, eligibility/lifecycle tests, guide and task records. Exact tested tree/SHA and check results are recorded in PR #4. Live Codespace execution, discovery on the physical iPhone and merge/protection bypass remain unverified/unauthorized.
- The real restart fixture exposed a shutdown race: the managed group/port can be clear while the exact exited child is briefly a zombie pending reaping. Shutdown now yields within its existing TERM/KILL budget while that original start-time identity remains a zombie. It never signals/adopts a reused PID. Unit coverage checks the bounded reaping wait; the real isolated process test verifies healthy replacement, old-port release and stale-session recovery, with no remaining fixture process/record.
- Linux Node 24.22.3/npm 11.19.1: 92 tests pass after replacing obsolete signal-provenance tests with trusted PR-event checks and adding real manual-restart/reaping coverage. TypeScript, Actionlint 1.7.7 (ShellCheck/Pyflakes disabled), six relative documentation links and whitespace checks pass. Published source tree and exact-head CI are recorded in PR #4; live GitHub/Codespace execution is still pending.

The [merged delivery record](2026-11-29-main-project-card.md) contains the final main SHA and CI evidence.
