# Tanik Mobile QA Build

| Field | Value |
| --- | --- |
| Status | In progress: clean task initialization; implementation and acceptance pending |
| Objective | One manually requested, verified, installable full-app Android QA APK from GitHub Actions that launches without Metro, while preserving Expo Go and EAS preview behavior |
| Implementation owner | ChatGPT for this documentation initialization; subsequent implementation owner must be recorded before changing build code |
| Coordinating owner | Repository owner |
| Approval evidence | Owner instruction in the TK-Money project, 2026-12-09 IST: reuse PR #33, remove its previous commits, start from main with a new task file following AGENTS.md; earlier discussion approves preserving Expo Go alongside native QA |
| Branch / base SHA | `fix/metro-stop-stale-port` / `b9a1f93084ae2d4ccf72f4b10e6c78650a2e35a3` |
| Last implementation commit | No build implementation yet; obtain exact documentation candidate SHA from PR #33 |
| PR | [Draft PR #33](https://github.com/im-tnyx/TK-Money/pull/33); retain existing branch name solely to preserve PR identity |
| Tracking Issue / Project item | Standalone PR #33; existing [#7](https://github.com/im-tnyx/TK-Money/issues/7), [#8](https://github.com/im-tnyx/TK-Money/issues/8), [#9](https://github.com/im-tnyx/TK-Money/issues/9), [#28](https://github.com/im-tnyx/TK-Money/issues/28) are related, non-closing references; no duplicate issue |
| Project status / metadata | Live standalone item, status and other fields unavailable; do not infer priority, module, sprint, milestone or assignee |
| Project sync | PENDING_SYNC, 2026-12-09 UTC; connector exposes no Project item operations. Intended: reconcile existing PR #33 by exact URL and In Progress status after scope/ownership verification; no Project mutation |
| Local sync | PENDING_SYNC: remote-only session; local worktree and unpublished changes unavailable |

## Required context

- [Agent instructions](../../AGENTS.md), [AI context](../README.md), [current pointer](../current.md), [Project guide](../../.github/PROJECTS.md), [PR template](../../.github/PULL_REQUEST_TEMPLATE.md), [review guide](../../.github/REVIEW_GUIDE.md), [security policy](../../SECURITY.md), [attribution guard](../../docs/commit-attribution-guard.md).
- [Expo preview](../../docs/EXPO-PREVIEW.md), [native preview acceptance](../../docs/NATIVE-PREVIEW-ACCEPTANCE.md), [package manifest](../../package.json), [Expo config](../../app.config.js), [project identity](../../config/expo-project.json), [EAS profile](../../eas.json).
- Reference only: [Tio Mobile QA Build workflow](https://github.com/im-tnyx/tio-world/blob/main/.github/workflows/mobile-qa-build.yml) and [QA documentation](https://github.com/im-tnyx/tio-world/blob/main/apps/app/README.md). It is a Flutter workflow, not code to copy into Expo. Manual platform choice, explicit artifact allowlist, SHA-256, provenance, and seven-day retention are useful patterns.
- [PR #31 storage diagnostic workflow at inspected head](https://github.com/im-tnyx/TK-Money/blob/e71a0f764e968cd73e0d54c7a33b806b5092705a/.github/workflows/storage-diagnostic-apk.yml) builds a separate arm64 SQLCipher diagnostic fixture, not the full Tanik app. Its native toolchain, embedded-bundle and APK verification approach can inform the full-app design without importing PR #31 changes.
- Main's verified tree has 394 entries, only root AGENTS.md, no committed android/ios trees. Main uses Expo SDK 58, React Native 0.88.1, Node ^24.3.0, no expo-sqlite dependency; PR #31 has a distinct candidate dependency/runtime set. Do not claim main can exercise PR #31's account persistence.

## Scope and decisions

### Current approved initialization

- Replace only PR #33's two previous unmerged commits with one new documentation commit whose sole parent is verified main. The previous archive-reconciliation scope is retired from this PR, not delivered, approved or marked Done. Old head: [c3a25a52](https://github.com/im-tnyx/TK-Money/commit/c3a25a52d82820323644ea82f923142aae2a6138); earlier commit [687d9ced](https://github.com/im-tnyx/TK-Money/commit/687d9ceda02bb220d6eac3bbed82ff87682c58b9). Twelve prior changed documentation paths must be absent from the new PR diff. Existing main records remain untouched; old commit references are historical, not a guarantee of indefinite object retention.
- Authorized write path for this checkpoint: this brief only. Use a single lease-guarded ref replacement on `fix/metro-stop-stale-port`; no intermediate empty PR, new branch, new PR, branch rename/deletion, main write, merge or ruleset bypass. Keep Draft. PR #31 and PR #26 are separately owned and unchanged by this task. Preserve the shared current pointer and unrelated task briefs.
- Future implementation is staged; this commit does not change or authorize release signing, native production storage, dependency upgrades, cloud access or production activation.

### Proposed implementation sequence

| Stage | Scope / acceptance |
| --- | --- |
| QA1 | Verify exact locked Expo toolchain and native SDK requirements from selected source; design one manual workflow from trusted main; exact same-repository source SHA admission and owner authorization; no secrets or automatic PR build |
| QA2 | In disposable build workspace, use Expo Prebuild and a suitable Gradle variant with embedded JS; verify actual standalone launch without Metro or Codespace. Do not assume a default debug APK bundles JS or that a release bundle preserves __DEV__ synthetic gates |
| QA3 | Decide isolated QA application identifier, label, signing/key continuity and storage separation with owner before implementation. Preserve production identifier com.tanik.tio, Expo/EAS project identity, existing runtime fingerprints and channels. Disable QA OTA unless separately approved. A per-run debug key cannot guarantee in-place upgrades; no destructive uninstall as an acceptance shortcut |
| QA4 | Validate exact SHA, package identity, ABI, signing certificate and embedded bundle; explicit APK, SHA-256 and provenance uploads, proposed seven-day retention; no secrets, signing files, raw sensitive logs, DBs or real records |
| QA5 | On physical Android device verify installation, cold launch with Codespace stopped, offline operation, restart and same-package upgrade where signing policy permits. Verify Expo Go live and Projects card and existing EAS behavior remain unchanged |
| QA6 | Later iOS QA build, subject to separate platform/signing/sideload approval; an unsigned IPA is not directly installable without signing |
| QA7 | Separately scoped native storage security and account activation: only after integrated account groups, approved SQLCipher/key/backup/migration/recovery policies and actual device evidence. QA APK success is not production approval |

- Proposed future write paths (not modified here): `.github/workflows/mobile-qa-build.yml`, focused `scripts/native/` QA helpers, `tests/native/` QA build tests, `docs/MOBILE-QA-BUILD.md`, this brief; any native config or dependency change requires explicit scoped review. Prefer an isolated generated native project, not committed generated native directories.
- Preserve one application source/UI/domain codebase. Expo Go remains the synthetic development lane, GitHub QA APK the isolated standalone native test lane, and existing EAS preview the separate compatible OTA lane. Missing native capability must fail closed for financial storage, never silently fall back to plaintext. Account-specific QA uses synthetic data only; no real finance records.
- TK-Money is public; do not treat Actions artifacts as private. Use least-privilege contents:read, no privileged secrets in source build jobs, no pull_request_target execution of PR-controlled code, no arbitrary untrusted ref execution with write credentials. Pin actions and toolchain; preserve existing main auto SDK card publication, Codespaces Live and all EAS operations.
- Workflow changes are protected by the attribution integrity guard; active rulesets 28285552 and 28328823 target the default branch. Future legitimate workflow edits require independent exact-head review, App 5032971 attribution evidence and owner-specific authorization under the existing guard policy. Do not bypass/change protection in this task. Manual dispatch of a new workflow requires it on the default branch; plan validation without merging or dispatching unauthorized builds.

## Validation and review

- Initialization preflight: remote main and PR #33 refs verified; comparison two ahead, zero behind; old PR diff 12 paths. Main tree and root instructions verified. PR #33 open Draft, same-repository head. Main and PR #26/#31 must not be mutated.
- Candidate acceptance: verify sole parent matches main; one added Markdown path only, old commit range replaced, exact file read-back, relative-link targets present, no conflict markers or whitespace errors; preserve existing Draft identity. Reconcile PR description after publication.
- GitHub-only environment: no local checkout, `git diff --check`, declared-toolchain execution, APK build, device test or physical acceptance claimed. Inspect exact-head CI and both required App checks after publication; prior checks do not apply. Independent review: Unavailable in this initialization; separate review and owner merge authorization required.
- Project read/write unavailable; PENDING_SYNC. No board status, issue closure or production readiness claim.

## Handoff

Previous PR #33 archive-reconciliation candidate is retired by explicit owner request. Its earlier delivery and acceptance records on main are unaffected. ChatGPT owns this brief only; record the implementation owner and reviewed next scope before code changes.

Next: QA1, design and validate the Android-only manual full-app build workflow and QA identity/signing decision against the locked main baseline. Do not dispatch an APK build, modify other PRs, or enable financial storage as part of initialization. Keep PR #33 Draft.
