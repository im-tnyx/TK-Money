# Tanik preview from Codespaces

This setup builds on TK-Money foundation PR #3. The app is **Tanik**, linked to the existing owner-provided Expo project `@tnyx-23/tanik`, ID `2c9820da-ab05-4bd0-9cf5-f6c646667cc5`. The owner corrected the previously recorded UUID on 2026-11-29. The public identifiers are recorded in `config/expo-project.json`; no new Expo project is created. The GitHub repository remains `im-tnyx/TK-Money`.

## Folder layout

```text
config/
  expo-project.json      # Shared Expo project identity and native app identifiers
scripts/
  codespaces/            # Manual PR pull and managed Expo runner
  attribution-guard/     # Existing guard tooling
.github/
  scripts/
    codespaces/          # Trusted PR selection, ownership, source sync and probes
    eas/                 # EAS selection, channel and bundle checks
  preview-eas-cli/        # Locked EAS CLI dependencies
  workflows/              # GitHub requires workflow entrypoints here
```

If an existing Codespace predates the project config move, fast-forward its clean checkout on the PR branch with `git pull --ff-only` before using the preview sync task. This updates the sync helper and project config together.

## Manual Codespace and Run Tasks

1. Create a Codespace on the branch containing this setup and the app. Before this setup merges, use `feat/codespaces-expo-preview`; `main` already contains the app foundation. Node 24, Python 3, Git, Git LFS, GitHub CLI and `flock` are needed. The devcontainer builds on the existing Node 24 Bookworm image, installs Git LFS from Debian at image-build time, installs the committed npm lock and provides SSHD.
2. In its private terminal run `npx expo login --no-browser`, then `npx expo whoami`; require `tnyx-23`. The initial automatic startup can fail before login; rerun Start afterward.
3. Open **Terminal → Run Task → Start Expo Runner**. It starts one managed `expo start --tunnel --go` server. **Expo Runner Status**, **Restart Expo Runner** and **Stop Expo Runner** control only the verified project-owned process. A foreign listener or uncertain PID stops recovery rather than killing another process.
4. On Android and iPhone install SDK-58-compatible Expo Go and sign in as `tnyx-23`. Open Tanik in Development Servers, or use the current deep link/QR privately from the Expo session. A grey Projects card is not proof that a live server exists. Opening the phone app does not wake a stopped Codespace.
5. Use **Pull Latest PR**, enter the open owner-authored TK-Money PR number. An editing checkout must already be on that PR's branch; a clean detached preview checkout can select another PR. The task refuses dirty work, another editing branch, a divergent branch, wrong origin, stale fetch or a target lacking preview tooling. It fetches the exact PR SHA and synchronizes under the Metro lifecycle lock. Matching UI changes reuse Metro; changed runtime inputs install locked dependencies and restart the verified owned process.

Keep the Codespace running while using Expo Go. Compute/storage billing applies; stop it when finished. Logs at `~/.cache/tk-money-expo-preview/metro.log` may contain signed tunnel links: inspect privately. Metro ports 8081–8085 are private and not automatically forwarded. Use synthetic data only.

Pull Latest PR allows 30 seconds for each metadata call, 2 minutes for fetch, 1 minute for lifecycle preflight and 15 minutes for dependency synchronization plus Metro startup. Install progress streams to the terminal; the managed install itself has a 10-minute limit. A failed install does not record dependency readiness or start a new server.

### Recovery-mode Codespace

If Codespaces reports a container error and `node: command not found`, the recovery shell cannot run Expo or EAS. Closing/reopening its terminal does not rebuild the container. The earlier `javascript-node:1-24-bookworm` image tag returned HTTP 404; the corrected `javascript-node:24-bookworm` tag and the declared SSHD feature returned HTTP 200 from their public registries on 2026-11-29. This confirms a configuration fault, not a successful container rebuild.

In the existing checkout, confirm `git status --short`, the selected preview branch and any unsaved work before `git pull --ff-only`. Then open the Command Palette and choose **Codespaces: Rebuild Container**. After a successful rebuild, check `node --version`, `git lfs version`, `npm run preview:start` and the current Expo Go link. If recovery mode persists, inspect **Codespaces: View Creation Log** for the failed step; do not change home-directory permissions or install an ad-hoc Node into the recovery shell. This environment failure does not establish whether past EAS builds exist.

Project linking and a healthy Metro probe do not prove that the iPhone can open the app or that the grey Expo Go Projects card has a compatible launch target. For an authenticated project lookup, use the pinned CLI after installing its lockfile: `npm ci --prefix .github/preview-eas-cli`, then `.github/preview-eas-cli/node_modules/.bin/eas project:info`. Verify the existing account/project and ID above; do not initialize another project. Use the live Development Server/current QR for Metro. The EAS pipeline below publishes fingerprint-runtime updates for matching installed EAS builds; these are not an Expo Go Projects-card activation mechanism. See [Expo Update compatibility](https://docs.expo.dev/build/updates/#previewing-updates-in-development-builds).

Failed startup cleans up only the verified managed process and record. If Metro exits later and leaves a stale record, use **Restart Expo Runner** or **Stop Expo Runner**: these clear it only after rechecking that its process group and port are free. Reused PIDs, foreign listeners and changed records still stop recovery.

## Expo Go iPhone Projects card

Expo Go's iPhone [project row](https://github.com/expo/expo/blob/main/apps/expo-go/ios/Client/SwiftUI/Rows/ProjectRow.swift) dims the project name when its returned branches have no iOS updates. The [Home tap handler](https://github.com/expo/expo/blob/main/apps/expo-go/ios/Client/SwiftUI/Views/ProjectsSection.swift) returns without launching in that state. A Metro session is independent of this published-update inventory.

After this setup merges, the Projects card follows successful `main` pushes automatically as described below. For an explicit retry/repair, use a clean checkout at the **latest remote main commit** in an authenticated Codespace:

```sh
npm ci --prefix .github/preview-eas-cli
npm run preview:publish:expo-go -- --check
npm run preview:publish:expo-go
```

The check is local and publishes nothing, and remains available on a feature checkout. Actual publication verifies a clean checkout at the latest remote `main` commit before and after writing; feature-branch testing uses the existing live preview instead of overwriting the shared Projects card. The publisher reads the first two branches using the pinned EAS CLI, then publishes platform `all` (Android and iOS) in Expo environment `preview`. If the first branch already belongs to `expo-go-preview` or `expo-go-preview-<UUID>`, it reuses that branch. Otherwise it creates a fresh `expo-go-preview-<UUID>` branch so the card can select a compatible SDK update first. It does not assume updating an older branch changes its order. Only that subprocess sets `TANIK_EXPO_GO_PREVIEW=1`, selecting the `sdkVersion` runtime policy (`exposdk:58.0.0` for the current SDK). Normal EAS build/OTA configuration keeps the fingerprint policy and `tk-preview` routing. No channel is changed, branch deleted/renamed or native build requested.

The publisher verifies the selected branch is first afterward and that each selected platform has a latest update with the expected SDK runtime, exact clean main commit, update ID and group ID. Already-aligned updates skip a duplicate publication. It prints only safe identifiers. A new first branch requires `all`; a single-platform repair would leave the other platform without a first-branch launch target. Once the SDK branch is first, `--platform android` or `--platform ios` remains available for an individual refresh from main. If the post-check fails after a possible publication, inspect the reported branch before retrying; the command never loops publications automatically.

### Bright Projects card does nothing after clearing History

The owner reproduced this on iPhone: History launches Tanik, but clearing History leaves a bright Projects card whose tap does nothing. Authenticated inventory showed first branch `tk-preview` with no iOS update and second branch `expo-go-preview` with an `exposdk:58.0.0` iOS update. Current iPhone [Home query](https://github.com/expo/expo/blob/main/apps/expo-go/ios/Client/SwiftUI/GraphQL/Queries.swift) returns two branches. The [tap handler](https://github.com/expo/expo/blob/main/apps/expo-go/ios/Client/SwiftUI/Views/ProjectsSection.swift) computes availability from any branch but opens only the first branch's first iOS update, explaining the bright-card/no-op state.

The owner confirmed reopening now works after the initial repair. For another explicit repair after setup merge, run `npm run preview:publish:expo-go -- --platform all` from a clean latest-main checkout in the authenticated Codespace. This repairs the published SDK preview; it does not publish native OTA. After successful first-branch verification, refresh Expo Go Home, clear History again and open Tanik through Projects. A future native/Draft operation that introduces a newer branch can change card ordering again; rerun the publisher from current main to repair it, or let the next successful main publication do so. Native APK/IPA installation remains a separate acceptance check.

After successful publication, verify the returned project, first branch, selected platforms, main commit and SDK runtime. Refresh the Expo Go Home screen and tap Tanik. Published-update launch needs an Expo Go build supporting the project's SDK; the card becoming bright alone does not prove runtime compatibility or successful launch. PR pushes and Metro edits do not publish the SDK card; successful main pushes do. Published preview launch is independent of the Codespace's Metro lifecycle.

### Automatic Projects-card alignment after merge

After this PR is reviewed and owner-authorized for merge, a merge/push to `main` runs the existing **Expo mobile checks** workflow. Once validation passes, its main-only steps export Android+iPhone SDK previews without Expo credentials and upload a SHA-named artifact. A separate **Publish main Expo Go Projects card** job uses the existing `tk-money-eas-preview-trusted` Environment and its `EXPO_TOKEN`. Locked app/CLI installs and artifact download run without that token; only the final publisher receives it, using `--skip-bundler` with this run's prepared bundles. The artifact records the source SHA, SDK and linked project identity.

The main publisher checks exact repository, event/ref/SHA, origin, clean Git state and latest remote main before/after publication. Obsolete queued pushes skip publication, in-progress writes are not canceled, and repeated runs skip already-current clean updates. The Action summary records the main SHA, SDK branch, both runtimes and update/group IDs. Refresh or reopen Expo Go to load that published revision. If main advances during publication, the run refuses to claim alignment; the newer main run must complete.

This is the owner's explicit exception to manual-only publication: main merges update the shared SDK card automatically, without a label, Codespace wake or native build. PR branch testing uses explicit owner-dispatched live preview; the five manual operations remain separate from Projects-card publication. The card reflects the **latest successful main publication**, not an unfinished/failed workflow or an instantaneous phone reload. No automatic PR SDK publication, APK/IPA build, store submission or periodic keepalive is added.

### Publish from GitHub Actions

Once this setup is reviewed and merged to `main`, open **Actions → TANIK EAS PREVIEW → Run workflow**. Select `main`, enter an open owner-authored source-only PR number, choose an operation and platform (`all`, `android`, `ios`). There is one manual entrypoint with five operations. A positive PR number is required for live and EAS; the stop operation ignores PR number and platform:

| Operation | PR state | Label | Result |
| --- | --- | --- | --- |
| `codespaces_live` | Draft or ready | None required | Live Expo Go for one explicitly activated PR; compatible pushes refresh automatically while the session runs; dispatch again for a fresh session or another PR |
| `codespaces_stop` | Not required | None required | Stop the Codespace and its running processes; verify Shutdown without waking it |
| `publish_update` | Ready | None required | Fingerprint OTA on `tk-preview` for a matching installed EAS preview app |
| `publish_draft_update` | Draft | None required | Fingerprint OTA on isolated `pr-draft-<PR>` for an authorized matching development build |
| `build_preview` | Ready | None required | Internal Android/iOS build; approved native identifiers and signing are required |

None of the five manual modes requires a GitHub label. EAS branch/channel names containing `tk-preview` are routing names, not label requirements. Publish/build modes use the existing `EXPO_TOKEN` in `tk-money-eas-preview-trusted`; live and stop use their separate existing Codespaces Environment. The EAS worker is reusable internally and has no second Run workflow button.

The three EAS modes run only on owner dispatch from main. They check the immutable PR revision, install/test/export without Expo credentials, transfer only this run's prepared artifact, and revalidate source/artifact before exposing the token to the final publisher. Draft state is rechecked; Draft artifacts must match the selected platforms and be free of unsafe paths. Draft branches must be unmapped from every channel before and after publication. Both OTA modes independently resolve native runtime fingerprints before publication and verify returned platform, source SHA, branch and fingerprints. Ready OTA verifies tk-preview channel isolation before and after each publish attempt. The final publisher installs the committed EAS CLI in a separate private directory/cache, validates registry and SHA-512 lock entries, runs npm registry signature verification before credential exposure, and isolates its source npm cache. Any failure after a possible publication requires inspecting the affected branch before retrying; post-checks cannot undo a remote update.

The original four modes match Tio-Money's controls; the fifth stops the dedicated preview Codespace. Both OTA modes target compatible native EAS builds, not the Expo Go Projects-card SDK-runtime preview. The separate SDK card now updates automatically after successful main validation; `npm run preview:publish:expo-go` remains an explicit retry/repair from current main. All five Actions operations are manually dispatched. Opening, labeling or pushing any PR never selects or wakes the dedicated Codespace. Only a running, explicitly activated session observes its selected PR and refreshes its source. This setup PR changes tooling and is ineligible as a privileged PR publication source until reviewed on main.

## Actions: owner-dispatched PR live preview

After foundation and this setup are separately reviewed and owner-authorized for merge into `main`:

1. Create one separate **preview-only**, non-editing TK-Money Codespace; display name must be exactly **TK Money PR Preview Only**. Authenticate Expo there as above. Do not reuse either reference repository's Codespace or credentials.
2. Create GitHub Environment **tk-money-codespaces-trusted**, restrict deployment branches to exact `main`, and securely add **CODESPACES_TOKEN** with the permissions needed to read/start/connect to the owner's Codespace. Confirm actual token permissions through the secure GitHub UI; never commit its value.
3. Add environment variables **TK_MONEY_PREVIEW_CODESPACE** (actual Codespace name) and **TK_MONEY_PREVIEW_CODESPACE_ID** (immutable numeric ID from GitHub's API). Exact name, ID, display name, repo and owner are checked before wake/SSH.
4. Select one open owner-authored same-repo PR targeting `main`. No GitHub label is required. Draft PRs are allowed. Only source changes under `src/`, `assets/`, `tests/`, `docs/`, `.ai/` and approved root Markdown are eligible. Tooling/native/config/dependency changes must be reviewed on main separately. This setup PR itself is intentionally ineligible for privileged auto-sync.
5. Run **TANIK EAS PREVIEW** from `main`, enter that PR number, operation `codespaces_live`, platform `android`, `ios` or `all`. Dispatch again to select another PR or force a fresh tunnel. While the activated Codespace is running, pushes to that PR are observed by its local worker; pushes do not launch a privileged workflow.

The trusted worker uses only `workflow_dispatch` from exact `main`, by the repository owner on the first run attempt. No automatic PR event can select credentials or wake the Codespace. Manual live and stop share workflow-level and job-level concurrency groups; queued work revalidates its immutable PR tuple before privileged operations. GitHub concurrency is not a FIFO queue; allow an owner dispatch to finish before issuing another when order matters. Unrelated validation CI continues normally.

The eligibility code independently verifies repository/owner IDs, current head/base, immutable paths and explicit owner dispatch, then rechecks after comparison and before privileged actions. No PR code is checked out/executed on the privileged runner: trusted main programs transfer a verified immutable source bundle into the independently verified dedicated Codespace. Served Android/iOS source maps are checked against Git; this does not establish physical phone display or HMR success.

A manual `codespaces_live` run always bypasses the healthy-session no-op, even at the same SHA. Under the lifecycle lock it stops only the verified managed Metro group, confirms the old port is free, synchronizes the selected source and starts a fresh tunnel. An exited session's record is cleared only after group/port checks. Foreign listeners, lost ownership records and reused PIDs are never adopted or killed by port number. The managed local helper retains safe reuse/recovery behavior; the Actions worker always uses explicit manual selection.

No manual Codespaces Ports forwarding is required for the managed Expo tunnel. Following a restart the tunnel URL can change; refresh Expo Go or open the current private link. Sleeping/stopping a Codespace ends its live service; the next manual Live run can wake it and recover. This setup adds no external keepalive or build/publication timer. The local observer only exists in the running, manually activated Codespace. Stop shuts down the machine and its processes without any SSH connection, so no push can wake it. A new boot does not re-arm a saved activation. Published EAS artifacts do not change until another explicit publish/build operation.

For docs/assets-only and deletion-only changes, the probe requires current app modules matching the selected Git revision, without requiring a changed module in the bundle. It still rejects stale content, deleted modules remaining in the map, and maps containing no app modules. Surviving changed source modules require affected-module evidence. This verifies served JavaScript, not asset delivery or physical-device rendering.

## Actions: internal EAS build and OTA

**TANIK EAS PREVIEW** accepts `pr_number`, one of the five operations above, and `platform` (`android`, `ios`, `all`). Its internal EAS worker accepts owner-authored source-only PRs without a label and revalidates the exact head/base and required Draft state before publishing. It never auto-submits to stores.

- Create Environment **tk-money-eas-preview-trusted**, restricted to exact `main`; add its own **EXPO_TOKEN** securely. It is not available to Codespaces jobs or dependency installation/export steps.
- The owner approved **`com.tanik.tio`** for both `androidPackage` and `iosBundleIdentifier` in `config/expo-project.json` on 2026-11-29, after the authenticated build-history query returned `[]`. Verify/configure signing privately in EAS before an unattended build. iPhone internal builds need Apple signing and registered devices; `--freeze-credentials` prevents unattended credential creation. Choose `android` if only Android is configured. Checked-in IDs do not prove EAS signing, Apple registration or a completed native build.
- The sole EAS profile `preview` creates internal builds, Android APK, channel `tk-preview`. Configure that preview channel to route to branch `tk-preview`; never route production channels there. The publisher checks channel routing before OTA publication. OTA requires an installed compatible preview build; runtime compatibility uses native fingerprints. Native/dependency changes require a new reviewed build.
- OTA is for an installed EAS preview app. **Expo Go live Fast Refresh is served by Metro**. Neither native builds nor OTA publication keep a Codespace alive.

Native build submission retains `--no-wait`. Its Action summary records the requested platform, exact commit, validated Tanik build IDs, submission status and canonical EAS dashboard links. Green means submission was accepted; check EAS completion separately. On a failed or partial submission, inspect existing builds before retrying to avoid duplicate requests. Signed artifact/download URLs and raw logs are not copied into the summary. See the [native device acceptance record](NATIVE-PREVIEW-ACCEPTANCE.md) for the Android-first installation and same-app OTA proof still required.

## Validation and rollback

Run `npm ci`, `npm run typecheck`, `npm run test:theme`, `npm run preview:test`, `npx expo install --check`, and `npx expo export --platform android --platform ios`. Tests include wrong-account rejection, stale/foreign PRs, moved SHA, immutable scope, foreign ports, PID reuse, lifecycle locking and platform source maps. CI also validates the selected EAS source without publishing credentials.

Real Codespace image startup, Expo login, Android/iPhone launch, Fast Refresh, stop/resume, EAS signing, build completion/install and OTA receipt need live acceptance. Source checks do not imply these passed. Public Expo identity is owner-supplied, not independently authenticated with Expo here.

To stop live preview, run **TANIK EAS PREVIEW** from `main` with `codespaces_stop`. PR number and platform are ignored for this operation. It uses the existing trusted Codespaces credential, verifies the dedicated identity before requesting stop, serializes with live start, and confirms `Shutdown` by the API without SSH or waking a stopped instance. An already stopped Codespace is a successful no-op. Unknown or transitional states other than ShuttingDown fail closed. The existing local Stop Expo Runner remains available for manual maintenance. The local observer is not started by devcontainer boot; it is bound to its generation, worker PID/start time, boot and managed Metro identity. Shutdown terminates it and an old persisted record does not start a worker. Actual stop/resume and no-wake acceptance must still be verified. Revert setup through an ordinary reviewed PR if needed. Already published EAS artifacts remain remote records; inspect affected preview channel/builds before another publication. No force reset, branch deletion, protection bypass or merge is part of this setup.

## Reference provenance

The live worker, Metro ownership/recovery and served-source checks are adapted from `im-tnyx/Tio-Money` at `6077e0d8d210060c020319066f021aab23eb3ff1`. Tasks were compared with Tio-Workspace at `d7b9eea904938b7260284a95c6c4bde17cd5c1e1`. Their repositories, Expo project UUIDs, tokens and Codespaces remain unchanged.

## Active PR automatic refresh

A successful manual live run first disarms the previous generation under the managed Metro flock, then syncs the approved PR, starts a fresh tunnel, verifies requested platform maps and arms a private local observer only after the detached worker acknowledges its loaded program and exact process identity over a one-time IPC channel. The observer runs reviewed infrastructure code packed outside the selected checkout. Anonymous REST quota exhaustion was observed in the real Codespace, so its metadata reader uses the existing provider-supplied session-scoped `GITHUB_TOKEN` (the Codespaces `ghu_` user token), only for fixed HTTPS GET routes on this repository. It is transferred over one-time local IPC, kept in trusted memory, never written to session state, program, arguments or worker child environments. Git object fetch remains public and isolated. No PAT, new token, secret, Environment, permission change, webhook or workflow is needed. The provider token can have repository write permission; restricting this client to GET is not a read-only credential or isolation against arbitrary same-UID code. Missing, expired or denied local authentication fails closed; do not fall back to a broader token.

The worker observes the active PR at a 90-second interval, with bounded backoff respecting authenticated API reset/retry-after headers and transient failures. Rapid pushes can coalesce to the latest head; this is automatic eventual refresh, not an instantaneous per-push webhook. An unchanged head does not restart Metro. Changed heads are independently authorized and fetched by immutable SHA, checked for protected-path drift and regular-file tree modes, revalidated immediately before checkout, synchronized under the existing lock and verified on the requested platforms. Compatible runtime inputs preserve the existing managed Metro/tunnel; a required runtime change may restart it. Foreign listeners, dirty/editing checkout, unsafe state, PR closure/merge, identity changes, missing LFS or repeated read failures revoke automatic refresh. A failed activation or refresh is not a successful live update. Re-run the manual live operation to recover. Read private `~/.cache/tk-money-expo-preview/active-refresh.log` for `ACTIVE_REFRESH_PASS` or fixed failure diagnostics; do not share private tunnel logs.

Only the active PR is observed. No PR creation, unrelated push, automatic SSH or start request is involved. A new manual run revokes the previous generation before source mutation. Stop uses the dedicated service shutdown API, and no background process can start the Codespace again. A manual local Metro stop also invalidates the observer's ownership check. Closing or merging the selected PR revokes automatic synchronization; stop the dedicated Codespace when finished. This local observer is not an isolation boundary against arbitrary code executing as the same Codespace user, and public API/remote availability and actual device refresh remain live acceptance gates.

## Git LFS checkout recovery

Codespaces can retain a provider-installed Git LFS `post-checkout` hook even when the repository has no tracked LFS files. If `git-lfs` is missing, Git may reach the selected commit with a clean worktree but return failure (`GIT_DETACH_FAILED: EXIT_1; TARGET_CLEAN`). The trusted starter now checks `git lfs version` before stopping managed Metro or mutating the checkout. `GIT_LFS_REQUIRED` is a fail-closed prerequisite error, not permission to bypass a hook.

For an existing verified dedicated preview Codespace with a missing executable, the owner can run `sudo apt-get update && sudo apt-get install -y git-lfs`, then `git lfs version` and `git switch --detach HEAD` after verifying the clean detached checkout. Inspect the exit status. Do not remove or disable hooks, ignore Git failures, or modify a dirty or editing Codespace. The reviewed devcontainer includes Git LFS on subsequent fresh builds; an already-created container is not rebuilt automatically by a source PR switch or a stop/start. Rebuild only from the reviewed infrastructure configuration, with owner approval and a clean workspace. The live worker never installs system packages or uses sudo.

## Pre-merge preview reliability acceptance

Production `TANIK EAS PREVIEW` remains restricted to owner dispatch from `main`; do not change the trusted Environment or provide its secrets to an infrastructure branch. For the `fix/codespaces-preview-reliability` candidate only, the owner can explicitly test the reviewed exact branch commit in the already-approved dedicated preview Codespace. Stop concurrent preview workflows first. Do not use an editing Codespace, a dirty checkout, or a Codespace with unrelated secrets. The existing authenticated `gh` owner session must be able to read its Codespace identity and PR metadata. Expo must already be authenticated locally; explicit GitHub/Expo tokens are not passed into the candidate starter.

From `/workspaces/TK-Money`, fetch the candidate, check its SHA against the reviewed exact PR head, and run the owner-local helper from that immutable commit. Replace the placeholders with the verified candidate SHA, source PR number/head, and dedicated Codespace name/ID.

```bash
git fetch --no-tags origin refs/heads/fix/codespaces-preview-reliability
git rev-parse 'FETCH_HEAD^{commit}'
git show REVIEWED_CANDIDATE_SHA:scripts/codespaces/test-preview-candidate.mjs | node --input-type=module - REVIEWED_CANDIDATE_SHA 22 APPROVED_SOURCE_SHA PREVIEW_CODESPACE_NAME PREVIEW_CODESPACE_ID all
```

The helper checks actual authenticated owner and dedicated Codespace metadata, validates the exact source-only PR tuple with the candidate source policy, fetches and revalidates the immutable source, then streams the candidate preflight, starter and source-map probe. It disarms an older generation first. Append `--activate` after the platform argument to arm the candidate's local observer after successful live probes. For activation-only recovery after a failed observer startup, use `--activate-only` instead, only when the selected latest PR head already matches the clean detached checkout and healthy verified Metro. It reruns status and source probes without switching or restarting Metro. The normal production Live operation still starts a fresh managed session. Without either explicit flag the owner-local helper performs only manual preview verification. It does not check out the infrastructure branch, push, publish EAS updates, build binaries, or use the production Codespaces credential. This is owner-local acceptance, not evidence that a privileged Actions run executed candidate code. A failed identity/API gate is a blocker, not a reason to broaden permissions. `CANDIDATE_LOCAL_LIVE_PASS` requires both requested platform probes and final clean exact source; log candidate and source SHAs and phone evidence separately. Repeat with a new source revision and a different eligible source PR before merge. Review actual map diagnostics rather than assuming the prior failure's cause.

### Manual GitHub Actions candidate CI (no additional branch)

On `TANIK EAS PREVIEW`, select `fix/codespaces-preview-reliability` as the workflow ref, input the eligible source PR number (initially 22), select `codespaces_live` and platform `all`. Only the `candidate_validation` job is eligible. All privileged live and EAS jobs remain excluded on this ref. The candidate job uses a fresh GitHub-hosted runner, exact immutable source selection, full preview regression fixtures, real detached Git switching, and Expo Go localhost/offline Metro with the candidate verifier. It does not use any protected Environment, Codespace credentials, tunnel or Expo login; it does not modify either PR or wake the dedicated preview workspace. The isolated job requires Metro shutdown and port release. Its private credential-free HOME stays within the disposable GitHub-hosted runner's lifetime, with no caching or upload; filesystem reclamation is owned by runner teardown, never recursive cleanup on a Codespace or self-hosted runner. Record `CANDIDATE_CI_METRO_PASS` and both platform counts on the exact candidate and source pair. A pass is CI integration evidence only; owner-local tunnel and phone acceptance remain separate.

### Production Actions acceptance (after separate authorized merge)

The live worker is strictly restricted to owner-dispatched `main` and the existing `tk-money-codespaces-trusted` Environment. There is no candidate live credential, Environment, SHA opt-in or privileged feature-branch route. Do not create another Environment or broaden existing protection. A green isolated branch run and an owner-local tunnel test do not exercise the production wake/SSH/bundle-transfer path.

After exact-head review, applicable pre-merge tests, required attribution checks, protected-workflow integrity review and separate owner merge authorization, verify the merged SHA on `main`. Stop only the verified dedicated preview Codespace. Dispatch **TANIK EAS PREVIEW** from `main` with source PR 22 (or another current eligible source-only PR), operation `codespaces_live`, and platform `all`. The workflow must independently authorize and revalidate the immutable PR tuple, verify the dedicated Codespace identity, wake it if stopped, transfer the bounded verified source bundle, start a fresh managed Expo Go tunnel, and pass both platform source probes. Confirm the selected source on the phone using the current Development Server. Repeat a fresh manual dispatch to verify same-SHA restart; then make a real authorized source push to the active PR, observe ACTIVE_REFRESH_PASS and confirm the phone shows the latest source while a compatible tunnel is retained. Verify unrelated PR pushes do not select a preview, then codespaces_stop, confirm Shutdown and confirm subsequent pushes cannot wake it. Verify another eligible PR when available without creating dummy remote changes. Record actual source and workflow SHAs, per-platform counts, and device results separately. Do not declare production acceptance before those applicable checks. If the live run fails, retain the failure evidence and diagnose or prepare a separately reviewed revert rather than weakening a gate.

Before merge the isolated job and owner-local helper remain available on the existing repair branch only. If actual new-revision or cross-PR live evidence cannot be collected because no suitable source revision or PR exists, record it as pending for explicit owner disposition; local Git fixtures do not substitute for live acceptance.

### Immutable source-tree and native OTA artifact gates

Live Preview validates the exact approved current base, head and unique merge base against local Git objects before the runner creates the bundle or uses the Codespaces credential. The bundle includes both base and head; the trusted streamed remote validator repeats the same scope and regular-file checks before managed Metro replacement. The isolated candidate and owner-local helper also use the same validator. An active observer imports both exact commits, checks PR-relative, current-base and previous-checkout differences, and requires regular file modes without symlinks or Git submodules before source or base acceptance. A change confined to the base is not acknowledged unless the actual trees pass. An older PR with protected tooling drift must be updated from current `main` by its owner before preview; the worker never merges or changes the PR branch. This is a fail-closed source gate, not a sandbox for arbitrary owner-approved app code.

Both `publish_update` and `publish_draft_update` now require the bounded regular-file OTA scan plus the exact native-platform artifact schema (including launch/asset paths, asset extensions and denial of optional publisher-consumed metadata) after credential-free export and again after immutable artifact download before the publication step receives the Expo token. `build_preview` remains separate. This does not constitute actual remote EAS publication or native build acceptance.
