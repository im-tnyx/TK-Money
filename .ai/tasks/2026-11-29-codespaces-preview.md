# Codespaces and EAS preview

| Field | Value |
| --- | --- |
| Status | Ready for review |
| Objective | Manual PR pull/runner tasks, Android/iOS Expo Go live preview, trusted PR auto-sync, internal EAS builds and OTA |
| Implementation owner | Codex |
| Approval evidence | Owner requested reference audits, selected PR #3 reuse and Live + build + OTA, then instructed “Start kare” |
| Branch / base SHA | `feat/codespaces-expo-preview` / `370365b838484749588bac98c3e58861ce44fe02` (foundation PR #3) |
| PR | [Draft PR #4](https://github.com/im-tnyx/TK-Money/pull/4), stacked on foundation PR #3 |

## Required context

- [Repository instructions](../../AGENTS.md), [foundation task](2026-11-29-expo-foundation.md), [preview guide](../../docs/EXPO-PREVIEW.md).
- [Commit attribution guard](2026-11-28-commit-attribution-guard.md) remains pending activation acceptance.

## Scope and decisions

- Separate branch based on PR #3. Preserve Tanik screens/theme and foundation ownership. Add devcontainer, Run Tasks, managed Metro lifecycle, manual exact-PR sync, trusted-main live worker, EAS CLI lock/profile/actions and preview tests/docs. No finance behavior changes.
- Owner screenshot supplies existing Expo owner `tnyx-23`, slug `tanik`, UUID `2c9820da-ab05-4bd8-9cf5-f6c646667cc5`. Public config binds only this project. No independent authenticated Expo API verification. Android package and iOS bundle identifier are not supplied; build selection must fail clearly until approved values and signing exist.
- Reuse Tio-Money live programs and behavioral fixtures from `6077e0d8d210060c020319066f021aab23eb3ff1`; adapt repository identity, runtime config and workflow signal discovery. EAS tooling uses that reference's reviewed pinned CLI graph with overrides. Tio-Money/Tio-Workspace remain read-only.
- Manual tasks preserve editing branches and refuse dirty/divergent/wrong-PR checkouts. Automated sync uses a separately identified preview-only Codespace, secretless signal and eligibility checks, trusted-main SSH scripts, exact source bundle and served-source verification. Preserve inherited editing-Codespace deny rule.
- Secrets are scoped to separate main-restricted GitHub Environments. No Codespace provisioning, live dispatch, EAS publication/build request, project creation, signing changes, merge or protection bypass is performed here.
- Native/config/tooling changes, including this setup itself, are ineligible for privileged PR auto-sync. Foundation/setup need separate review and owner merge authorization before Actions activation.

## Validation and review

- Local Node 24.22.3: 81 preview tests, TypeScript, four theme tests, offline Expo SDK compatibility, Expo public identity, Android/iOS exports and prepared OTA containment verification passed. Actionlint 1.7.7 passed for all four affected workflows; JSON/YAML parsing, changed documentation links and whitespace checks passed. The reviewed EAS CLI graph installs with npm ci and reports version 27.4.1; build help confirms the freeze-credentials option. Published implementation SHA: `f4e45a9480f36f77f8c11d14233b5ad693454042`; GitHub author and committer both verify as `im-tnyx`. Its source tree matches the locally validated files. No live EAS credentials were used.
- Export initially failed because Expo telemetry tried writing the restricted home directory; it passed with `EXPO_NO_TELEMETRY=1` and a temporary Expo state directory. Preview tests need loopback/process permissions and pass with task network permissions.
- Independent review: Unavailable in this single-agent task. Codex self-review and Actionlint are used; formal approval remains pending.
- Live Codespace image/SSH/authentication, Android/iPhone Expo Go/Fast Refresh, signing/build installation/OTA receipt are not verified. Requiredness of checks must be read from active GitHub rulesets before merge. Protected workflow additions/changes are expected to fail the integrity check; do not weaken the guard or grant bypass.

## Handoff

### Owner-requested folder organization

- Owner requested subfolders for the runner scripts and a separate Codespaces group in `.github`. Move manual tools to `scripts/codespaces/`, live worker helpers to `.github/scripts/codespaces/`, and EAS helpers to `.github/scripts/eas/`. Keep workflow YAML entrypoints directly under `.github/workflows/` for GitHub discovery. Existing attribution tooling and pinned EAS CLI files stay in their existing groups.
- Update all imports, repository-root calculations, runtime-input paths, workflow SSH-streaming replacements, tasks and devcontainer/npm commands. This is a path-only refactor; preserve identity, eligibility, credential separation and process ownership checks.
- Validation: all 81 preview tests and Actionlint pass after moving the scripts. Check streamed-program preparation and new paths before publishing to the same Draft PR #4 through im-tnyx.

Local validation is complete. The initial GitHub upload was declined; the owner subsequently specified that all work must use the im-tnyx account. Implementation was published through that exact connection as Draft PR #4 against feat/expo-foundation. Foundation PR #3 remains untouched. After separate review/merges, configure the dedicated Codespace and Environments, provide approved native identifiers, and perform live device/build acceptance.
