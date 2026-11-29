# Expo foundation

| Field | Value |
| --- | --- |
| Status | Ready for review |
| Objective | Open Tanik splash and blank home through Expo Router with System, Light, and Dark themes |
| Implementation owner | Codex |
| Approval evidence | Owner requested the PR #3 architecture setup in this conversation on 2026-11-29 |
| Branch / base SHA | `feat/expo-foundation` / `adb09cb92dd94c634f5d70526bb3ac530456c72d` |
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

## Main reconciliation — 2026-11-29

- Approval: the owner requested "Go for safly reconcile" after confirming that current `main` should merge into the PR #3 branch. This authorizes reconciliation and publishing the updated PR branch; it does not authorize merging PR #3 into `main` or changing protection settings.
- Implementation owner: Codex for this reconciliation; existing foundation ownership remains Codex. Original PR head: `941e2640aa4207a784e33aac6a210abd4a23c7de`. Incoming `main`: `adb09cb92dd94c634f5d70526bb3ac530456c72d`. Use a merge commit without rewriting published history.
- Allowed writes: resolve `.ai/current.md`, update the two task briefs with reconciliation evidence, and incorporate `main` unchanged. The app source, theme, dependency lockfile and workflow implementations remain unchanged from their respective parents.
- Resolve the single conflict by keeping Expo foundation as the primary task and linking pending guard activation. Do not archive the guard task or mark its acceptance complete.
- Acceptance: both original heads are ancestors of the reconciled commit; no unresolved conflicts; app files match the original PR head; incoming guard code matches `main`; local applicable checks pass. Verify CI on the published head: attribution should pass, while integrity should report the protected `.github/workflows/mobile.yml` addition.
- Independent reconciliation review is deferred; this change receives Codex self-review. Android/iOS Expo Go device launches and owner authorization to merge PR #3 remain pending.
- Local validation of the reconciled tree passed on Linux with Node 24.22.3, npm 11.19.1, Bash 5.2.37 and Git 2.56.1: clean locked install using a writable `/tmp` npm cache, TypeScript, all four theme tests, offline Expo dependency check, Android/iOS exports, 501 attribution/freshness fixtures, 18 integrity fixtures, Bash syntax, six YAML files and 23 relative context links. Offline dependency validation is limited to bundled SDK metadata; online dependency validation and physical device launches are not established by these results. The initial install cache and theme-runner IPC restrictions were resolved without changing tracked files.
- Reconciled and locally tested merge commit: `4c5ffa0209daa299745b72cd46c810cd0a185d57`, with both original heads retained as parents. The full `main..merge` attribution scan and remote-main freshness check passed. Integrity returned the expected exit 1 for the sole protected change `.github/workflows/mobile.yml`; this is a policy finding, not a technical execution failure. All files outside the three context documents matched a parent blob. This evidence update changes documentation only; verify App-owned checks on the final published PR head.

## PR review fixes — 2026-11-29

- Owner approval: "Ci 3 ka kaam aage badhaye fix krke" authorizes addressing the three findings in [iPhone setup review](https://github.com/im-tnyx/TK-Money/pull/3#issuecomment-7253689406) and [mobile CI review](https://github.com/im-tnyx/TK-Money/pull/3#issuecomment-7254346378). Implementation owner: Codex. Base PR head: `370365b838484749588bac98c3e58861ce44fe02`; allowed writes: README, mobile workflow, this brief and the current-task pointer. No app code, dependency, guard implementation, protection-setting or merge changes are in scope.
- README documents same-account Expo CLI/Expo Go sign-in before physical-iPhone QR launch, account inspection, and tunnel use across networks. Expo tooling authentication does not add app authentication.
- Mobile CI retains opened/synchronize/reopened triggers and adds edited events. The job runs on edits only when the base changes; title and body edits skip it. Explicit Android and iOS export targets replace configuration-dependent `all`, including in local validation instructions.
- Identity correction was separately owner-approved after reconciliation. Replacement mapping: `4c5ffa0` → `a687ba95c132ea17cc5e48718c6b5b03ddd22156`; `3cbf4ee` → `370365b838484749588bac98c3e58861ce44fe02`. Trees and original parents were preserved; historical test evidence above remains associated with its original revisions. Both replacement commits map author and committer to `im-tnyx`.
- Acceptance: workflow syntax and event filtering validate; explicit exports succeed with both platforms and reject a missing Android or iOS target; README setup matches Expo guidance; final published head passes mobile, fixture and attribution checks. Integrity remains an expected protected-workflow failure. Re-review the new head; prior owner comments are findings, not final approval.
- Physical Android/iOS launches, preference failure/recovery checks and the dependency-advisory triage requested in [earlier review](https://github.com/im-tnyx/TK-Money/pull/3#pullrequestreview-6101823623) remain pending. This follow-up does not claim independent approval, completed guard activation or authorization to merge.
- Local validation: Actionlint 1.7.7 passed on the changed workflow (official release checksum verified; ShellCheck integration disabled). YAML, seven relative links and `git diff --check` passed. Explicit Android/iOS export succeeded on Node 24.22.3. SDK 58's installed export resolver accepted both explicit targets and rejected missing Android and missing iOS; the previous `all` selector accepted each single-platform configuration, reproducing the coverage gap. The event condition was manually checked for push, opened/synchronize/reopened, edited-base and title/body-only edits; live retarget events were not fabricated. App and dependency files are unchanged. Verify mobile, fixture and App results on the published commit; broader source tests remain part of mobile CI.
