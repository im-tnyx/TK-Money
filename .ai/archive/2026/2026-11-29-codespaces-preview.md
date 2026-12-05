# Codespaces and EAS preview

| Field | Value |
| --- | --- |
| Status | Merged in PR #4. Device acceptance is tracked separately. |
| Objective | Manual PR pull/runner tasks, Android/iOS Expo Go live preview, trusted PR auto-sync, internal EAS builds and OTA |
| Implementation owner | Codex |
| Approval evidence | Owner requested reference audits, selected PR #3 reuse and Live + build + OTA, then instructed “Start kare” |
| Branch / base SHA | `feat/codespaces-expo-preview` / `8af594934c0763e379583828a8dc086f35730c3a` (`main`) |
| PR | [PR #4](https://github.com/im-tnyx/TK-Money/pull/4), targeting `main` |

## Required context

- [Repository instructions](../../../AGENTS.md), [foundation task](2026-11-29-expo-foundation.md), [preview guide](../../../docs/EXPO-PREVIEW.md).
- [Commit attribution guard](../../tasks/2026-11-28-commit-attribution-guard.md) remains pending activation acceptance.

## Scope and decisions

- Separate branch based on PR #3. Preserve Tanik screens/theme and foundation ownership. Add devcontainer, Run Tasks, managed Metro lifecycle, manual exact-PR sync, trusted-main live worker, EAS CLI lock/profile/actions and preview tests/docs. No finance behavior changes.
- Owner supplies existing Expo owner `tnyx-23`, slug `tanik`, UUID `2c9820da-ab05-4bd0-9cf5-f6c646667cc5`, corrected by the owner on 2026-11-29 after a UUID transcription mismatch. Public config binds only this project. No independent authenticated Expo API verification. Android package and iOS bundle identifier are not supplied; build selection must fail clearly until approved values and signing exist.
- Reuse Tio-Money live programs and behavioral fixtures from `6077e0d8d210060c020319066f021aab23eb3ff1`; adapt repository identity, runtime config and workflow signal discovery. EAS tooling uses that reference's reviewed pinned CLI graph with overrides. Tio-Money/Tio-Workspace remain read-only.
- Manual tasks preserve editing branches and refuse dirty/divergent/wrong-PR checkouts. Automated sync uses a separately identified preview-only Codespace, secretless signal and eligibility checks, trusted-main SSH scripts, exact source bundle and served-source verification. Preserve inherited editing-Codespace deny rule.
- Secrets are scoped to separate main-restricted GitHub Environments. No Codespace provisioning, live dispatch, EAS publication/build request, project creation, signing changes, merge or protection bypass is performed here.
- Native/config/tooling changes, including this setup itself, are ineligible for privileged PR auto-sync. Foundation/setup need separate review and owner merge authorization before Actions activation.

## Validation and review

- Local Node 24.22.3: 81 preview tests, TypeScript, four theme tests, offline Expo SDK compatibility, Expo public identity, Android/iOS exports and prepared OTA containment verification passed. Actionlint 1.7.7 passed for all four affected workflows; JSON/YAML parsing, changed documentation links and whitespace checks passed. The reviewed EAS CLI graph installs with npm ci and reports version 27.4.1; build help confirms the freeze-credentials option. Published implementation SHA: `f4e45a9480f36f77f8c11d14233b5ad693454042`; GitHub author and committer both verify as `im-tnyx`. Its source tree matches the locally validated files. No live EAS credentials were used.
- Export initially failed because Expo telemetry tried writing the restricted home directory; it passed with `EXPO_NO_TELEMETRY=1` and a temporary Expo state directory. Preview tests need loopback/process permissions and pass with task network permissions.
- Independent review: Unavailable in this single-agent task. Codex self-review and Actionlint are used; formal approval remains pending.
- Live Codespace image/SSH/authentication, Android/iPhone Expo Go/Fast Refresh, signing/build installation/OTA receipt are not verified. Requiredness of checks must be read from active GitHub rulesets before merge. Protected workflow additions/changes are expected to fail the integrity check; do not weaken the guard or grant bypass.

## Implementation handoff before merge

### Owner-requested folder organization

- Owner requested subfolders for the runner scripts and a separate Codespaces group in `.github`. Move manual tools to `scripts/codespaces/`, live worker helpers to `.github/scripts/codespaces/`, and EAS helpers to `.github/scripts/eas/`. Keep workflow YAML entrypoints directly under `.github/workflows/` for GitHub discovery. Existing attribution tooling and pinned EAS CLI files stay in their existing groups.
- Update all imports, repository-root calculations, runtime-input paths, workflow SSH-streaming replacements, tasks and devcontainer/npm commands. This is a path-only refactor; preserve identity, eligibility, credential separation and process ownership checks.
- Validation: all 81 preview tests and Actionlint pass after moving the scripts. Check streamed-program preparation and new paths before publishing to the same Draft PR #4 through im-tnyx.

Local validation is complete. The initial GitHub upload was declined; the owner subsequently specified that all work must use the im-tnyx account. Implementation was published through that exact connection as Draft PR #4 against feat/expo-foundation. Foundation PR #3 remains untouched. After separate review/merges, configure the dedicated Codespace and Environments, provide approved native identifiers, and perform live device/build acceptance.


## Main reconciliation — 2026-11-29

- Owner requested resolving PR #4 against latest main, retargeting it, rerunning tests/checks/review, then activating Codespaces/Expo after merge approval. Codex remains implementation owner. Initial head: `22e62a223d009d6df63a82a9155258789de0685f`; main: `8af594934c0763e379583828a8dc086f35730c3a`. Preserve both histories with a merge commit, without force-pushing.
- Six conflicts resolved: retain main's foundation evidence, iPhone sign-in guidance, base-edit CI trigger and explicit Android/iOS exports; retain preview scripts, expo-updates and its existing lockfile. Refresh current-task and preview documentation. App screens, theme and finance behavior match main.
- Linux Node 24.22.3/npm 11.19.1: locked installs, 81 preview tests, 4 theme tests, TypeScript, offline Expo dependency compatibility, explicit Android/iOS exports, OTA bundle containment, 501 attribution fixtures, 18 integrity fixtures, Actionlint 1.7.7 (ShellCheck disabled), and whitespace checks passed. EAS CLI reports 27.4.1. Final commit SHA and remote CI outcomes are recorded in PR #4 because this brief is part of that commit.
- Security self-review covered immutable selection, main-owned privileged workflows, credential separation, ownership/locking, source probes and EAS publication gates. App audit reports 25 moderate package entries propagated from one minimatch advisory GHSA-g3hv-75wg-m249, no high/critical findings. The existing foundation disposition remains relevant: fingerprint uses default optimization level 1; vulnerable preprocessing requires >=2. EAS tooling audit reports two low package entries from jsdiff GHSA-73rr-hh4g-fpgx; inspected EAS fingerprint use calls diffLines, not affected parsePatch/applyPatch. Neither graph is claimed vulnerability-free; retain pinned graphs and monitor compatible upstream fixes. Owner risk disposition remains pending.
- Active rulesets 28285552 and 28328823 require App 5032971's attribution and integrity checks. Main protection has no bypass; integrity has an admin PR-only bypass. Workflow additions intentionally trigger integrity; no guard weakening, protection changes or bypass performed. Mobile and fixture workflows are validation evidence but are not listed as required status checks in these rulesets.
- Review type: Codex self-review, not independent approval. Formal author self-approval is unavailable through the same im-tnyx connection. No prior review threads existed at the start. Physical Android/iOS launch, Fast Refresh, live Codespace/Expo authentication, EAS signing and OTA delivery remain unverified.
- Owner supplied Codespace `studious-system-q7wgpqqg9rwp3rqp` and reported Expo Go login. Its repository, immutable ID, preview-only display name and CLI account still need verification before automation. PR #4 contains tooling changes and is intentionally ineligible for the privileged source-only auto-sync workflow.
- Next action: inspect exact-head GitHub checks/reviews, resolve merge gates with action-specific owner authorization, then verify the supplied Codespace and activate the approved Expo Go flow. No merge or live activation is claimed.

## PR #4 audit fixes — 2026-11-29

- Owner instruction: “You are working in tk-money go to merge ready” authorizes fixing the two audited P2 findings, publishing to the existing PR branch and preparing review evidence. Codex remains implementation owner. Starting PR head: `1262d9c92a638ba19f30f045acd198620fee79ee`; base: `8af594934c0763e379583828a8dc086f35730c3a`. The original `/workspace/TK-Money` checkout stays untouched; work uses an isolated temporary checkout.
- Allowed changes: served-source probe, managed Metro lifecycle, focused preview regression tests, preview guide, this brief and current-task pointer. App screens, dependencies, Expo identity, protected workflows and guard settings remain unchanged.
- For docs/assets/tests-only or deletion-only PRs, require at least one served app module and verify all returned app source against the selected Git revision. Do not invent affected-module evidence. Surviving changed source still requires an affected module in the bundle. Stale content, deleted modules present in a map, empty app maps and moved checkouts fail closed. Asset delivery and device rendering remain separate acceptance checks.
- Local startup failures now use the same verified cleanup as streamed startup. Local Restart/Stop can clear dead records only after the existing process, group, port and unchanged-record checks pass. PID reuse, foreign listeners and concurrent record replacement remain terminal failures.
- Regression coverage includes source evidence for non-module/deletion changes, stale and missing module rejection, a real synthetic managed child exiting before tunnel readiness, and local Stop clearing a dead record without workflow configuration. On Linux, Node 24.22.3/npm 11.19.1: all 84 preview tests, four theme tests, TypeScript, trusted streamed-program syntax, seven changed-document relative links and whitespace checks pass. Actionlint was unavailable in this checkout; workflow YAML is unchanged by these fixes. Final-head mobile bundles and App-check results are recorded in PR #4 after publication. Physical devices, external authentication and EAS publication were not exercised.
- Review type for these fixes is Codex self-review plus deterministic tests; no independent or formal GitHub approval is claimed. Required App checks, review threads and owner merge/bypass authorization must be verified on the final head. Live Codespace/device/signing/OTA acceptance and dependency risk disposition remain pending. No merge or activation is authorized by this readiness request.

## Owner-corrected Expo project ID — 2026-11-29

- Owner reports the iPhone Projects card remains grey despite a healthy Codespace tunnel and supplies Tanik's existing project details: owner `tnyx-23`, slug `tanik`, ID `2c9820da-ab05-4bd0-9cf5-f6c646667cc5`. This corrects the earlier transcription with `4bd8`. Treat the supplied value as owner-reported; no authenticated Expo API lookup is available in this environment.
- Codex remains implementation owner. Base reviewed PR head: `2cd4faee822d677ea63ff13bcb0e0517369f111f`. Scope is the corrected public config, the manual/served-source/EAS identity gates, existing identity tests, preview guide and task records, published to PR #4's existing branch. The unrelated main checkout is preserved.
- Keep owner, slug, native identifiers, fingerprint policy, dependencies, workflow YAML, app UI and financial behavior unchanged. An existing-project identity correction does not establish iPhone launch, publish an update/build, enable a Projects card, or authorize merge/bypass.
- Linux Node 24.22.3/npm 11.19.1: all 84 preview tests, TypeScript, resolved Expo public config, relative documentation links and whitespace checks pass. Public config resolves owner `tnyx-23`, slug `tanik`, corrected project ID and matching updates URL; the EAS regression rejects the former UUID. Self-review covers every runtime identity gate. The tested source tree and exact published revision are recorded with PR #4. Workflow YAML, lockfiles and UI source are unchanged, so prior device-independent UI checks remain evidence only for their earlier revisions; new-head mobile CI must be checked separately. Authenticated `eas project:info`, physical iPhone launch and Projects-card behavior remain pending owner-side evidence.

The [merged delivery record](2026-11-29-main-project-card.md) contains the final main SHA and CI evidence.
