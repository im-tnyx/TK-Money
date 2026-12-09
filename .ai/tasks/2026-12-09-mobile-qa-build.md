# Tanik Mobile QA Build

| Field | Value |
| --- | --- |
| Status | Roadmap recorded; QA1a baseline compatibility blocked, implementation and acceptance pending |
| Objective | One manually requested, verified, installable full-app Android QA APK from GitHub Actions that launches without Metro, while preserving Expo Go and EAS preview behavior |
| Implementation owner | ChatGPT for documentation initialization and roadmap; subsequent implementation owner must be recorded before changing build code |
| Coordinating owner | Repository owner |
| Approval evidence | Owner instruction in the TK-Money project, 2026-12-09 IST: reuse PR #33, remove its previous commits, start from main with a new task file following AGENTS.md; earlier discussion approves preserving Expo Go alongside native QA |
| Branch / base SHA | `fix/metro-stop-stale-port` / `b9a1f93084ae2d4ccf72f4b10e6c78650a2e35a3` |
| Last implementation commit | QA0 documentation reset cf1dc5a; no build implementation yet; obtain current roadmap SHA from PR #33 |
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

### Initial implementation overview (historical planning)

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

### Execution roadmap (owner-requested planning, 2026-12-09 IST)

Deliver one reviewed, dependency-ordered slice at a time in the existing PR #33. QA0 is complete; roadmap approval does not imply approval of every future identity, dependency, signing, production storage or merge decision. The Android QA foundation must be independently useful on main without waiting for finance PR #31; integration with that PR's eventual reviewed delivery is a later gate. Keep the existing Expo Go and EAS operations unchanged.

| Stage | Deliverable and ordered work | Exit gate / status |
| --- | --- | --- |
| QA0 | Clean main-based PR and task brief; retire previous archive scope | COMPLETE: [cf1dc5a](https://github.com/im-tnyx/TK-Money/commit/cf1dc5a5408635cdaddce5a20396ec0d873c66bb), one original commit and one task file; main, #26 and #31 verified unchanged at reset |
| QA1a | Reconcile locked Expo baseline: inspect five dependency mismatches below, compare PR #31's compatible versions and coordinate one dependency owner; decide approved correction or wait for reviewed baseline delivery | BLOCKED on baseline compatibility and dependency ownership/approval; next exact task. Require npm ci, Expo install --check, typecheck, existing theme/preview tests and both platform exports on exact corrected source |
| QA1b | Specify Android workflow contract and source admission: one manual entrypoint from trusted main, owner-only, immutable same-repo SHA from reviewed main or an explicitly admitted owner PR, no fork/untrusted input or privileged credentials | Positive and negative admission tests; no automatic build trigger, no workflow dispatch yet |
| QA1c | Establish locked native toolchain and disposable workspace: pin compatible runner, Node/npm, JDK, Android SDK/build tools, NDK, Gradle and required CMake versions from the actual SDK/lock; verify checkout SHA, LFS/assets and npm ci | Reproducible source preparation and native generation without modifying tracked app files or lockfile; fail closed on missing prerequisites |
| QA2a | Define QA app identity and signing BEFORE generating the full native APK; propose separate application ID and label, no production credentials, disabled QA OTA and separate app storage | Owner decision recorded. Debug-key rotation vs stable QA key explicitly addressed. No production identifier or EAS channel changes |
| QA2b | Implement isolated full-app Expo Prebuild and Gradle packaging; determine supported embedded JS strategy and runtime profile, preserve synthetic-only capabilities without relying blindly on __DEV__ | APK contains app JS and required assets; no Metro, dev-client or Codespace required to launch; native modules match selected source, no synthetic gate bypass |
| QA2c | Compile the Android QA APK from admitted source, initially target verified supported physical-device ABI (arm64 preferred; document scope); enforce bounded build time, explicit output and failure handling | Native build and package inspection pass; source SHA and generated native config correspond to admitted source; actual device launch remains QA5 |
| QA3a | Implement verification helper: package ID, app/version, ABI, debug/release status, signing cert fingerprint, ZIP/bundle integrity and SHA-256 | Reject wrong/missing/corrupt APK, wrong identity, bundle/ABI or signing mismatch; no production signing or credentials |
| QA3b | Package and upload only explicit QA APK, checksum and provenance; proposed seven-day retention, SHA/run/attempt-named artifact; include commit, toolchain and signing fingerprint, not secret values | Exact file allowlist, fail on missing output, verified hash and provenance; no DBs, keystores, env files, tokens, source dumps or real records |
| QA4a | Add focused tests for workflow trigger/permissions, owner/SHA admission, isolated configuration, packaging and negative cases; run existing regression suite and inspect protected diff | All applicable exact-head tests pass; no accidental native directories, dependency drift or change to main SDK card, EAS or Codespaces |
| QA4b | Independent source/security review, verify active required App 5032971 attribution and integrity checks, record protected-workflow finding and obtain distinct owner merge decision under existing policy | No bypass or automatic merge; new workflow only manually dispatchable after separately authorized main delivery. Validate pre-merge with safe local/unprivileged runner or documented NOT_RUN; no alternate automatic privileged trigger |
| QA5a | After approved delivery, owner manually dispatches Android from trusted main, records source SHA/run/artifact, verifies download checksum and signing then installs QA APK | First genuine successful artifact build; no reliance on EAS quota, Metro or Codespace for this build |
| QA5b | Physical device matrix: first launch, force-stop/reopen, airplane-mode cold launch, basic navigation, themes and settings persistence; same-package upgrade only when signing continuity permits; test Expo Go live, Projects card and existing EAS separately | Record device/OS/ABI/source SHA, result and synthetic evidence; no uninstall/reset as proof of persistence. NOT_RUN stays open |
| QA6 | Optional separate iOS stage after Android acceptance: macOS/Xcode toolchain, isolated bundle ID, embedded JS, artifact packaging and owner-approved signing/sideload approach | Unsigned IPA is not installable without signing; separate actual iPhone device evidence; no expansion of PR #33 automatically |
| QA7 | Separate native finance activation after integrated account groups and approved secure storage design; SQLCipher, device key management, backup/privacy, identity, migrations, restart/fault injection and production acceptance | Not part of this APK tooling delivery. Synthetic native activation precedes real-data activation. No plaintext fallback or real financial records before all applicable security and device gates |

The older QA1-QA7 overview is refined by this table. In particular QA identity/signing is deliberately decided before building, and artifact verification/review precede the first owner-dispatched device build.

### Required workflow and runtime boundaries

- Intended UI: Actions -> Tanik Mobile QA Build -> Run workflow. Select Android and the approved source selector; resolve exact SHA server-side, display it in build summary. The detailed input names and admission policy are QA1b design outputs, not finalized configuration. No free-form shell interpolation, arbitrary repository checkout, secrets, write tokens, untrusted cache or automatic PR/push/schedule build. Use reviewed code on main for orchestration, read-only build job, pinned action revisions, persist-credentials false; ensure source cannot override admission checks or publish credentials. Validate invalid owner/ref/SHA, fork, stale PR and mismatch cases.
- Single application source and shared UI/domain. Expo Go: synthetic development/live refresh and existing main Projects card. GitHub APK: isolated standalone native QA, embedded bundle, no Metro and no QA OTA initially. EAS: existing preview/internal builds and fingerprint-compatible native OTA. Do not add a second app implementation or modify current EAS project/production app identity. Confirm capability detection does not crash Expo Go; never replace secure storage with a plaintext production fallback.
- Proposed APK distribution is synthetic-only, publicly downloadable by eligible GitHub users, not a production release. No GitHub Releases or stores, production signing, credentials, real-data fixtures, signing-key export, automatic update or production activation in this slice. For repeat install/upgrade testing, signing continuity and the isolated identifier require explicit owner decision; use ephemeral test signing only for fresh-install validation if approved.
- Future path ownership: QA1a package.json/package-lock.json only if explicitly assigned and coordinated with #31; QA1b-QA4 proposed focused workflow, scripts/native, tests/native and docs/MOBILE-QA-BUILD.md plus this brief; generated android/ios trees remain disposable. Check applicable AGENTS.md before entering any path. No shared .ai/current.md, existing CI/EAS/Codespaces scripts, financial domain, persistence, UI or other PR edits without separate scope.
- At each stage, record owner/allowed paths, exact baseline and head, executable test results, skipped checks, findings and next action. Keep Draft until review gates permit transition. Use normal incremental commits and a reviewed squash delivery if authorized; no further history rewrite without separate approval. QA5 post-merge device work is an acceptance follow-up, not a reason to mark the canonical task Done at merge.

### QA1a: immediate baseline blocker and next action

The initial documentation-only candidate `cf1dc5a5408635cdaddce5a20396ec0d873c66bb` has [successful attribution fixtures](https://github.com/im-tnyx/TK-Money/actions/runs/48370470134/job/148541022441), but [Expo mobile checks](https://github.com/im-tnyx/TK-Money/actions/runs/48370469798/job/148541019750) failed at `npx --no-install expo install --check` after locked install succeeded. The later skipped metadata run is not a passing executable run. TypeScript, theme/preview tests and platform bundles were not reached. At inspection on 2026-12-09 UTC the [guard runner](https://github.com/im-tnyx/TK-Money/actions/runs/48370508286/job/148541387270) was in progress; required App results had not appeared. Main remains `b9a1f93084ae2d4ccf72f4b10e6c78650a2e35a3`.

| Dependency | Installed on main candidate | Expected by Expo check |
| --- | --- | --- |
| expo | 58.1.1 | ~58.1.2 |
| expo-router | 58.0.34 | ~58.0.35 |
| expo-status-bar | 58.0.5 | ~58.0.6 |
| react-native | 0.88.1 | 0.88.2 |
| react-native-screens | 4.30.1 | ~4.31.0 |

PR #31 already has a separate compatible dependency candidate (see inspected head linked above), but includes account persistence changes. Do not cherry-pick its finance/SQLite changes, independently rewrite its lockfile, skip the Expo check, or change protected CI to hide this failure. First compare exact lockfiles/manifests and coordinate the dependency delivery with the repository owner; if a separate minimal compatibility update is approved, use the supported Node/npm toolchain and registry-accessible environment to generate and validate the lockfile. If the dependency baseline is delivered separately to main, reconcile PR #33 with verified main using normal reviewed history, not another unauthorized force push. Record the exact successful CI before marking QA1a complete. Read-only QA1b design can proceed in parallel, but no native compile against a known incompatible baseline is accepted.

### Roadmap planning checkpoint

The owner requested the detailed roadmap before starting implementation. Documentation only: update this existing task brief, preserve prior reset evidence, do not create another task/PR/branch. Implementation owner for QA1a and any dependency write must be recorded at start. Project #3 remains PENDING_SYNC; live fields not available. No APK dispatch, actual build, native activation, dependency edit, workflow edit or merge in this checkpoint.

## Validation and review

- Initialization preflight: remote main and PR #33 refs verified; comparison two ahead, zero behind; old PR diff 12 paths. Main tree and root instructions verified. PR #33 open Draft, same-repository head. Main and PR #26/#31 must not be mutated.
- Candidate acceptance: verify sole parent matches main; one added Markdown path only, old commit range replaced, exact file read-back, relative-link targets present, no conflict markers or whitespace errors; preserve existing Draft identity. Reconcile PR description after publication.
- GitHub-only environment: no local checkout, `git diff --check`, declared-toolchain execution, APK build, device test or physical acceptance claimed. Inspect exact-head CI and both required App checks after publication; prior checks do not apply. Independent review: Unavailable in this initialization; separate review and owner merge authorization required.
- Project read/write unavailable; PENDING_SYNC. No board status, issue closure or production readiness claim.

## Handoff

Previous PR #33 archive-reconciliation candidate is retired by explicit owner request. Its earlier delivery and acceptance records on main are unaffected. ChatGPT owns this brief only; record the implementation owner and reviewed next scope before code changes.

Next: QA1a, compare exact main and PR #31 Expo dependency/lockfile inputs and settle ownership of the minimal compatibility correction with the coordinating owner. Then QA1b manual workflow contract. Keep PR #33 Draft. Do not dispatch an APK build, modify other PRs, or enable financial storage in this roadmap checkpoint.
