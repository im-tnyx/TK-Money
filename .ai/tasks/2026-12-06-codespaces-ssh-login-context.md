# Codespaces SSH login context recovery

## CURRENT CHECKPOINT — AUTOMATIC CODESPACES LIVE REFRESH INTEGRATION, LOCAL CANDIDATE (2026-12-19 UTC)

Approved reviewed candidate `3f5112ebe1b1c28457c112e038c1dd30cef37f3f` was
pushed via normal fast-forward to existing PR #26 (`fix/codespaces-ssh-login-context`,
confirmed by `ls-remote` against base `328586169dee2ea37a8a074dfae9861e7c614ba3`).
Primary worktree `/workspaces/TK-Money` remains untouched on PR #47 (`060e28dddd9eb1a239b3913653719030b0368907`).
This checkpoint adds the pre-merge automatic Codespaces Live refresh
integration as a separate unpushed local candidate in `/tmp/tk-money-pr26-p2`
for independent exact-SHA review before push.

### Implemented scope (PR #26 pre-merge)

1. **Restricted event execution (`scripts/codespaces/start-codespace-expo.mjs`):**
   - Routed streamed `installEventDependencies`, `requireEventExpoAccount`, and
     `PERSISTENT_METRO_SUPERVISOR` (`launchPersistentMetro` via `persistentMetroLaunchCommand`)
     through `restrictedRuntimeCommand` (`tkpreview` UID + Landlock + root-owned
     attestation in `/run/tk-money-preview`), preserving `PR_SET_CHILD_SUBREAPER`
     descendant reaping and `signal-owned-metro.py` PIDFD shutdown.
   - Aligned `validWhoami` with `config/expo-project.cjs` (`/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}$/`).
   - Added `--manual-supervised` bootstrap support (`syncSelected` / `startAttempt` /
     `preflight-pr-codespaces-preview.mjs` / `sync-pr-codespaces-preview.sh`) so
     relay-enabled `codespaces_live` establishes persistent subreaper custody
     (`custodyId` + `metro-custody.jsonl`) cleanly without changing manual recovery.
2. **Closed packed program, detached controller & scoped metadata auth:**
   - Extended `.github/scripts/codespaces/build-active-preview-program.mjs` to pack
     `event-relay/{protocol,receiver,lifecycle}.mjs` into the closed `data:` bundle.
   - Kept `openActiveEventLifecycle()` failing closed (`ACTIVE_RUNTIME_TRUST_UNVERIFIED`);
     added `openTrustedEventLifecycle(binding, options)` accepting only a verified
     `createActiveEventReceiverBinding` inside streamed execution.
   - Added `requireScopedMetadataToken` / `createScopedMetadataReader` (accepting
     only repository-scoped read-only `ghs_` / `github_pat_` tokens; rejecting
     `ghu_` / `gho_` / `ghp_` / `CODESPACES_TOKEN` / `EXPO_TOKEN`), plus safe
     `401`/`403`/`429` handling.
   - Implemented `activate-event` / `daemon-event` in `.github/scripts/codespaces/active-preview-session.mjs`
     receiving the single-use `v1` admission ticket, relay origin/public key, and
     metadata token solely over anonymous fd 3 (no disk/argv/env), launching a
     detached `setsid` controller daemon, verifying supervised Metro + clean
     checkout under `flock`, emitting `ACTIVE_EVENT_READY <generation>`, and
     cleanly terminating/settling prior `workerPid` controllers on `disarm`.
3. **Relay wiring & unconditional Stop fencing:**
   - Added `.github/scripts/codespaces/event-relay/control-client.mjs` (`reserveRelayAdmission`,
     `fenceRelayStop`, key/origin validation) and runner script `.github/scripts/codespaces/activate-pr-preview-event.mjs`.
   - Updated `.github/scripts/codespaces/stop-dedicated-preview.mjs` (`fenceRelayStopForShutdown`)
     and `.github/workflows/expo-pr-preview.yml` so `codespaces_live` activates
     event refresh only when `vars.TK_MONEY_PREVIEW_RELAY_ENABLED == 'true'`
     (fencing `/control stop` on SSH failure), and `codespaces_stop` performs a
     bounded relay Stop fence without ever delaying or blocking unconditional
     API-only `Shutdown`. Production relay remains disabled by default (`RELAY_ENABLED: "false"` in `wrangler.json`).

Changed paths in this slice:
- `.github/scripts/codespaces/{active-preview-session.mjs,activate-pr-preview-event.mjs,build-active-preview-program.mjs,preflight-pr-codespaces-preview.mjs,stop-dedicated-preview.mjs,sync-pr-codespaces-preview.sh}`
- `.github/scripts/codespaces/event-relay/{control-client.mjs,lifecycle.mjs}`
- `.github/workflows/expo-pr-preview.yml`
- `scripts/codespaces/start-codespace-expo.mjs`
- `tests/preview/{active-preview-session.test.mjs,codespace-expo.test.mjs,event-command-settlement.test.mjs,event-relay.test.mjs,manual-recovery.test.mjs,restricted-preview.test.mjs}`
- `tests/preview-relay/workerd.test.mjs`
- `.ai/tasks/2026-12-06-codespaces-ssh-login-context.md`

### Remaining owner decisions & post-merge infrastructure (not provisioned here)

1. Approve and provision the dedicated read-only `PREVIEW_METADATA_READ_TOKEN`
   (`contents: read`, `pull_requests: read` on `im-tnyx/TK-Money` only — never
   reusing Attribution App `5032971`, `CODESPACES_TOKEN`, or `EXPO_TOKEN`).
2. Provision Cloudflare Worker/DO (`RELAY_ENABLED="true"`, TLS `TK_MONEY_PREVIEW_RELAY_ORIGIN`,
   `WEBHOOK_SECRET`, Ed25519 `TK_MONEY_PREVIEW_RELAY_PUBLIC_KEY` / `PREVIEW_RELAY_ADMISSION_PRIVATE_KEY`,
   and GitHub repo `pull_request` webhook) after reviewing DO duration cost.
3. Complete protected workflow review/delivery, Codespace (`54599444`) rebuild,
   private R1–R5 verification (including scoped `tnyx-23` Expo auth for `tkpreview`
   and R5 residual-risk disposition), and live Android/iPhone manual + commit-refresh +
   API Stop + no-wake + close/merge revocation acceptance before marking Issue #7 / Project #3 Done.

---

## CURRENT CHECKPOINT — EXACT-HEAD COPILOT CORRECTIONS & AUTO-REFRESH SCOPE (2026-12-19 UTC)

Bounded local candidate created from published PR #26 HEAD
`0ba4b72578b70798131b598094e2cf0064814453`, base/main
`328586169dee2ea37a8a074dfae9861e7c614ba3`, in isolated worktree
`/tmp/tk-money-pr26-p2` (do not push until independent exact-head review).
Primary worktree `/workspaces/TK-Money` remains clean on PR #47
(`feat/data-backup-local` at `060e28dddd9eb1a239b3913653719030b0368907`).
Dedicated preview Codespace remains `studious-system-q7wgpqqg9rwp3rqp` / ID
`54599444` (`TK Money PR Preview Only`); untouched in this step.
Canonical Issue #7 and Project #3 remain `BLOCKED` (`PENDING_SYNC`, no live
board write capability).

### Four new Copilot findings — dispositions

1. **Atomic Metro attestation publication (`scripts/codespaces/restricted-preview.c`):**
   **FIXED (local candidate).** `attest_metro` now checks for existing
   `<pid>-<ticks>.json` up front, writes the complete record to a private
   `0600` `.tmp-<pid>-<ticks>.json` file created with `O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC`,
   applies `fchmod(0644)` and `fsync(fd)`, closes cleanly, atomically publishes
   via `renameat2(..., RENAME_NOREPLACE)` (unlinking the staging file and
   denying `attestation collision` on `EEXIST` without replacing any existing
   record), and calls `fsync(dir)`. `cleanup_stale_attestations` validates
   canonical formatting on both `<pid>-<ticks>.json` and `.tmp-<pid>-<ticks>.json`,
   preserving live-process entries and cleaning dead stale entries within the
   256-entry cap. Added concurrent-reader (30 forked tight-loop iterations),
   collision/no-replacement, and stale/live/malformed `.tmp-*` cleanup tests
   in `tests/preview/restricted-preview.test.mjs`.
2. **Restricted Expo slug/owner validator (`scripts/codespaces/restricted-preview.c`):**
   **FIXED (local candidate).** Replaced the 64-char `name_ok` validator with
   `owner_ok` (`/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}$/`) and `slug_ok`
   (`/^[a-zA-Z0-9_-]{1,100}$/`) matching `config/expo-project.cjs` exactly, and
   `digits_ok` for numeric PID groups on `signal`. Added compiled C + shared
   `resolveExpoProject`/`restrictedRuntimeCommand` parity and 64-, 65-, 100-,
   and 101-character boundary + invalid-grammar tests in
   `tests/preview/restricted-preview.test.mjs`.
3. **SSH startup security test skip (`tests/preview/restricted-preview.test.mjs`):**
   **FIXED (local candidate).** Changed the `process.platform !== 'linux' || process.getuid() !== 1000`
   guard from silent `return` to `t.skip('Requires Linux running under UID 1000')`.
4. **Cross-UID listener fixture port availability (`tests/preview/restricted-preview.test.mjs`):**
   **FIXED (local candidate).** Selects both `port` and `foreignPort` from free
   ports in `8081..8085` up front and calls `t.skip('Requires two free candidate Metro ports in 8081-8085')`
   when unavailable rather than returning silently or skipping `foreignPort`.

Prior Copilot findings `#4973484371` (`INTERRUPTED_REFRESH_RECOVERED` parser
match) and `#4973484346` (isolated test-fixture Expo identities with
`PRODUCTION`/`QA_IDENTITY` pins intact in `scripts/native/mobile-qa-identity.mjs`)
remain fixed and passing.

### Mandatory PR #26 scope update — automatic refresh

Owner confirmed both manual Codespaces Live and automatic selected-PR commit
refresh must be completed within existing PR #26 (not deferred). `openActiveEventLifecycle()`
remains fail-closed (`ACTIVE_RUNTIME_TRUST_UNVERIFIED`) and dormant relay
remains disabled (`RELAY_ENABLED="false"`) until P1-01/P1-03 rebuild +
verification, event-controller integration (`E4B`), trusted issuer/workflow
wiring (`E5`), and real relay provisioning/device acceptance are completed.

Changed paths in this commit:
- `scripts/codespaces/restricted-preview.c`
- `tests/preview/restricted-preview.test.mjs`
- `.ai/tasks/2026-12-06-codespaces-ssh-login-context.md`

**Validation (before brief-only commit check):**
- C compile (`cc -O2 -Wall -Wextra -Werror` production + `-DTK_PREVIEW_FIXTURE` + `trusted-ssh-shell.c`): PASS.
- `npm run typecheck`: PASS.
- Syntax (`python3 -B -m py_compile`, `bash -n`, `node --check`): PASS.
- Attribution & integrity local guards (`check_commit_attribution_test.sh`: 501 PASS / 0 FAIL; `check_guard_integrity_test.sh`: 48 PASS / 0 FAIL; `check_commit_attribution.sh origin/main HEAD`): PASS.
- Opt-in synthetic cross-UID tests (`setsid -w env -u GITHUB_TOKEN TK_PREVIEW_SYNTHETIC=1 ... node --test tests/preview/restricted-preview.test.mjs </dev/null`): **9 total, 9 PASS, 0 FAIL, 0 SKIP** (`setsid -w` avoids PTY `use_pty` `PGID==PID` `os.setsid()` EPERM in container PTYs); unavailability-skip check verified explicit `1 SKIP` when `8081..8085` occupied.
- Focused preview suite: **184 total, 177 PASS, 0 FAIL, 7 SKIP** (`TK_PREVIEW_SYNTHETIC=1` opt-in cases).
- Complete preview suite (`env -u GITHUB_TOKEN EXPO_OWNER=tnyx-23 EXPO_SLUG=tanik EAS_PROJECT_ID=2c9820da-ab05-4bd0-9cf5-f6c646667cc5 npm run preview:test`): **686 total, 675 PASS, 3 FAIL, 8 SKIP, 0 cancelled** (1027/1027 Account Data TS cases PASS). The 3 FAIL remain container-environment-only (`keytool ENOENT`, `which java`, `/tmp` POSIX default ACL strict mode check in `mobile-qa-workspace.test.mjs:89`); the 8 SKIP are 7 opt-in synthetic cross-UID tests plus 1 hosted-CI-only F1 boundary test.

---

## CURRENT CHECKPOINT — ANTIGRAVITY REVIEW CORRECTIONS, LOCAL ONLY (2026-12-19 UTC)

Owner authorized bounded corrections on existing PR #26 from local
`323322fbaa2290ca0bb60790f7e5c7b25d0dc482`. Remote PR #26 stayed at
`27373fb777cd0437b0ee3cc985d0723637097755`, base/main at
`328586169dee2ea37a8a074dfae9861e7c614ba3`. The single Codespace
`studious-system-q7wgpqqg9rwp3rqp` / ID `54599444` / display name
`TK Money PR Preview Only` is dedicated Live preview. PR #47 checkout is a
temporary mobile-preview workaround, not a separate editing Codespace;
its primary worktree remains clean at `060e28dddd9eb1a239b3913653719030b0368907`.
Codex remains the sole implementation writer. This checkpoint records
self-review and test evidence; focused independent re-review is still required.

Review findings disposition:

1. Manual disarm no longer embeds the Codespace name/ID. The trusted runner
   checks the configured tuple against authenticated provider metadata both
   immediately before and after the SSH disarm; the remote half validates
   syntax and managed root. No provider token crosses into the remote worker.
2. The restricted launcher grants checkout writes only to `install`. `whoami`
   and Metro get read-only checkout and dependencies. Worker-owned scratch
   holds npm cache, temporary files and ignored Expo project metadata via a
   node-owned `.expo` symlink. A synthetic worker cannot modify source or
   `node_modules` in read-only mode. Install must settle before Metro starts.
3. Worker `HOME=/home/tkpreview`; npm and XDG caches/TMPDIR use worker scratch.
   The node controller keeps its private log. The worker does not assume or
   read `/home/node/.expo/state.json`. Owner confirms existing node-account
   `npx expo whoami` reports `tnyx-23`; no credential file content was read,
   permission changed or migrated. **Isolated worker Expo authentication is
   not yet established** and now fails with a fixed explicit diagnostic.
4. Mixed UIDs receive bounded retries only for the newly launched process;
   reuse and Stop still deny a UID transition without retry.
5. `ssh-login-context.test.mjs` asserts the new provider rechecks and streamed
   no-profile disarm while preserving API-only Stop and source-probe ordering.
6. PIDFD sender skips a member that already exited; a live member still needs
   exact UID, group/session and start ticks. Foreign or reused targets deny.
7. Root launcher removes only positively stale root-owned attestation records
   before creating a new one, preserving live PID/start-tick evidence. It
   fails closed after 256 entries or an unsafe filename/mode/owner.

Changed paths in this slice: `.devcontainer/Dockerfile`,
`.github/scripts/codespaces/{active-preview-session.mjs,preflight-pr-codespaces-preview.mjs,prepare-managed-checkout.sh}`,
`.github/workflows/expo-pr-preview.yml`,
`scripts/codespaces/{restricted-preview.c,signal-owned-metro.py,start-codespace-expo.mjs}`,
`tests/preview/{active-preview-session.test.mjs,pr-and-eas.test.mjs,restricted-preview.test.mjs,self-healing.test.mjs,ssh-login-context.test.mjs}`,
and this brief. The indexed Metro source-map fixture now supplies an explicit
synthetic checkout root; its security assertions are unchanged. No automatic
refresh activation, OTA/native QA pin, Projects Card or Stop-flow edit.

**Validation:** complete production-identity preview suite ran twice after
corrections. First, with this terminal's inherited `GITHUB_TOKEN` present:
**684 tests, 671 PASS, 6 FAIL, 7 SKIP, 0 cancelled**. Three APK fixtures
correctly denied the credential-bearing environment; the token value was
never read. With only `GITHUB_TOKEN` removed from the test process, the
complete suite reported **684 tests, 674 PASS, 3 FAIL, 7 SKIP, 0 cancelled**.
Two FAIL are the Java/keytool synthetic certificate/JKS tests because neither
tool is available in this Codespace. The third is the unchanged
`mobile-qa-workspace.test.mjs:89` strict synthetic Bash/npm fixture, whose
`/etc/bash.bashrc` references unset `PS1`; supplying `PS1=fixture` did not
resolve it. The 7 SKIP are six opt-in local synthetic cases plus one
GitHub-hosted-only F1 boundary case. All six opt-in cases plus the new bounded
cleanup case ran separately: **7 PASS, 0 FAIL, 0 SKIP**. Focused
disarm/startup/recovery tests: **99 PASS, 0 FAIL, 0 SKIP** before the final
fixture-only addition; managed-checkout fixture 1 PASS. TypeScript,
warning-free C compile, shell/Node/Python syntax and `git diff --check` PASS.
The complete suite is **not green**; the three sanitized-run failures remain
explicit and no test was omitted.

Runtime-only gates remain: independent exact-candidate review; actual
root-controlled image/rebuild and startup provenance; isolated worker Expo
account access without exposing node credentials; real Expo signing/tunnel,
physical Android/iPhone and API-only Stop/restart/no-wake acceptance. No
rebuild, privilege persistence, credential migration, Live/Stop dispatch,
push, merge or bypass occurred. P1-01, P1-02, P1-03 and Issue #7 / Project #3
remain BLOCKED; Project field sync `PENDING_SYNC` pending an authorized live
board capability and read-back. Return this local candidate for focused
independent re-review before any publication.

---

## CURRENT CHECKPOINT — KERNEL-BACKED RESTRICTED METRO CUSTODY CANDIDATE (2026-12-19 UTC)

Owner authorized resolving the concrete cross-UID `/proc` custody blocker on
existing PR #26 without dumpability, `CAP_SYS_PTRACE`, broad sudo, a gateway,
new infrastructure or activation. Starting local candidate
`c219567777728d8aa279e3829c7f2c395da635e0`; remote PR HEAD stayed
`27373fb777cd0437b0ee3cc985d0723637097755`, main/base
`328586169dee2ea37a8a074dfae9861e7c614ba3`. PR #47's primary worktree
remained clean at `060e28dddd9eb1a239b3913653719030b0368907`.
Codex is the sole implementation writer; review to date is self-review only.

The smallest candidate uses the existing root-owned fixed launcher to write
a root-owned, no-follow, exclusive attestation under `/run/tk-money-preview`
before dropping to `tkpreview`. It records kernel PID/start ticks/boot ID,
fixed managed checkout, restricted UID and selected port. Trusted controller
requires that attestation and independently reads kernel process start ticks,
session/group, real/effective/saved/fs UIDs and command. It does not rely on
the worker's PID file, current `/proc/<pid>/cwd` or FD links. Linux
`/proc/net/tcp{,6}` supplies listener inode and socket UID; the controller
requires exactly one listener owned by the dedicated worker UID, and scans
all live worker-UID processes twice to require exclusive membership in the
attested Metro group/session. No-record startup requires worker quiescence.
The existing pidfd sender still validates every exact PID/start tick,
group/session and worker UID before signaling. Manual tunnel reuse remains
behind the same pre/post listener and Expo URL checks. A changed process,
foreign listener, extra worker group or incomplete attestation fails closed.

**Actual disposable Linux evidence:** a non-dumpable `nobody` process exposed
kernel `/proc/<pid>/{stat,status,cmdline}` and TCP socket UID/inode while
`cwd` remained `EACCES`, matching the intended fallback. Opt-in synthetic
suite: 6/6 PASS, including root C attestation written into a disposable
root-owned directory, forged attestation modes/values, stale tick, a foreign
listener, a second same-UID process outside the managed group, worker exit,
and unauthorized/foreign PIDFD target denial. Focused preview lifecycle,
manual recovery and managed checkout: 97/97 PASS; TypeScript, C warning-free
compile and `git diff --check` PASS. No actual Codespace rebuild, installed
`tkpreview` account, Expo login, Metro, tunnel, mobile device or provider
dispatch test occurred.

**Review boundary:** kernel socket UID plus exclusive worker process group is
the candidate ownership proof. Independent review must assess process/socket
FD transfer and sampling races against the precise threat model; there is no
live image verification yet. Root attestation proves the launch checkout,
while Landlock confines later file access. If a review requires live current
cwd or FD-link inspection, this candidate is insufficient under existing
kernel capabilities and must remain blocked. The prior Expo-session/Metro
shared-process risk, absent current node HOME `.expo/state.json` metadata,
post-rebuild credential/DAC checks, startup provenance, actual Expo Go device
acceptance and protected workflow review remain separate blockers. P1-01,
P1-02, P1-03 and Issue #7 / Project #3 remain BLOCKED. Project board last
observed Blocked; no field write, fresh reconciliation `PENDING_SYNC`.

Changed in this slice: `.devcontainer/Dockerfile`,
`.github/scripts/codespaces/preflight-pr-codespaces-preview.mjs`,
`scripts/codespaces/restricted-preview.c`,
`scripts/codespaces/start-codespace-expo.mjs`,
`tests/preview/restricted-preview.test.mjs`, and this brief. Do not push or
rebuild until independent exact-candidate review. Preserve remote PR #26 and
PR #47. Next step after review is a separately approved image/rebuild plan,
then post-rebuild synthetic boundary and real-account/device acceptance.

---

## CURRENT CHECKPOINT — RESTRICTED MANUAL LIVE CANDIDATE BLOCKED (2026-12-19 UTC)

The owner approved bounded implementation in existing PR #26 only, with a
separate stop before an actual rebuild or persistent privilege change. Remote
PR branch `fix/codespaces-ssh-login-context` remains
`27373fb777cd0437b0ee3cc985d0723637097755`; remote main/base remains
`328586169dee2ea37a8a074dfae9861e7c614ba3` (read back by `ls-remote`).
Implementation owner is Codex, continuing the prior ChatGPT work; this is
self-review, not independent review. Root checkout remains clean PR #47
`feat/data-backup-local` at `060e28dddd9eb1a239b3913653719030b0368907`.
The isolated detached PR #26 worktree is `/tmp/tk-money-pr26-p2`; its local
boundary-fixture commit is `bc4c0c8b95fc6253d4bfb3cba3bff16955cc68a6`.
Further candidate edits are local and unpublished at this checkpoint.

Candidate paths: `.devcontainer/{Dockerfile,devcontainer.json}`;
`.github/workflows/expo-pr-preview.yml`;
`.github/scripts/codespaces/{active-preview-session.mjs,check-pr-codespaces-preview.sh,preflight-pr-codespaces-preview.mjs,prepare-managed-checkout.sh,sync-pr-codespaces-preview.sh,verify-codespace-served-source.mjs}`;
`scripts/codespaces/{trusted-ssh-shell.c,restricted-preview.c,signal-owned-metro.py,start-codespace-expo.mjs}`;
`tests/preview/{active-preview-session.test.mjs,codespace-expo.test.mjs,managed-checkout.test.mjs,manual-recovery.test.mjs,restricted-preview.test.mjs}`;
and this brief. The image candidate removes login-profile execution for SSH,
removes the node sudoers entry, creates a distinct `tkpreview` UID and a
root-owned launcher, and creates a separate managed checkout. The streamed
manual path removes the local GitHub token requirement for disarm, retains
runner-side Codespaces API identity verification, prepares an exact-bundle
managed checkout, and invokes fixed restricted npm/Expo commands. Native QA,
OTA, Projects Card, Stop job and automatic refresh activation are untouched.

**Concrete blocker:** the trusted controller's existing Metro custody code
reads `/proc/<worker-pid>/cwd` and `/proc/<worker-pid>/fd` to prove exact
process and listener ownership. With the worker under a distinct UID and
non-dumpable, those paths cannot be read by controller UID. A disposable
synthetic worker and a fixed root-owned inspector also failed with `EACCES`;
this container's capability bounding set excludes `CAP_SYS_PTRACE`. The
inspector experiment was removed from the candidate. Automatic approval
review rejected making the worker dumpable because it weakens the process
boundary; that security relaxation was not applied. Current candidate will
fail closed on real Metro ownership checks, so **manual Live is not working
or ready for protected delivery**. A bounded, independently reviewed custody
method that preserves the process boundary is required before publication or
rebuild. Do not bypass the ownership check or grant broad ptrace capability.

Other unresolved gates: the current node HOME was identified as the expected
Expo account location, but `/home/node/.expo/state.json` metadata path is
absent in this session. Existing login may need recheck later. Giving the
worker access to any reusable Expo session would need the owner's explicit
residual-risk disposition; no ACL, credential migration or real login was
performed. Provider environment and GitHub/Codespaces credentials were not
read. Separate UID, Landlock and clean environment passed synthetic denial
fixtures only; actual after-rebuild DAC, socket, privilege and startup-chain
verification remains required. P1-01, P1-02, P1-03 and Issue #7 / Project #3
stay BLOCKED. Board last observed Blocked; no field write; `PENDING_SYNC` for
a fresh canonical Project read/write capability and status reconciliation.

**Validation on this local candidate, Linux node UID 1000:** offline
`npm ci --ignore-scripts --offline --no-audit --no-fund` PASS;
`npm run typecheck` PASS; focused preview suites 68 PASS/0 FAIL/2 opt-in
synthetic SKIP; opt-in disposable boundary suite 3 PASS; managed-checkout
bundle fixture 1 PASS; C `-Wall -Wextra -Werror` compilation, shell/Node
syntax and `git diff --check` PASS. No actual Expo account, device, tunnel,
Metro, Live dispatch or Stop dispatch test occurred. These results establish
neither Expo Go compatibility nor a working cross-UID custody path.

**Before any rebuild:** reviewed PR #26 image/config must be the actual
devcontainer build input. The current primary checkout is PR #47, whose
existing lifecycle config cannot attest this candidate's trusted startup;
rebuild source selection must be proven without modifying PR #47. Rebuild may
replace the container and remove `/tmp` worktree and unpublished files; save
the exact candidate commit and inventory both worktrees first. Preserve the
current node HOME Expo state without inspecting or migrating credentials;
verify after rebuild whether that state persists and whether account login is
available. Roll back by restoring the prior image/config and original
worktrees if the root-owned shell, restricted UID, managed checkout, DAC,
Landlock, no-sudo/no-socket, provider file and Expo verification fail. A
rebuild or an equivalent persistent root install is genuinely required to
establish root-owned startup and separate UID; neither is authorized yet.
The next executable step is to solve cross-UID Metro custody in disposable
fixtures without weakening the boundary, then request independent review and
owner approval for the concrete rebuild/persistent setup and Expo-session
risk. No automatic refresh or protected delivery until manual Live is proved.

---

## CURRENT CHECKPOINT — REMAINING EXPO FIXTURES AND CONTROLLED ASSESSMENT (2026-12-18 UTC)

Owner authorized sole-writer continuation on existing PR #26 from
`3b8f0cdfede2029470d8216c6827f6682861da97` against main/base
`328586169dee2ea37a8a074dfae9861e7c614ba3`. Codex remains the
implementation writer; Antigravity independently reviewed the prior head and
confirmed the recovery-message finding fixed. The original four approved
paths are `tests/preview/codespace-expo.test.mjs`,
`tests/preview/expo-go-preview.test.mjs`, `tests/preview/main-card.test.mjs`
and `tests/preview/self-healing.test.mjs`. The owner explicitly added
`tests/preview/draft-eas-update.test.mjs` after its remaining hardcoded
deployment URL failed the alternate-identity full suite. This brief is the
sixth allowed write path. No production, workflow, QA pin or allowlist edit.

The first three suites now use fixed production identity only within bounded
tests or isolated child processes, restoring every changed environment key.
The Linux self-healing subprocess receives its own fixed synthetic identity.
The EAS summary assertion derives its expected URL from the configured test
identity; negative URL, project and runtime checks stay intact. An alternate
valid Expo identity has its own config regression. Two identities' focused
four-file suites passed 53/53 each, and the newly approved EAS test passed
15/15 under the alternate identity. The final child-process environment
restriction was retested separately under both identities.

**Local validation, Linux Node 24.22.3/npm 11.19.1, isolated detached
worktree:** locked offline `npm ci --ignore-scripts` PASS; `expo install
--check` PASS; TypeScript PASS; Android and iOS Hermes bundle export PASS;
`git diff --check` PASS. Portable Temurin JDK 17.0.21.1+2 was unpacked only
under `/tmp` after its published SHA-256
`0b0ac5eab6db6abaec68c9913bcddb31321e5da411c45073d520d9c125e6f7b4`
matched; Java/keytool focused tests passed 21/21. Complete preview suite
under **each** production and alternate Expo identity: 673 tests, 671 PASS,
1 FAIL, 1 SKIP. The sole failure is unchanged
`tests/preview/mobile-qa-workspace.test.mjs:89`: this editing Codespace's
`/etc/bash.bashrc:7` references unset `PS1` under the strict synthetic npm
shell fixture. The local hosted-Linux-only cross-UID fixture is skipped.
Do not label either local full suite green; verify the exact-head hosted
mobile run and its native npm fixture after publication. None of these
tests proves dedicated runtime startup, isolation or physical Live.

**Phase D identity stop:** the owner's existing terminal reports Codespace
`studious-system-q7wgpqqg9rwp3rqp`, repo `im-tnyx/TK-Money`, UID/GID
1000/1000, cwd `/workspaces/TK-Money`, branch `feat/data-backup-local`.
This is the editing Codespace, not a verified dedicated TK Money PR Preview
Only Codespace. No new SSH/login, wake, credential inspection or dedicated
runtime R1–R5 inspection occurred. Existing terminal access is not startup
provenance. P1-01 and P1-03 remain UNKNOWN/BLOCKED; P1-02 protected workflow
integrity remains BLOCKED. Do not activate Live, automatic refresh, protected
delivery, merge or bypass.

**Architecture decision still required:** static source shows the current
preview installs and runs selected PR dependencies/Metro under the same UID
as trusted state and Expo authentication. Credential filtering is not an OS
boundary. Preferred separate trusted controller and untrusted PR execution
needs an independently proven UID/container/home, filesystem/process/IPC,
Expo signing and tunnel protocol design; no P1 changes are approved here.
Candidate future write scope, subject to a separate owner decision, is
`.devcontainer/Dockerfile`, `.devcontainer/devcontainer.json`,
`.github/workflows/expo-pr-preview.yml`, the Codespace login/controller,
preflight and served-source scripts, `scripts/codespaces/start-codespace-expo.mjs`
and focused isolation/Metro/Stop tests. Prove supported Expo Go manifest
signing and existing tunnel compatibility with synthetic credentials before
touching production runtime. Separate HOME alone is insufficient.
The task stays Blocked. Canonical Issue #7 remains open; Project #3 item
`PVTI_lAHOEDS0mc4BuGYZzhNcJc0` was last observed Blocked. Live board read
is unavailable, intended Blocked -> Blocked, `PENDING_SYNC`; no field write.

Next safe action: publish only the approved additive commit after expected-HEAD
verification; read back hosted CI and genuine App 5032971 checks; request
independent exact-head re-review. The dedicated Codespace requires a separate
safe access method and is not inspected from this editing Codespace.

---

## CURRENT CHECKPOINT — BOUNDED P2 REVIEW REMEDIATION (2026-12-18 UTC)

Owner approved sole-writer changes on existing PR #26 at starting HEAD
`83fbe143be69c278e710d6816f7ced19c7948165`, base/main
`328586169dee2ea37a8a074dfae9861e7c614ba3`. Codex is the current and
previous implementation agent; its prior assessment was self-review.
Antigravity independently reviewed the starting SHA and requested changes.
PR #47 stays in its clean, separate worktree. The new isolated detached
`/tmp/tk-money-pr26-p2` worktree starts at that exact SHA; no alternate PR or
delivery branch is authorized.

Allowed write paths: `.github/scripts/codespaces/active-preview-session.mjs`,
`tests/preview/ssh-login-context.test.mjs`,
`tests/preview/build-preview-summary.test.mjs`,
`tests/preview/mobile-qa-identity.test.mjs`,
`tests/preview/mobile-qa-native.test.mjs`, and this brief. The two P2 targets
are the interrupted-refresh recovery message and Expo identity fixture
isolation. Keep the native QA production pins, workflow security constraints,
completion nonce, credential filtering and all Live gates unchanged.

Current implementation: the controller emits the exact recovery message
accepted by the login parser, and a test passes that actual exported message
through `requireControlResult`. Build-summary tests use the configured
deployment tuple and separately exercise a different valid tuple in a child
process. The two native QA tests temporarily scope the fixed production tuple
to their actual-config assertions, restoring every modified environment key
even on failure; per-file test processes avoid cross-file contamination.
No production or workflow files were changed for the QA behavior mismatch.

Read-only private inspection proposal, **not executed or authorized**:

1. R1: confirm an already-Available dedicated Codespace identity by provider
   metadata; record no wake or login attempt. Collect stat/ACL/mount facts for
   `/workspaces/.codespaces/shared/environment-variables.json`, its ancestors,
   and every relevant system/user login profile, without reading contents.
2. R2: map outer SSH shell, nested login, `env`, Node, Git, npm and `gh`
   resolution and transitive startup inputs. Record real paths, ownership,
   writable ancestry and executable hashes without exposing environment data.
3. R3: record only credential presence/scope and file/process access boundaries
   for provider token, Expo auth, manifest signing, Metro, trusted state and
   lifecycle/tunnel control. Never collect values, keys or `/proc/*/environ`.
4. R4: evaluate whether actual selected-PR execution under the same UID can
   alter a trusted startup input, read credentials, modify process/state, or
   command lifecycle controls. Use only metadata and synthetic fixtures;
   treat same UID as shared authority unless a real boundary is proven.
5. R5: record PASS/FAIL/UNKNOWN for every input and boundary. Any writable or
   unverified startup dependency, credential reachability or mutable trusted
   state keeps P1-01/P1-03 and Live activation blocked. An isolation design
   (separate UID/container/home and narrowly validated source/protocol
   crossing, or an owner-approved immutable-revision trust policy) requires
   a separate decision and file scope before implementation.

**Remaining policy decision:** the native QA workflows currently pass the
deployment `EXPO_*`/`EAS_PROJECT_ID` variables into preparation, while native
QA admission intentionally requires the fixed production project. A valid
alternate deployment identity can therefore pass the preview suite but is
not an accepted native QA build. Decide whether native QA remains restricted
to the production project or must support another project in a separately
approved scope; do not weaken the existing pin to make this slice green.

Project #3 canonical Issue #7 item `PVTI_lAHOEDS0mc4BuGYZzhNcJc0` was last
observed Blocked; live board read is unavailable here. Intended status remains
Blocked -> Blocked, `PENDING_SYNC`, no field write. P1-01 actual startup
provenance, P1-03 same-UID credential isolation, P1-02 protected workflow
integrity, independent re-review of the resulting exact head and physical
Android/iPhone manual Live acceptance remain BLOCKED. No Codespace access,
Live dispatch, protected delivery, automatic refresh, merge or bypass.

Local validation on Node 24.22.3/npm 11.19.1 in the isolated Linux worktree:
`npm ci --ignore-scripts --offline` PASS; 42/42 affected tests PASS under each
of the exact production and alternate Expo identity commands; `npm run
typecheck` PASS; `git diff --check` PASS. Full `npm run preview:test` under the
production identity: 665 pass, 6 fail, 1 skip of 672. The six failures are
two Java/keytool-unavailable tests, three credential-free APK-inspection tests
blocked by inherited local credential variables, and one native npm private
config fixture in this workspace. The full alternate-identity suite also
failed in out-of-scope pinned fixtures (`codespace-expo`, Expo Go publisher,
main-card and manual recovery) in addition to local tool/environment failures.
Do not call either full local suite green. The approved test files' alternate
identity cases passed. The resulting commit and hosted check results are
recorded at handoff; local output is not device/Live evidence.

Next safe action: expected-HEAD additive publication to PR #26, fresh CI
read-back, and exact-head independent re-review. Preserve the unresolved QA
policy decision and all P1 gates.

---

## CURRENT CHECKPOINT — NOTIFICATIONS GUARD FOLLOW-UP (2026-12-18 UTC)

The native QA pin correction was published as additive commit
`03b8277e121bf5308527b0278981f17d1d40e3a7` on existing PR #26. Fresh
[hosted mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/50279517481/job/155081933902)
passed Expo compatibility, TypeScript and theme, but its nested Data suite
failed one version assertion in `tests/data/native-payment-reminder-scheduler.test.ts`:
the test still expected `expo-notifications` 58.1.11 after the approved 58.1.12
upgrade. Other Data cases: 1,026 PASS / 1 FAIL. Hosted exports were skipped.

Both public Notifications tarballs match their locked SHA-512 SRI. Of the exact
internal modules imported by the app, runtime JavaScript files are unchanged;
the `Notifications.types` declaration/source changed. Local focused reminder
tests 13/13 and TypeScript PASS on this follow-up candidate. The follow-up
changes only this version assertion, retaining the explicit local import list,
runtime-barrel exclusion and all capability gates. The synthetic `expoVersion`
values in other tests are fixture data, not installed-package pins. This is a
dependency-linked correction within the same owner-approved CI baseline.

No new feature, finance behavior, notifications registration, permission,
credential, workflow, native signing or production activation. Fresh exact-head
checks and independent review remain required. P1-01 startup provenance,
P1-03 credential isolation, P1-02 protected workflow integrity and real
Android/iPhone manual Live remain BLOCKED. Issue #7 open; Project #3 last
observed Blocked, live read unavailable (`PENDING_SYNC`); no field write.
No Live dispatch or main merge. Next: publish an additive correction on existing
PR #26 after validation and exact-head recheck, inspect hosted CI, then report
the remaining findings and stop.

---

## CURRENT CHECKPOINT — NATIVE PIN FOLLOW-UP (2026-12-18 UTC)

The owner-approved Expo patch baseline and SSH/disarm change was published to
existing PR #26 as `be0f0fc9654913d1f703c9f402b7aebd01092321`, base/main
`328586169dee2ea37a8a074dfae9861e7c614ba3`. [Hosted mobile run](https://github.com/im-tnyx/TK-Money/actions/runs/50240607953/job/154952029723)
passed locked install, Expo dependency compatibility, TypeScript and theme, then
failed preview tests at the exact native QA pins. Android/iOS hosted exports were
skipped. This is a concrete dependency-linked failure, not a green CI claim.

The bounded follow-up keeps the existing exact native admission policy and
updates only its reviewed Expo 58.1.4 tuple and affected version expectations.
Additional write paths for this dependency baseline are
`scripts/native/mobile-qa-native-baseline.mjs`, `scripts/native/compile-mobile-qa-apk.mjs`,
`scripts/native/verify-mobile-qa-apk.mjs`, `scripts/native/finalize-mobile-qa-test-apk.mjs`,
`scripts/native/mobile-qa-archive.py`, the three affected `tests/preview/mobile-qa-*`
fixtures, and this brief. The owner-authorized goal remains the same; no new
feature, signing flow, credential, workflow, release or production activation.

`npm ci --ignore-scripts` installed the exact new lock. The previous Expo
58.1.3 tarball matched its locked SHA-512 SRI. Comparing both native template
archives found 60 members in each and only `package/package.json` changed:
template version 58.0.39 → 58.0.40 and Expo range ~58.1.3 → ~58.1.4.
The new template SHA-256 is pinned; the Expo native host file SHA-256 is unchanged.
The Expo Updates 58.0.24 public root CA has exactly the prior 1310 bytes,
SHA-256 and certificate identity; only the admitted package version changes.
Seven changed native baseline package tuples keep exact version, tarball URL and
SRI pins. Notification version checks move from 58.1.11 to 58.1.12 without
changing permission or receiver policy. The npm-isolation fixture now parses
the existing `--cache <path>` workflow syntax; the workflow itself is unchanged.

Local Linux Node 24.22.3/npm 11.19.1: native QA focused suites 64 PASS / 1 FAIL.
The sole failure is the existing isolation fixture's strict 0600 assertion:
this environment created a synthetic npm config file as mode 0646 despite
`umask 077`. The assertion remains strict; hosted Linux must verify it. The
earlier 67 SSH/session tests, 37 config/eligibility tests, Expo compatibility,
TypeScript and both platform exports passed on the previous commit. Fresh
exact-head hosted checks for this follow-up are pending; prior results do not
transfer to a new head.

**BLOCKED:** P1-01 startup provenance, P1-03 credential isolation, P1-02
protected workflow integrity, independent review and actual Android/iPhone
manual Live remain unresolved. No Live activation, production dispatch, merge,
bypass or automatic refresh work. Canonical Issue #7 remains open; Project #3
last observed Blocked, live board read unavailable, `PENDING_SYNC` with no
field write. Next safe action: publish this additive native-pin correction to
the same PR after expected-HEAD check, inspect hosted checks, then report
remaining trust findings and stop.

---

## CURRENT CHECKPOINT — DEPENDENCY BASELINE AND DISARM (2026-12-18 UTC)

Owner authorized this bounded implementation in existing PR #26: align the five
Expo patch versions reported by hosted CI and correct manual SSH/disarm. No main
merge or production dispatch. This supersedes the prior configuration slice as
the next implementation task; the Live security and runtime gates remain open.

| Field | Current evidence |
| --- | --- |
| Assignment / writer | Existing PR #26 / Issue #7; Codex current session sole writer, isolated `/tmp/tk-money-pr26` worktree; previous writer Codex Cloud at `29f7d56b3591a1757242f55da7e28282a000772a` |
| Verified starting refs | PR head `29f7d56b3591a1757242f55da7e28282a000772a`, base/main `328586169dee2ea37a8a074dfae9861e7c614ba3`; local PR branch fast-forwarded cleanly to that head; unrelated PR #47 checkout untouched |
| Approved paths | `package.json`, `package-lock.json`, `.github/scripts/codespaces/run-active-preview-login.mjs`, `tests/preview/ssh-login-context.test.mjs`, and this task brief |
| Project | Canonical Issue #7 / Project #3 item `PVTI_lAHOEDS0mc4BuGYZzhNcJc0`; last verified Blocked 2026-12-18T05:35:24Z in prior checkpoint. Live board API unavailable here, intended Blocked → Blocked; `PENDING_SYNC`, no field write |
| Outcome | Candidate prepared and self-reviewed locally; startup provenance, credential isolation, protected delivery, independent review and real device/runtime acceptance BLOCKED |

Hosted [mobile dependency failure](https://github.com/im-tnyx/TK-Money/actions/runs/50234895860/job/154933420293)
at the starting head reported `expo` 58.1.3 → 58.1.4, `expo-blur` 58.0.6 →
58.0.7, `expo-notifications` 58.1.11 → 58.1.12, `expo-router` 58.1.0 →
58.1.1 and `expo-updates` 58.0.23 → 58.0.24. The five `~` ranges and lockfile
now resolve to those exact patches. `npm install --package-lock-only` also
re-resolved permitted transitive dependencies; no dependency gate was suppressed.

Manual `disarm` never reads observer PR metadata, yet the login report required
the retired observer's `ghu_` token format. That token-format admission is removed
only from the disarm login report. The provider/Codespace identity, trusted owner
dispatch, Available rechecks, login shell, name/workspace report, fixed command,
nonce completion, credential stripping, lifecycle lock and Stop remain. The probe
still reports token flags for diagnostic evidence. No activation/refresh path was
enabled or changed.

Local candidate validation on Linux Node 24.22.3/npm 11.19.1, using synthetic
public Expo identity: `npm ci --ignore-scripts` PASS; `expo install --check` PASS;
focused SSH/session/recovery 67/67 PASS; `npm run typecheck` PASS; Android and iOS
Hermes exports PASS. The initial focused test invocation without required public
identity had 2 configuration failures; the rerun with synthetic identity passed
all 67. Focused Expo config/eligibility tests 37/37 PASS; local `git diff --check`
PASS. Final exact commit/hosted checks are pending at this checkpoint. These
checks do not prove a real Codespaces startup chain,
credential isolation or Android/iPhone Live.

The [failed manual run](https://github.com/im-tnyx/TK-Money/actions/runs/49074568379)
stopped at `Disallowed preview path.` before SSH; its dispatch `pr_number` is not
available from retrieved run metadata/logs, so its selected PR is UNKNOWN. At
that time PR #26 had 16 rejected paths; the current candidate contains trusted
workflow/controller paths and remains ineligible as ordinary source-only Live.
Do not loosen the allowlist to self-test it.

**Security stop:** P1-01 startup/provider provenance and P1-03 same-UID credential
isolation remain unresolved. P1-02 protected workflow integrity and independent
review also remain open. Do not activate Live, dispatch a provider operation,
claim manual success, merge or bypass. Next: inspect exact-head hosted checks
after authorized branch publication, obtain independent review and privately
resolve startup/credential trust before separately approved protected delivery
and Android/iPhone runtime acceptance. Automatic refresh/No Wake transport stays
separately blocked.

---

## CURRENT CHECKPOINT — REPOSITORY-VARIABLE EXPO SETUP (2026-12-18 UTC)

This bounded configuration slice is authorized by the owner's current chat request:
implement the pasted environment-driven setup using the three Repository variables
already added, **in existing PR #26**. It supersedes the earlier planning-only
write limit only for this setup. R1–R6 Live recovery, production activation and
all unresolved security/transport gates below remain separate and blocked.

| Field | Current evidence |
| --- | --- |
| Task / writer | PR #26 / Issue #7; Codex Cloud `/root`, sole writer for this requested configuration slice; no delegation |
| Previous writer / workspace | ChatGPT documentation checkpoint at `f754140700fed26ebacded676b358846c68d7d8f`; previous private/unpublished workspace UNKNOWN |
| Branch / prior HEAD | `fix/codespaces-ssh-login-context` / `f754140700fed26ebacded676b358846c68d7d8f`, verified live and fetched before writing; local initial checkout clean |
| Base | `328586169dee2ea37a8a074dfae9861e7c614ba3` (`main`), verified unchanged before publication preparation |
| Scope | Dynamic Expo config; trusted Live/EAS/CI/native-QA public-variable propagation and identity comparisons; matching focused tests; local/EAS setup docs and this brief |
| PR decision | Continue existing [PR #26](https://github.com/im-tnyx/TK-Money/pull/26), no new delivery branch/PR; existing source/target retained |
| Project | Canonical Issue #7, item `PVTI_lAHOEDS0mc4BuGYZzhNcJc0`, [Project #3](https://github.com/users/im-tnyx/projects/3); live Status **Blocked** at 2026-12-18T05:35:24Z, intended Blocked → Blocked, VERIFIED unchanged; no field write, issue closure or duplicate card |
| Context / development | Verified checkout and current owner authorization; configuration candidate implemented and self-reviewed locally |
| Publication / security | Publish only this additive commit to the existing PR branch after expected-HEAD recheck; exact-head hosted checks and independent review still required; no merge, production dispatch, secret/environment/protection change or security waiver |

### Implementation and acceptance

- All three deployment identifiers come from `EXPO_OWNER`, `EXPO_SLUG`,
  `EAS_PROJECT_ID`; required/format validation and derived Updates URL, no fallback.
  Keep `app.config.js` for compatibility with existing trusted/native tooling;
  no unnecessary TypeScript config migration or dependency change.
- `config/expo-project.json` now contains only native package/bundle identifiers.
  The old JSON is preserved byte-for-byte in `config/expo-go-storage-identity.json`
  and only the financial-runtime import points there. This keeps its independently
  approved storage admission behavior unchanged. Native QA's production pins also
  remain unchanged; a project migration does not implicitly authorize storage or QA.
- Existing protected Environments and credential boundaries retained. Workflow
  variables supply config/export/publisher jobs and the credential-free native
  projection. Trusted streaming packs public identity from runner variables, never
  selected-PR code; actual served manifest is checked against that identity. Runtime
  fingerprint includes the deployment identity to prevent stale Metro reuse.
- EAS selectors/build results/card artifacts/dashboard links use trusted public
  environment identity. Keep existing source-only/exact-revision, OTA channel,
  manual-only activation, Stop, No Wake, credential and startup checks.
- `.env.example` is an empty public template, explicitly tracked. Only this exact
  root template is admitted by native workspace validation; loaded/local env files
  remain rejected/ignored. No extra preview mode, Environment, service or workflow.
- [Expo configuration guide](../../docs/EXPO-CONFIGURATION.md) documents local Expo
  dotenv, explicit Node env-file use, existing EAS `preview` environment selection,
  and native project-migration limitations. EAS Cloud needs the same public values
  configured separately; no claim that GitHub variables propagate to EAS Cloud.

Authorized changed paths are the existing app/config files, `.gitignore`,
`README.md`, `docs/EXPO-CONFIGURATION.md`, `config/expo-project.cjs`,
`config/expo-go-storage-identity.json`, the one unchanged-behavior runtime import,
existing Codespaces/EAS/Expo-Go/native helper files and their relevant preview
fixtures/tests, plus the five affected existing workflow files. No dependency or
lockfile edits, finance algorithm/data changes, new runtime infrastructure, shared
router write, main/other-branch writes or R1–R6 advancement.

### Validation and limits

Tested local candidate over prior HEAD `f754140700fed26ebacded676b358846c68d7d8f`
on Cloud Linux, Node 24.22.3; implementation tree identifies the candidate until
its publication SHA is recorded in the PR receipt.

- PASS: TypeScript; Android and iOS Hermes exports; 101 focused preview/EAS/native
  tests; subsequent 59 lifecycle/config/native-workspace tests; final 68 tests for
  config, served identity, changed-identity Metro reuse and packed controller imports.
  Counts overlap and must not be summed. No failures/skips in these focused runs.
- Broad preview run: 660 cases, 654 PASS / 4 FAIL / 2 SKIPPED; nested full Data
  1,027/1,027 and Domain 291/291 PASS. One failure was an isolated copied-starter
  fixture missing the new resolver; fixed fixture then actual manual recovery test
  PASS. Three APK archive failures were inherited credential-key refusal, not APK
  findings; clean-environment rerun passed those checks. Corrected subset run was
  45/46 before that missing-helper fixture fix; the remaining fixture then passed
  separately. Do not report the original full run as green. Two pre-existing
  fixtures skipped: synthetic JKS verification requires OpenJDK 17, and F1 cross-UID
  isolation requires disposable GitHub-hosted CI; fresh hosted execution remains
  necessary. No guards suppressed or tests removed.
- PASS: changed workflows parse and embedded Bash syntax; `git diff --check`;
  unchanged storage snapshot byte comparison. Expo compatibility check initially
  failed before analysis trying to create the inaccessible user telemetry directory;
  telemetry-disabled rerun then hit the same inaccessible home via the API cache.
  With telemetry/API cache disabled (`EXPO_NO_TELEMETRY=1 EXPO_NO_CACHE=1`),
  analysis completed and returned **FAIL**: upstream now expects Expo ~58.1.4,
  expo-blur ~58.0.7, expo-notifications ~58.1.12, expo-router ~58.1.1 and
  expo-updates ~58.0.24; the unchanged lock has 58.1.3 / 58.0.6 / 58.1.11 /
  58.1.0 / 58.0.23. This is an existing dependency-baseline finding, not a config
  validation failure. Package/lock/native-baseline upgrades are outside this
  configuration slice; do not suppress the check or claim a green mobile lane.
  No user-home writes or global settings.
- GitHub variable values: Actions variables API returns **403 Resource not
  accessible by integration**. Owner's screenshot is the evidence that the three
  variables were added; tested public identity matches existing reviewed baseline.
  No variables/secrets were read via a workaround or mutated.
- NOT_RUN: real EAS Cloud build/OTA, authenticated Codespaces/Metro, Android/iOS
  devices, production migration, independent review or merge. No runtime dispatch.
- Required live rules remain App `5032971` **Commit attribution guard** and
  **Attribution guard integrity** with strict up-to-date checks. New-head results
  require read-back; workflow changes remain subject to the existing protected-path
  gate. Existing P1-01/P1-02/P1-03, automatic-refresh/No Wake and device gates remain
  open; this setup does not resolve them. Self-review only; no independent approval.

Handoff outcome: **BLOCKED for protected delivery/production**, with the requested
configuration candidate prepared on PR #26. Next bounded action: verify fresh
published-head CI/review, then owner completes any missing EAS/local public-variable
setup before separately authorized runtime acceptance. No automatic merge/dispatch.

---

## HISTORICAL LIVE RECOVERY CHECKPOINT (previous direction retained below)

## CURRENT OWNER DIRECTION — MINIMAL SECURE LIVE RECOVERY (2026-12-13 IST)

**Status: BLOCKED for production; planning only.** Owner requested the task update first after comparing the existing Tio-Money and TK-Money Live Preview designs, with the explicit preference for simplicity and security together. This section is the single current execution checkpoint and supersedes earlier sequencing, phase labels and proposed implementation roadmaps below and in the PR/Issue history. Earlier scope limits and security requirements remain binding. The historical lock and evidence are retained, not new authorization.

| Field | Current checkpoint |
| --- | --- |
| Task / coordinator | Existing [PR #26](https://github.com/im-tnyx/TK-Money/pull/26), [Issue #7](https://github.com/im-tnyx/TK-Money/issues/7); repository owner coordinates |
| Branch / prior exact HEAD | `fix/codespaces-ssh-login-context` / `94538f78c840152d44852d7e18eec035bf4d802a` |
| Observed main / base | `328586169dee2ea37a8a074dfae9861e7c614ba3`; 50 ahead / 0 behind before this documentation commit |
| Assignment / writer | ChatGPT, current owner-directed documentation-only checkpoint; previous alignment writer ChatGPT; no implementation assignment or authority granted by this update |
| Authorized write paths | This existing task brief only; reconcile existing PR description as secondary handoff, no new task/PR/branch |
| Project / workspace | [Project #3](https://github.com/users/im-tnyx/projects/3) last observed Blocked; live board and local worktree unavailable, PENDING_SYNC; unpublished workspace status UNKNOWN; Issue #7 remains open |

### Required end state (non-negotiable)

- Existing manual GitHub Actions Live operation is the sole activation/selection authority: owner selects eligible PR and platform, uses the existing dedicated preview Codespace, never the editing Codespace; no PR label.
- Expo Go on Android and iOS serves the exact selected revision. Preserve the existing Expo account/login, Metro, compatible tunnel, source sync and development setup.
- A new eligible commit on the currently active selected PR refreshes automatically; unchanged, duplicate, stale, unrelated and inactive events do nothing; safely handle superseded commits. Reuse compatible Metro/tunnel, avoid unnecessary rebuilds.
- Zero periodic PR metadata polling, scheduled refresh or hidden timer/retry replacement. No new commit means no unnecessary refresh/build/metadata or lifecycle operation. Bounded manual startup/readiness checks are distinct from periodic refresh.
- Manual Stop shuts down the dedicated Codespace. Push must never start, wake, reconnect to or re-arm stopped/inactive Codespaces; close/merge ends the selected session. Only a new manual Live may activate again.
- Preserve owner/repository/target identity, immutable SHA/base/source admission, generation and interrupted-refresh safety, credential isolation, trusted startup, existing Merge/Draft/EAS OTA/native APK/AAB/IPA, unrelated app/finance and repository protections.

### Design direction and current facts

Reuse the small existing Tio-Money execution flow (authorization, trusted source sync, Metro/tunnel) where compatible; retain TK-Money's stricter security and manual selection without a label. Do not copy Tio-Money's automatic wake behavior or weaken admission. Its [authorization](https://github.com/im-tnyx/Tio-Money/blob/main/.github/scripts/authorize-codespaces-preview.mjs) uses a label and basic path allowlist; its [workflow](https://github.com/im-tnyx/Tio-Money/blob/main/.github/workflows/tio-money-eas-pr-preview.yml) handles push via workflow_run and can issue POST /start when not Available. Source comparison, not a new runtime/security acceptance test.

- Today's [failed manual Live run](https://github.com/im-tnyx/TK-Money/actions/runs/49074568379/job/150955481912) on main `328586169dee2ea37a8a074dfae9861e7c614ba3` failed at codespaces_eligibility with `Disallowed preview path.` from authorize-codespaces-preview.mjs:74. No SSH/Metro/tunnel job ran. Selected PR input is not visible in retrieved logs; do not assert which PR was selected. At audit time #26 has 16 disallowed tooling/workflow paths, #47 changes package.json/package-lock.json, #31 also includes protected/native paths. The source-only policy is intentional; infrastructure PRs cannot validate their own trusted controller through ordinary Live. Diagnose eligibility first; consider separate safe candidate verification or approved dependency delivery, never blanket allowlisting or bypass. Rejected-path diagnostics are a proposal, not an approved code change.
- The retired periodic worker and activate path deny ACTIVE_POLLING_DISABLED in this candidate; actual main is unchanged. Manual disarm still requires observer-local token format in run-active-preview-login.mjs despite no metadata read in disarm. Review whether this dependency is obsolete, without removing required authentication or startup checks by assumption.
- Push delivery remains BLOCKED/not implemented. Tio-Money-style push SSH/SCP, even with an Available precheck, cannot guarantee No Wake during a Stop race. A running-only authenticated event channel is a target, not a verified transport. The existing real relay opener denies ACTIVE_RUNTIME_TRUST_UNVERIFIED. No enable/deploy, new infrastructure or transport implementation is approved.
- Existing relay/Worker/Durable Object/signed protocol and extra supervision are experimental candidates, not presumed necessities. Propose minimal keep/change/remove decisions with security rationale; no removal, rewrite, refactor or deployment in this slice. Simplicity must not weaken security; security must not justify unrelated redesign.

### R1–R6 execution roadmap (owner-directed update, 2026-12-13 IST)

**Current action: R1 only, read-only.** The owner requested this roadmap update, not implementation approval. The roadmap replaces the previous four-step sequencing in this current section; all mandatory requirements and security gates above remain binding. Keep the previous sequencing as historical evidence below. No new task, PR or branch.

| Step | State | Deliverable / exit gate |
| --- | --- | --- |
| R1 Architecture Reconciliation | NEXT — read-only | Reuse existing Tio-Money/TK-Money comparison; review necessity of existing 30 changed files; identify precise keep/modify/remove paths, minimum security controls, alternatives and tests; stop for explicit approval. |
| R2 Preview Authorization | PLANNED — not authorized | Diagnose Disallowed preview path; distinguish application/source-only, dependency-changing and trusted infrastructure PRs. Propose smallest safe testing/eligibility strategy and actionable rejected-path diagnostics; no blanket allowlist, policy bypass or untrusted controller execution. |
| R3 Manual Live Recovery | PLANNED — not authorized | Simplify existing manual flow where safe; address SSH login context, obsolete observer dependency, startup provenance and credential isolation; retain identity, exact source, Metro/tunnel, Stop and existing Expo login. Verify actual authorized runtime, not merely fixtures. |
| R4 Automatic Refresh | BLOCKED — transport unresolved | Use existing supported running-only authenticated event delivery if proven. Refresh only eligible commits of the active selected PR, no label/polling/wake. Reject lifecycle-capable push SSH/SCP and check-then-connect races. If constraints cannot all be met, report incompatibility and bounded alternatives; STOP for owner decision. |
| R5 Complexity Cleanup | PLANNED — not authorized | Only approved removal/simplification of experimental or obsolete components shown unnecessary by R1–R4; no blanket deletion, rewrite or new architecture. Preserve required security and regression tests. |
| R6 Security and Runtime Acceptance | BLOCKED — gates open | Independent exact-revision review, fresh CI, protected-workflow disposition, real Android/iPhone Live and refresh/Stop/no-wake/close-merge acceptance, existing working flows preserved. Separately authorized delivery and exact-head squash approval; no agent bypass. |

**R1 scope and concrete output:** Inspect only unresolved differences in eligibility, SSH/disarm, source sync, Metro/tunnel, process/session ownership and transport. Use prior evidence rather than repeat completed research. Identify selected PR for the failed run only if reliable input is available. Produce a file-by-file decision matrix with keep/modify/remove, rationale, exact proposed write paths, minimum changes, alternatives (including no change), security implications, focused acceptance checks, and a bounded stop condition for each proposed implementation slice. Assess safe candidate verification separately from ordinary source-only Live. Existing manual workflow, dedicated Codespace, Expo login, exact SHA/identity/source policy, compatible Metro/tunnel and Stop are keep-by-default. Observer-only authentication, extra session/process supervision, relay/Worker/Durable Object/custom signing are necessity-review candidates, not preapproved removals. Stop after the proposal; no runtime dispatch, implementation or speculative transport work.

**Final acceptance:** manual activation of selected eligible PR and platform; exact source on Android and iOS Expo Go; eligible active push auto-refresh and compatible tunnel reuse; no work on unchanged/duplicate/stale/unrelated/inactive events; no periodic metadata polling, mandatory PR label or unnecessary rebuild; manual Stop and no start/wake/reconnect/re-arm on later push, including Stop race; close/merge terminates session; existing authentication, startup provenance, credential isolation, generation and source checks preserved; Merge/Draft/EAS OTA/native builds and unrelated app behavior unchanged. All applicable security, independent review and delivery gates remain mandatory. R3/R4/R6 runtime verification must follow separately authorized safe delivery/testing sequencing; ordinary Live cannot self-test protected infrastructure changes.

**Execution boundary:** owner approval of this documentation roadmap is not approval of R2–R6, any new component, removal, credential, provider operation, merge or protection change. R1 is the next safe review; before every write slice obtain exact file scope and owner approval. No automatic advancement based on historical phases, CI green or generic continuation.

### Roadmap publication evidence (2026-12-13 IST)

Prior exact HEAD for this roadmap-only commit: `11bec81a83d5de979809d888475f8e72dd54f9b5`; observed main/base `328586169dee2ea37a8a074dfae9861e7c614ba3`, 51 ahead / 0 behind. Owner requested R1–R6 roadmap update; ChatGPT is documentation-only writer for this slice. Only this existing brief is authorized for branch publication, plus secondary PR description reconciliation. Existing implementation/tests/workflows, main and other branches remain unchanged. Local unpublished workspace UNKNOWN; local git diff --check and direct Project #3 inspection unavailable (PENDING_SYNC); Issue #7 stays open.

Fresh hosted logs at `11bec81a83d5de979809d888475f8e72dd54f9b5` verified 316 theme + 660 preview + 501 attribution fixtures + 48 integrity fixtures + 12 isolated workerd + 60 governance = **1,597/1,597** passing tests; TypeScript and Android/iOS exports PASS. [Mobile](https://github.com/im-tnyx/TK-Money/actions/runs/49075528387/job/150958552667), [Workerd](https://github.com/im-tnyx/TK-Money/actions/runs/49075528525/job/150958553499), [Fixtures](https://github.com/im-tnyx/TK-Money/actions/runs/49075528394/job/150958552758), [Governance](https://github.com/im-tnyx/TK-Money/actions/runs/49075528380/job/150958552557). Genuine App 5032971 [attribution PASS](https://github.com/im-tnyx/TK-Money/runs/150958904464), [integrity FAIL](https://github.com/im-tnyx/TK-Money/runs/150958909680); [trusted runner](https://github.com/im-tnyx/TK-Money/actions/runs/49075548227/job/150958684159) confirms current base and exactly the protected workflow paths .github/workflows/expo-pr-preview.yml and .github/workflows/preview-relay-runtime.yml. Prior-head evidence only; fresh checks on roadmap commit must be read back independently. No independent approval or actual device acceptance; P1-01/P1-02/P1-03 and No Wake remain unresolved. No bypass eligibility or merge.

### Historical four-step sequencing (superseded by R1–R6 above)

1. **Next: focused read-only reconciliation.** Use the already collected comparison and fresh exact-head evidence; inspect only unresolved differences in source eligibility, manual SSH/disarm, source sync, Metro/tunnel and lifecycle/transport. Identify the exact failing selected PR only from reliable input if available. Produce a minimal file-by-file keep/change/remove proposal, alternatives including no change, security implications, focused acceptance checks, exact proposed paths and stop condition. Distinguish application/source-only testing from trusted infrastructure/dependency changes. Stop for explicit owner approval. No implementation, runtime dispatch or repeated generic research in this step.
2. **Proposed, not authorized:** smallest manual Live correction, only after the owner approves the bounded file scope and necessary P1 security dispositions. Verify dedicated identity, real SSH startup provenance, credential separation, immutable source and Stop. Do not claim manual operation works from synthetic tests; applicable authorized Android/iOS runtime checks required.
3. **Proposed, not authorized:** automatic refresh via an existing supported running-only event transport if proven. Evaluate no new infrastructure first; reject lifecycle-capable auto SSH and polling. If a safe transport cannot satisfy all constraints, report the exact incompatibility and bounded options and STOP for owner decision. No fallback that violates No Wake or automatic refresh.
4. **Proposed, not authorized:** minimal approved cleanup and exact-head regression/security review, actual Android/iOS Live/refresh/Stop/no-wake/close-merge acceptance with owner-authorized delivery sequencing. Independent review, protected workflow disposition and separate exact-revision merge approval remain mandatory; no production activation or merge now.

### Evidence and remaining gates

Prior exact HEAD `94538f78c840152d44852d7e18eec035bf4d802a`: fresh CI logs verified 316 theme + 660 preview + 501 attribution fixtures + 48 integrity fixtures + 12 isolated workerd + 60 governance = 1,597/1,597 tests; TypeScript and both exports PASS. [Mobile](https://github.com/im-tnyx/TK-Money/actions/runs/49073974334/job/150953670953), [fixtures](https://github.com/im-tnyx/TK-Money/actions/runs/49073974266/job/150953670696), [workerd](https://github.com/im-tnyx/TK-Money/actions/runs/49073974286/job/150953670880), [governance](https://github.com/im-tnyx/TK-Money/actions/runs/49073974280/job/150953670621). CI candidate tree matched prior HEAD. Genuine App 5032971 [attribution PASS](https://github.com/im-tnyx/TK-Money/runs/150954032780), [integrity FAIL](https://github.com/im-tnyx/TK-Money/runs/150954037500), [runner](https://github.com/im-tnyx/TK-Money/actions/runs/49074005923/job/150953838125) named exactly .github/workflows/expo-pr-preview.yml and .github/workflows/preview-relay-runtime.yml. This is prior-head evidence, not PASS on the new documentation commit. Fresh checks and read-back required.

Open: P1-01 startup/provider provenance (owner-reported writable restore input/ancestry; no tampering proven), P1-03 credential isolation (same UID and sanitized env are not isolation; archive payload match is not provenance), P1-02 protected workflow integrity; automatic delivery/No Wake, independent review and actual device/runtime acceptance unresolved. No integrity bypass eligibility, no risk acceptance, no merge. Existing protected rulesets remain unchanged.

Documentation-only update; no new workflow, dependency, credentials, service, runner, listener, relay, permission, provider operation, product changes, main/other-branch writes, history rewrite or issue closure. Preserve historical evidence and all code. Local git diff --check and direct board inspection unavailable; verify remote exact-path/tree and links, record new head/checks in PR handoff. Do not advance implementation on a generic continuation or earlier roadmap.

---

## HISTORICAL OWNER SCOPE LOCK — 2026-12-11 (retained evidence; current direction above controls sequencing)

**STOP SCOPE EXPANSION.** The repository owner has explicitly narrowed PR #26 to fixing the existing Codespaces Live Preview behavior. This section is the controlling task-specific instruction for all agents resuming PR #26. It supersedes earlier implementation roadmaps, phase labels, next-action instructions, proposed architecture and permissions in this brief, the relay README, PR/Issue handoffs and historical review comments wherever they conflict. Historical material is retained as evidence, not as authority to continue. Follow the applicable AGENTS.md instructions; do not treat prior implementation, a passing test, a tracker status or an agent recommendation as new owner authorization.

### Owner's required outcome (only)

1. Fix the actual existing SSH login-context error in the manually initiated Live Preview, without fabricating provider identity or weakening authentication and source admission.
2. Start Live only through the existing manual GitHub Actions operation; use the existing dedicated preview Codespace and selected eligible PR.
3. Refresh the running, active selected PR upon a new eligible commit push so the phone receives the updated application in Expo Go. Reuse the existing compatible tunnel and Metro behavior. Ignore unchanged, duplicate, stale, unrelated or inactive events; coalesce superseded commits safely.
4. Remove the 90-second periodic GitHub metadata polling/automatic refresh timer from the delivered solution. With no new commit, perform no unnecessary refresh, build, periodic metadata check or lifecycle operation. Do not replace it with another polling interval, scheduled workflow or hidden refresh loop.
5. If the Codespace is stopped or the Live session is inactive, ignore the event without starting, waking, reconnecting to or re-arming it. Preserve manual Stop, selected-PR close/merge terminal behavior and the existing exact-source and generation checks. No automatic activation or lifecycle changes on push.
6. Preserve existing Expo account/login, Expo Go on Android/iOS, existing tunnel and development setup, Merge, Draft Preview, EAS OTA, native APK/AAB/IPA build setup, and unrelated application/finance work. Preserve all existing security protections.

### Mandatory execution rules — no autonomous expansion

**Owner-approved follow-up (2026-12-11): correct the two polling-removal CI regressions and connect selected-PR push refresh only if a supported No Wake transport is established without scope expansion. NO PR LABEL.** Manual Live selection remains the sole selection/activation authority; never require a label or automatically select an arbitrary pushed PR. No polling, periodic retry, timer, new credentials, service, runner, provider listener or security relaxation.

Exact prior head `0ca0e5450eb5a4b0e6d49725b4cf07254c236aca`: mobile job [149765254315](https://api.github.com/repos/im-tnyx/TK-Money/actions/jobs/149765254315) reported 211/211 theme and 538/540 preview, two failures: fixture undefined mergeBase and a static assertion for the retired activation source-policy call. Correct only `tests/preview/active-preview-session.test.mjs`, `tests/preview/live-source-tree.test.mjs` and this brief. Preserve actual manual and isolated event source-validation gates and verify retired activation denial. Exact-head hosted CI is required; local checkout/git diff --check unavailable. Prior workerd and fixture checks passed; genuine App 5032971 attribution passed, integrity failed for protected workflow delivery. No source/workflow change in this corrective commit. Issue #7 open/Blocked; Project #3 PENDING_SYNC, no board write.

**Push delivery: BLOCKED, not implemented.** The existing Tio-Money push signal and trusted workflow_run use a lifecycle-capable SSH route. GitHub CLI's [connection implementation](https://github.com/cli/cli/blob/trunk/internal/codespaces/codespaces.go) explicitly calls StartCodespace when connection readiness observes Shutdown, so a pre-SSH Available check is not an atomic No Wake guarantee. The [documented SSH options](https://cli.github.com/manual/gh_codespace_ssh) do not expose a no-start option. The existing isolated relay opener still denies with ACTIVE_RUNTIME_TRUST_UNVERIFIED; do not enable it or introduce another transport/service without a separately approved bounded design and required trust evidence. No dummy trigger or claim of automatic refresh. Keep the polling removal, manual flow, Stop, and security blockers intact. Stop after these test corrections and report the blocker for an owner decision; do not advance prior phases.

- **Current bounded owner authorization (2026-12-11): remove the 90-second polling first, and STOP.** The owner's explicit instruction authorizes only removal of the periodic worker loop and launch, denial of the retired activation path, related focused regression updates and this documentation. Allowed paths: this brief, `.github/scripts/codespaces/active-preview-session.mjs`, `.github/scripts/codespaces/run-active-preview-login.mjs`, `.github/workflows/expo-pr-preview.yml`, `tests/preview/active-preview-session.test.mjs`, `tests/preview/ssh-login-context.test.mjs`, `docs/EXPO-PREVIEW.md`. Preserve manual eligibility, disarm/recovery, sync/verification, Metro, Stop and unrelated workflows. No replacement automatic refresh, timer, new infrastructure, security relaxation, merge or runtime dispatch. **Interim behavior:** manual Live still serves the selected revision when its existing gates succeed; new remote commits do not auto-sync until separately approved push-based delivery is implemented. Existing deployed main and running legacy processes are not changed by the PR commit. Validate the exact changed paths and fresh checks, report limitations, then stop. No further work is authorized.
- Before any implementation slice, present the precise problem, smallest supported solution, alternatives (including doing nothing), exact proposed files, security implications, focused acceptance checks and stop condition. Obtain explicit owner authorization for that bounded slice before writing. Make only the approved changes. At its end, report exact changed paths, commit/check evidence, blockers and the next proposed action, then stop.
- A generic "go", "next", "continue", a review result or an old handoff must not be used to authorize a different or expanded scope. A continuation may only refer to the single clearly identified, bounded action the owner just approved. When unclear, ask for a specific decision rather than inventing work.
- Reuse the existing implementation first. Do not independently add abstractions, refactors, optimizations, generalized reliability systems, additional phases, repeated research/test iterations, unrelated fixes, or extra commits. Tests must directly verify an approved change or an explicitly approved safety prerequisite. Do not continue just because more work is technically possible.
- No new Cloudflare Worker/Durable Object/relay service, Ed25519 ticket or custom signing architecture, privileged helper, separate identity/runtime infrastructure, Metro supervisor redesign, new workflow/service/runner/dependency, token/credential/permission, listener, provider configuration change, or paid infrastructure may be implemented, expanded, enabled or deployed without a separate explicit owner decision. The existing candidate code is historical work to evaluate, not permission to advance it. Do not delete, revert, force-push, split, merge or rewrite existing commits without separate authorization.
- If a minimal supported event transport cannot guarantee No Wake or required security, report the exact technical blocker and bounded options. STOP rather than silently relax a requirement, invent another infrastructure solution or initiate a new phase. An architectural impossibility or unresolved prerequisite is a valid blocked outcome, not a reason for autonomous implementation.
- Keep existing security blockers visible: P1-01 startup/provider provenance, P1-03 credential isolation and P1-02 protected workflow integrity. Owner-reported Steps 13–17 identified a writable provider startup input and writable ancestry (shared directory 0777, restore file 0646) and coupled Expo authentication/signing/Metro code paths. Archive payload match (1322/1322) is not runtime isolation proof. No credential disclosure, provider-file edits, security bypass, real opener activation, production dispatch or risk acceptance is authorized. Do not treat simplification as permission to ignore a blocker.
- No changes to main, PR #31, other PRs, shared task pointer, project board, Issue closure, or GitHub rulesets. Separate action-specific owner approval is mandatory for implementation beyond this document, protected delivery, merge and production/device validation.

### Completion and handoff

The goal is to repair the existing Live Preview, not build a new platform. A successful candidate must satisfy the owner outcome above with the smallest necessary reviewable diff, focused tests, verified exact-head checks, independent review and the applicable actual runtime/device evidence before separately authorized delivery. Do not claim production readiness from synthetic tests. Keep Issue #7 open/Blocked and Project #3 PENDING_SYNC until its status can be verified; no board write. Preserve published history and current fail-closed behavior. Existing 43 commits at 1308b809082267d568dfcc40177245879e55705e (base 6c855788e280bc59ebf131509cd1788fc3393d8c) remain intact; no functional change in this scope-lock commit. Local worktree and git diff --check unavailable in connector-only session; perform remote path/readback checks and record fresh CI separately.

**Next decision belongs to the repository owner. Do not automatically advance E4A, E4B or any previous roadmap.**

---

## Historical task brief and implementation evidence (not active scope authorization)

| Field | Value |
| --- | --- |
| Status | BLOCKED for production Live; latest main reconciliation only; runtime/security and protected-delivery gates remain open |
| Objective | Restore provider-established identity and local observer authentication for trusted SSH controller calls without weakening existing gates |
| Implementation owner | ChatGPT, GitHub-connected session, sole writer for this slice |
| Coordinating owner | Repository owner |
| Approval evidence | Owner request 2026-12-06: go ready to review follow agent.md, after the approved narrow login-context plan |
| Branch / base SHA | `fix/codespaces-ssh-login-context` / `b9a1f93084ae2d4ccf72f4b10e6c78650a2e35a3` (initial base `acdfa77d974f0cf9126f1eb931db1072cb840eaf`) |
| Previous verified PR checkpoint | `96b0c70ba19606b860fb6c61c09563ab11ef367b`; see rolling Issue #7 and PR #26 for integrated HEAD |
| PR | [PR #26](https://github.com/im-tnyx/TK-Money/pull/26), open and Ready for review; not merge-ready |
| Tracking Issue / Project item | [Issue #7](https://github.com/im-tnyx/TK-Money/issues/7), existing canonical item |
| Project status / metadata | Last owner-side verified Issue #7 Blocked, P0 Foundation Task v0.1.0; fresh board read unavailable. Separate Currency PR #22 merged; Issue #21 remains open. |
| Project sync | PENDING_SYNC for direct live board read, 2026-12-07; keep Blocked and preserve all other fields, no duplicate or Project write |

## Current delivery roadmap (owner-approved scope, 2026-12-06)

Canonical tracker: [Issue #7 Active Handoff](https://github.com/im-tnyx/TK-Money/issues/7), [PR #26](https://github.com/im-tnyx/TK-Money/pull/26), [Development Board #3](https://github.com/users/im-tnyx/projects/3). Read the rolling issue checkpoint first for current HEAD and CI; historical sections below are evidence, not active instructions. Preserve the existing branch, owner and all unrelated flows. Owner explicitly confirmed the following final contract and continued correction of the observed production failure.

| Event | Required result |
| --- | --- |
| Manual Live Start | Start only the verified dedicated preview Codespace; select one eligible PR and serve the exact immutable revision in Expo Go. |
| New eligible active-PR commit | One logical refresh per SHA; deduplicate and coalesce superseded events; reuse compatible tunnel. |
| Duplicate, unchanged, stale, unrelated or inactive event | Ignore; no refresh, source mutation, generation activation or wake. |
| No commit | No periodic GitHub metadata polling or unnecessary rebuild. |
| Selected PR merged or closed | Terminal notification; revoke the selected Live generation, invalidate queued refreshes and terminate its refresh session. Revalidate open PR before mutations; handle races with the existing lock/recovery boundary. No post-terminal re-arm. |
| Main push after merge | Existing main Expo Go Projects-card publisher continues independently; no additional EAS trigger or changes. Never wait for EAS success to revoke, or re-arm on EAS failure. |
| Manual Stop | Existing provider-only Shutdown operation. |
| Event after Stop, merge or close; reopened PR | No automatic wake or activation. Require a new manual Live activation. |

Implementation sequence:
1. Resolve the actual [production Live failure](https://github.com/im-tnyx/TK-Money/actions/runs/47662444809/job/146122852966): `ACTIVE_CONTROL_FAILED: ACTIVE_CODESPACE_NAME_MISSING` on main `9a34d336fbf59c0288818b547cdae9ff22de3bc7` (old non-login disarm call). The reviewed candidate login runner is not deployed. Preserve fail-closed identity checks; never synthesize CODESPACE_NAME or copy credentials to bypass.
2. Establish P1-01 actual private startup/provider provenance and P1-03 credential isolation, not just boolean/metadata-only probes. Current GitHub connector cannot execute the existing Codespace terminal; this is the concrete runtime prerequisite. Do not repeatedly re-run the failed production workflow.
3. Prove supported authenticated non-waking delivery, including merge/close/Stop races and disconnect handling; ordinary gh SSH can wake a stopped Codespace. No new credential, external relay, runner, permission or public listener without separately approved scope. No periodic polling replacement until a real transport is established.
4. Implement trusted selected-PR commit and terminal event admission, generation/SHA deduplication, serialized refresh/revocation and removal of periodic observer. A selected PR close or merge (including close without merge) is terminal regardless of publication result. Do not claim an atomic cross-service stop or allow queued/stale events to re-arm. Entire Codespace Shutdown remains manual; this contract authorizes refresh-session termination, not new automatic lifecycle permission.
5. Exact-head regression tests, independent security review, P1-02 protected workflow disposition and separate owner merge authorization. Verify main CI before any separately authorized production validation.
6. Actual Android/iPhone Live, selected-PR commit refresh, no-commit/duplicate/foreign-event no-op, tunnel reuse, selected-PR merge/close terminal behavior and stale/reopen no re-arm, Stop and no wake. Verify existing main publishing without modifying Merge, Draft, OTA, CI, Stop or Expo login. Keep Issue #7 open until all applicable acceptance is verified.

Latest functional candidate `abe220add340b3a10b7640523fdd56fc3e4b4618`: [mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/47665427397), [fixtures](https://github.com/im-tnyx/TK-Money/actions/runs/47665427448), [guard](https://github.com/im-tnyx/TK-Money/actions/runs/47665425313). Actual logs: 58 theme + 192 preview + 501 attribution + 18 integrity = 769/769, both platform exports; executed suites zero failures/skips/cancellations. Genuine App 5032971 attribution PASS (146132471564), required integrity FAIL (146132478125) solely protected preview workflow. Prior Linux regression evidence does not prove actual provider startup/credential isolation. P1-01/P1-03/P1-02 and no-wake transport remain open. This roadmap revision does not modify production code or authorize a merge, dispatch, protection bypass, credential/infrastructure expansion or issue closure.

Project #3 last verified via owner-connected Development Board browser tab on 2026-12-06: canonical Issue #7 present once under Blocked (two cards in column). Intended status unchanged; no Project write or duplicate card. Direct API write and private terminal execution unavailable. Re-read board when capability permits; otherwise record PENDING_SYNC for the new observation.

## Required context

- [AGENTS.md](../../AGENTS.md), [Project guide](../../.github/PROJECTS.md), [review guide](../../.github/REVIEW_GUIDE.md), [attribution guard](../../docs/commit-attribution-guard.md), [preview runbook](../../docs/EXPO-PREVIEW.md).
- [Prior diagnostic task](../archive/2026/2026-12-06-codespaces-ssh-context.md) and [Issue #7](https://github.com/im-tnyx/TK-Money/issues/7) actual diagnostic and owner terminal evidence. Main pointer remains historical; do not overwrite shared pointer.
- Trusted main `acdfa77d974f0cf9126f1eb931db1072cb840eaf`, owner-squashed PR #25: 744/744 main tests/fixtures, both platform exports and main Projects-card publication PASS. Preserve Currency Draft PR #22 at `c6e23bcdeed677726f89651e37f433050d63cbe4` (788/788 exact-head tests, both genuine App guards PASS).

## Verified production and owner-side evidence

- [Actual Actions diagnostic](https://github.com/im-tnyx/TK-Money/actions/runs/47633266620/job/146030470932) on exact trusted main: Linux and CODESPACES true, name and provider-local token absent, canonical workspace true. API identity and availability gates passed before/after the probe. Earlier run 47633166895 failed closed with SSH_DIAGNOSTIC_NOT_AVAILABLE.
- Owner's Windows direct remote Node stdin command reproduced name mismatch and missing token. External interactive SSH confirmed SSH_CONNECTION, name and token present. The owner then used bash --login -s with a fixed boolean-only shell program and observed Linux, exact name, token presence and ghu_ format all true. This demonstrates a viable login context, not token authorization or trusted startup provenance.
- Prior stat-only report found non-root-owned group/other-writable provider metadata. Owner reference flags show system and user startup files exist and provider-related references, but no complete initialization chain or reviewed file contents. Ordinary login startup runs profile code; the existing same-UID remote execution trust limitation is not an isolation boundary. Do not blindly trust metadata, inject expected name or copy credentials.

## Scope and decisions

- Allowed writes: this brief; .github/scripts/codespaces/run-active-preview-login.mjs; .github/workflows/expo-pr-preview.yml; tests/preview/active-preview-session.test.mjs; tests/preview/ssh-login-context.test.mjs; docs/EXPO-PREVIEW.md. All other paths read-only, including diagnostic runner/probe, existing active controller, Metro scripts, EAS workflow, devcontainer, dependencies, product and Currency files.
- Candidate design: only two trusted active-controller SSH call sites use a fixed login-shell command. Preserve Node stdin program bytes, operation argument tuple, independent API dedicated-name/ID/owner/repository/label/Available verification, existing controller checks, worker token IPC and stripped child env. Validate the exact owner/repository/main/dispatch/first attempt and argument shape on the runner. Reuse bounded diagnostic transport and report parser. Use a read-only login context probe before each control call and require actual Linux/context/name match, provider-local token presence/format and workspace match. No manual identity/token fallback or credential forwarding. Redirect login stdin away from program stream; only fixed safe arguments. Do not emit raw profile/SSH output. Keep other Live steps, Stop, EAS, lifecycle and wake/queue policy unchanged.
- **Blocking review prerequisite:** owner-side login-shell success does not establish trusted startup provenance. Before merge/production use, review the actual transitive system/user login initialization and provider data provenance, including the writable metadata concern; explicitly disposition residual same-UID trust and profile side effects. The candidate is for review, not approval to execute arbitrary unreviewed startup code on production. A failed probe or transport must stop before further source sync; no retry/fallback to a broader token. Do not claim atomic remote state or protection from malicious same-UID code. Existing login may execute code before the streamed probe; redaction cannot make that a trusted provenance check.
- No new PAT, secret, Environment, permission change, direct profile sourcing, credential-file contents, environment dumps, rebuild, editing Codespace changes, shared pointer changes, branch rewrite, PR #22 merge or production dispatch. Owner authorization covers implementation/review only. Protected workflow change is expected to fail integrity; no exception authorized.

## Validation and review

- [ ] Exact-head tree and allowed path comparison; unchanged controller and other workflow steps.
- [ ] Regression tests: exact command and safe arguments, login stdin delivery, positive/negative report and credential isolation, bounded/noisy transport, identity and availability denial, fixed success/error reporting, workflow placement and unchanged Stop/EAS.
- [ ] Executable GitHub mobile and fixture CI plus exact-head genuine App 5032971 checks. Expected integrity denial solely for protected workflow. GitHub-only; local working tree, git diff --check and direct authenticated provider shell unavailable.
- [ ] Independent security review and actual startup provenance disposition; no fabricated approval. Owner separately authorizes merge and any integrity-only PR exception, then verifies post-merge CI before separate production dispatch.
- [ ] Actual Live, automatic refresh, Stop/no wake, Ready OTA and Android/iOS acceptance remain pending in Issue #7. Diagnostic or CI success is not production recovery.

## Handoff

Publish task checkpoint before source. Keep Issue #7 open/Blocked; no duplicate Project card. Preserve PR #22 Draft and PR #25 source. Next: implement narrowly scoped candidate, verify exact-head CI and present blocking startup provenance and protected delivery findings for review.

## Candidate implementation checkpoint

- Implemented bounded runner and two live controller call-site replacements, reusing the unchanged diagnostic bounded transport/parser and existing active controller. A per-call completion nonce is appended to the original trusted stdin bytes to reject ordinary premature successful exits; it is not a security attestation. Additional direct Linux fixture and mocked transport/authorization/failure tests; no provider runtime claimed. Expected fresh CI and exact candidate SHA recorded on PR.
- Startup provenance is a blocking review finding, not resolved by this code or test fixtures. No merge or production dispatch; source candidate for independent review. Local repository and direct Project access unavailable.

## P2-01 review remediation (2026-12-06)

- Owner authorized the next remediation following the exact-head review of `e957c4000d2eb89e6d659c1fa93c2119fc7ea8f3`. Within existing allowed paths, replace semicolon-only unset with builtin unset and explicit failure exit; deterministic real Bash fixture marks restricted synthetic variables readonly, runs the actual generated command body and proves no Node execution or completion on failure. Prior positive login fixture remains.
- P1-01 startup provenance and P1-02 protected workflow gate remain open. Inherited nested executable config (P1-03) and oversized refresh checkpoint (P2-02) are separate approved hardening slice from trusted main, with disjoint source paths and its own brief/PR; do not claim they are fixed by this commit. No merge or production dispatch. Prior 753 tests remain historical; expected 754 at new head, pending fresh CI. Project direct verification PENDING_SYNC.

## Latest main integration (2026-12-06)

- Owner explicitly requested integration of latest main into PR #26 only. Previous PR HEAD `ced4295bbe3c781449cae85ba8aa002706df4dfb`; previous common base `acdfa77d974f0cf9126f1eb931db1072cb840eaf`; current trusted main `9a34d336fbf59c0288818b547cdae9ff22de3bc7`, the verified normal squash of [PR #27](https://github.com/im-tnyx/TK-Money/pull/27). Main post-merge [mobile and Projects-card CI](https://github.com/im-tnyx/TK-Money/actions/runs/47642885748), [fixture CI](https://github.com/im-tnyx/TK-Money/actions/runs/47642885698) and [attribution audit](https://github.com/im-tnyx/TK-Money/actions/runs/47642885714) completed successfully; 754/754 tests/fixtures on that exact main.
- The six existing PR paths and seven incoming main paths are disjoint. Preserve the published branch history via a two-parent merge commit, first parent previous PR head and second parent current main. Import all seven main file entries byte-for-byte; preserve every existing PR entry except this evidence checkpoint and the planned runbook reconciliation in docs/EXPO-PREVIEW.md. No additional functional source change, force-push, branch deletion, or protection edit.
- Integrated shared semantic source policy and verified pre-import size-denial recovery come from main, not new PR #26 implementation. P2-01 fail-closed sanitization stays unchanged; P2-02 specific checkpoint defect and P1-03 specific nested configuration admission are delivered by PR #27. The broader same-UID credential and Expo session boundary, actual transitive startup provenance (P1-01), and protected workflow delivery (P1-02) remain blocking. The post-fetch 128 MiB check is not a network or disk quota.
- Fresh integrated CI expected 764 tests/fixtures (58 theme, 187 preview, 501 attribution, 18 integrity); exact integrated result must be verified separately. App 5032971 integrity denial is expected solely for .github/workflows/expo-pr-preview.yml; no exception or merge authorization. Technical integration is not independent security approval or production readiness.
- Keep [Issue #7](https://github.com/im-tnyx/TK-Money/issues/7) open/Blocked. Issue records a verified owner-side post-merge board observation (Issue #7 Blocked, Issue #21 In Progress); direct live board access for this integration is unavailable, PENDING_SYNC, no Project write. Local main/branch and git diff --check unavailable in connector-only session. Preserve shared current pointer, PR #22 source HEAD `c6e23bcdeed677726f89651e37f433050d63cbe4` (currently Ready for review by independent owner-side action), PR #27 source and merged main. Next: exact-head integrated security re-review and resolve startup/credential isolation before separate merge and runtime authorization.

## Runtime isolation feasibility extension (2026-12-06)

- Owner explicitly chose the existing branch ("is branch par hi kaam kare existing") and confirmed the dedicated Codespace already has the account login. Continue sequentially on PR #26, branch `fix/codespaces-ssh-login-context`, from reviewed HEAD `6ee3967217600fe4b908a35013065d50b9976219`, current main `9a34d336fbf59c0288818b547cdae9ff22de3bc7`. Preserve the existing authenticated Expo session; the owner report is not proof of isolation, effective permissions, or current session validity. No new login, token, PAT, secret, Environment, branch, PR or Project item is required for this feasibility stage.
- Current approved scope is this documentation checkpoint, source inspection and an owner-operated, non-mutating capability survey. Do not alter production startup, credentials, user permissions, Dev Container, Metro, Expo authentication, tunnel, observer, workflows or source policy until the concrete restricted-runtime design is reviewed and authorized. No privilege escalation, Codespace start/rebuild, production dispatch, merge or protection exception. Existing functional implementation and tests remain unchanged.
- Exact previous HEAD passed 764/764 tests and the integrated technical re-review. P2-01/P2-02 resolved; PR #27's specific nested-config admission fix is delivered. P1-01 startup provenance, P1-03 residual same-UID credential exposure and P1-02 protected delivery remain open. Prior CI is historical; fresh checks for this documentation-only HEAD must be verified if required. Preserve PR #22 observed HEAD `2f747d14c8e9aa4aaffc7023587f9131e9725eff` and current state; no change to other branches, main or shared current pointer.

### Locked Expo source evidence and feasibility constraint

TK-Money locks expo 58.1.1, @expo/cli 58.1.23, @expo/ws-tunnel 2.1.1 and @expo/metro-config 58.0.25. The Expo upstream sdk-58 branch was inspected at immutable commit `9ff828e207c199bdf93da51747591a7b6c9aee05`, with a matching CLI package version (not a verified npm artifact byte-for-byte match).

- [BundlerDevServer.ts](https://github.com/expo/expo/blob/9ff828e207c199bdf93da51747591a7b6c9aee05/packages/%40expo/cli/src/start/server/BundlerDevServer.ts#L193) starts the dev server, tunnel and development-session lifecycle together. [MetroBundlerDevServer.ts](https://github.com/expo/expo/blob/9ff828e207c199bdf93da51747591a7b6c9aee05/packages/%40expo/cli/src/start/server/metro/MetroBundlerDevServer.ts#L1321) loads project configuration and instantiates Metro.
- [AsyncWsTunnel.ts](https://github.com/expo/expo/blob/9ff828e207c199bdf93da51747591a7b6c9aee05/packages/%40expo/cli/src/start/server/AsyncWsTunnel.ts#L37) uses a signed tunnel URL and localhost HTTP target for account-backed tunnels; account resolution reads project configuration and uses authenticated APIs.
- [ExpoGoManifestHandlerMiddleware.ts](https://github.com/expo/expo/blob/9ff828e207c199bdf93da51747591a7b6c9aee05/packages/%40expo/cli/src/start/server/middleware/ExpoGoManifestHandlerMiddleware.ts#L147) obtains signing information and signs the manifest. [UserSettings.ts](https://github.com/expo/expo/blob/9ff828e207c199bdf93da51747591a7b6c9aee05/packages/%40expo/cli/src/api/user/UserSettings.ts#L26) and [codesigning.ts](https://github.com/expo/expo/blob/9ff828e207c199bdf93da51747591a7b6c9aee05/packages/%40expo/cli/src/utils/codesigning.ts#L58) establish separate credential and signing state.
- Therefore the entire authenticated CLI cannot be treated as a credential-only proxy; merely changing its UID/HOME would not protect its own credentials/signing material from arbitrary code executed with that UID. A standalone authenticated tunnel/manifest gateway is a proposed design, not a verified supported Expo integration. Do not invoke private Expo APIs or patch vendor code as a production shortcut. Keep actual account login and existing tunnel behavior intact.

### Next discriminating evidence and acceptance

1. In the already-running, independently identified dedicated preview-only Codespace only, collect a bounded read-only capability report: presence/access flags for isolation tooling and management sockets, Linux capability/no-new-privileges/seccomp/user-namespace flags, and metadata-only startup-file/executable ancestor ownership. No credential, profile, auth, signing or provider metadata contents; no sudo, shell tracing, network access, checkout change or process/service start. Do not repeat the already-established SSH login/token presence test. Availability of a binary or permissive sysctl does not prove usable isolation.
2. Owner-controlled private review of actual login initialization chain, all transitive inputs and executable/PATH provenance. A fixed-file stat or successful login is not an attestation. Record only sanitized dispositions and reviewed provenance, without secret-bearing contents. Reject unknown or untrusted dependencies; P1-01 stays open until verified.
3. Based on actual capabilities, select a least-privileged boundary for trusted observer, Expo auth/signing and PR-controlled transformation. Any prototype must use synthetic source/credentials, deny access to trusted homes/state, process memory/credentials, management sockets, privilege escalation, trusted writable tooling and unsafe interfaces. Retain existing manual activation, source/identity checks, automatic compatible refresh, tunnel retention, Stop/no wake, Android and iPhone acceptance, and the existing polling/request budget. Separate supported transport and manifest signing feasibility from mere OS isolation.
4. Review and explicitly authorize the implementation design before changing runtime/identity architecture. If full isolation cannot be achieved with supported Expo interfaces, present the narrower risk or alternate transport decision rather than claiming the P1 finding resolved. Only after fresh regression/security review and separate merge authorization may production validation be considered.

Canonical [Issue #7](https://github.com/im-tnyx/TK-Money/issues/7) remains Open/Blocked. Project direct access unavailable, PENDING_SYNC; no board mutation or duplicate item. Local working-tree verification and actual Codespace inspection unavailable via connector. This checkpoint makes no production security clearance or device acceptance claim.

## Restricted runtime design decision candidate (2026-12-06)

Status: proposal only; basic UID feasibility established, complete credential separation NOT established. Owner requested the next design step on the existing PR #26 branch. This checkpoint is documentation-only. No runtime, identity or security-policy change is authorized by it.

### Evidence and rejected shortcuts

- Owner-operated synthetic test on the identified dedicated Codespace: separate existing nobody UID, non-root, public file readable, private mode-0600 file read/write denied. Earlier unshare and bwrap both exit 1 with permission denial; Docker/Podman and standard Docker/containerd sockets absent; sudo policy allows useradd/runuser. Keep kernel restrictions unchanged. This does not prove effective isolation of provider metadata, real home directories, other processes, inherited descriptors, local sockets or network services. No persistent user was created in this task. See the owner evidence on [PR #26](https://github.com/im-tnyx/TK-Money/pull/26) and [Issue #7](https://github.com/im-tnyx/TK-Money/issues/7).
- Locked Metro 0.88.1 via @expo/metro 58.1.0 and jest-worker 29.7.0; there is also a distinct transitive Metro 0.87.1. Use the actual Expo CLI resolution, not an arbitrary top-level Metro version. Upstream Expo source at immutable `9ff828e207c199bdf93da51747591a7b6c9aee05` matches the locked CLI 58.1.23 version, not independently established npm artifact identity.
- [CLI options](https://github.com/expo/expo/blob/9ff828e207c199bdf93da51747591a7b6c9aee05/packages/%40expo/cli/src/start/resolveOptions.ts#L127-L144) reject combining offline and tunnel modes; [startup](https://github.com/expo/expo/blob/9ff828e207c199bdf93da51747591a7b6c9aee05/packages/%40expo/cli/src/start/server/BundlerDevServer.ts#L267-L330) couples the Metro dev server, authenticated tunnel and development session. [Manifest signing](https://github.com/expo/expo/blob/9ff828e207c199bdf93da51747591a7b6c9aee05/packages/%40expo/cli/src/start/server/middleware/ExpoGoManifestHandlerMiddleware.ts#L147-L205) signs manifest bytes and returns a certificate chain; [development signing state](https://github.com/expo/expo/blob/9ff828e207c199bdf93da51747591a7b6c9aee05/packages/%40expo/cli/src/utils/codesigning.ts#L183-L244) includes a cached private key. [Metro server](https://github.com/expo/expo/blob/9ff828e207c199bdf93da51747591a7b6c9aee05/packages/%40expo/cli/src/start/server/metro/MetroBundlerDevServer.ts) also has server-side module evaluation paths; mobile-only product scope does not by itself prove that these paths cannot be reached.
- Reject merely stripping environment variables, copying Expo session or cached signing keys to the restricted runtime, adding a user without enforcing permissions, or using a different HOME as a security boundary. Reject assuming a stock authenticated Expo CLI can serve as a credential-only proxy. No supported standalone authenticated tunnel/signing and external Metro execution interface has yet been verified; do not call private Expo APIs, implement an arbitrary signing oracle, disable manifest verification, or patch vendor code to claim a working boundary.

### Selected candidate and interfaces

A separate restricted Linux UID is the candidate isolation primitive on the existing dedicated Codespace, not a security clearance. Keep the current authenticated Expo session under its existing trusted owner. The trusted control side owns exact GitHub identity/selection, immutable source verification, public Git object import, generation and checkpoint state, credential-bearing operations and managed lifecycle. A proposed restricted runtime UID executes all PR-controlled build/transform work from a disposable source snapshot with trusted read-only toolchain, private scratch state, cleared environment, no supplementary privileged groups, no capabilities, no sudo, no inherited privileged descriptors and no-new-privileges. Trusted control state, credential locations, provider metadata and management interfaces must be inaccessible; if ordinary DAC cannot establish this, a separately validated supported confinement mechanism is required. Do not modify provider-managed permission/ownership blindly.

The only intended crossing is reviewed source snapshots and bounded, generation-bound build/preview protocol traffic. Treat runtime output as untrusted; validate identity, generation, path, size, request type and timeout; no arbitrary command execution, secret retrieval or arbitrary-data signing. Any eventual authenticated manifest endpoint must use trusted project identity/configuration, validated generation/asset URLs and supported Expo signing behavior. Retain exact served-source validation, refresh journal and failure recovery, single-generation locking and independent Stop/no-wake. Do not assume current same-UID PID validation or lock ownership will survive an identity split; those contracts need deliberate revision and regression coverage if a concrete design is approved.

P1-01 remains an independent prerequisite: inspect the actual SSH outer shell and login initialization chain privately, including transitive executable paths/owners and mutable inputs. Establish provider-issued identity/credential provenance using a supported trusted initialization route; fail closed if it cannot be established. Fixed stat flags, UID isolation, nonce or account login do not close this gate.

### Implementation slices and stop criteria

| Slice | Proposed deliverable | Gate |
| --- | --- | --- |
| F1 | Synthetic-only cross-UID boundary harness and protocol fixture; no real login, credential, signing key or production listener | Separate authorization for prototype and its exact files; verify denied reads/writes, process/IPC access and privilege escalation; no persistent user provisioning |
| F2 | Supported external Metro execution and Expo tunnel/manifest signing feasibility against exact locked versions | Prove the trusted process never evaluates PR-controlled modules; preserve iPhone/Android acceptance and stable tunnel/HMR without secret transfer |
| F3 | Reviewed trusted startup and runtime lifecycle design, production implementation and recovery/Stop regression tests | Owner explicitly approves the concrete identity/runtime scope after F1/F2; P1-01 provenance evidence required |
| F4 | Exact-head independent review, both genuine required App checks and scoped protected-workflow disposition | Separate merge authorization; P1-01 and P1-03 must not be declared resolved from synthetic tests |
| F5 | Authorized dedicated Codespace live activation, compatible refresh, tunnel retention, Stop/no wake, Ready OTA and Android/iPhone acceptance | Issue #7 remains open until actual applicable acceptance |

No production proof of F2 currently exists. If supported Expo execution separation is unavailable, stop and obtain the owner's architectural disposition: (a) retain full isolation as a requirement and keep Live blocked while a supported alternative is evaluated; or (b) explicitly limit Live to independently trusted immutable revisions, requiring approval/trust evidence for each newly selected head and recording the residual Expo same-UID risk. Option (b) changes the existing automatic refresh trust contract and is not full credential isolation; it is not authorized or selected here. Do not silently choose it. Existing Ready OTA behavior is unchanged; do not dispatch it.

Current recommended next implementation is F1 synthetic-only, in the existing PR #26 branch after its limited scope is approved, while F2 source/API feasibility is established. Production runtime files, Dev Container, dependencies, workflows, actual credentials/permissions, main, editing Codespace, Currency feature and shared task pointer remain read-only. No additional manual capability probes are needed at this design checkpoint. The actual private startup review and complete security boundary remain blockers. Native Daybreak hardening launcher is unavailable in this connector-only session; this is repository-source-based design, not a completed Daybreak scan or independent approval.

Evidence baseline `a334f580331959f0c2289e9edf25189d8277e2a1`: 764/764 tests/fixtures, Android/iOS export PASS, protected workflow integrity FAIL solely .github/workflows/expo-pr-preview.yml, previously recorded on PR and Issue. New documentation-only commit will need its own exact-head check evidence; no fresh success inferred. PR #22 observed HEAD `8379804d8942853275c4e9b4e26e1c9f2deafa6a` preserved. Keep canonical Issue #7 open/Blocked and direct Project synchronization PENDING_SYNC; no Project write. Local working tree and git diff --check unavailable.

## F1 synthetic restricted-runtime fixture (2026-12-06)

- Owner authorized the next F1 slice after the restricted-runtime design checkpoint. Continue on existing PR #26, `fix/codespaces-ssh-login-context`, verified base `478c1a33a8a904b7a59af66f03b41f694e7ce6a5`, trusted main `9a34d336fbf59c0288818b547cdae9ff22de3bc7`. Implementation owner remains the existing GitHub-connected session. Allowed writes for this slice: this brief and `tests/preview/runtime-isolation-fixture.test.mjs` only. No production code, workflow, package/lockfile, actual user/permission, login, credential, signing, provider configuration or editing Codespace modification. No new branch/PR, merge, dispatch or protected delivery exception.
- Add two portable fixture-only protocol tests and one actual cross-UID synthetic integration test. The latter is restricted to the existing disposable GitHub-hosted Linux validation job; never runs on local Codespaces, self-hosted runners or unsupported hosts. Existing workflow has read-only contents permission, no persisted checkout credentials or Expo/management secrets in the validation job. Fixed sudo-to-setpriv invocation drops to UID/GID 65534, clears groups, all capabilities and environment, sets no-new-privileges before executing a fixed isolated Python probe. No persistent user creation, privileged repository program, shell interpolation or credential transfer. Non-hosted runs skip the OS integration test explicitly; failure of the relevant hosted test is not skipped.
- Synthetic-only positive/negative controls: source readable but not writable; private file read/write denied; trusted state denied; live synthetic process environment/memory opens and signal-zero permission denied; private Unix socket denied with a trusted positive control; fixed public Unix socket accepts only canonical current-generation platform/asset requests and denies stale/unsafe requests; no capabilities, no groups, cleared environment, root UID change denied. All fixture paths and sentinel state are temporary, bounded, and cleaned up. No external network, actual signing, real credentials or production listener. A successful hosted test demonstrates the fixture boundary only, not the real Codespace startup/Expo boundary.
- Previous exact documentation HEAD `478c1a33a8a904b7a59af66f03b41f694e7ce6a5` verified [mobile](https://github.com/im-tnyx/TK-Money/actions/runs/47645507699) and [fixtures](https://github.com/im-tnyx/TK-Money/actions/runs/47645507636) PASS 764/764; Android/iOS export PASS. App attribution PASS 146069607405 and protected integrity FAIL 146069615825. Expected new hosted totals 58 theme + 190 preview + 501 attribution + 18 integrity = 767 tests; verify actual logs and zero skips/failures at exact published HEAD before claiming F1 completion. Local execution, local git diff --check and direct live Project read unavailable in this cloud-only session; Project sync PENDING_SYNC. Preserve PR #22 observed HEAD `4c3aad3313c58e8c56f5c6bcc9425714369577cf`, main and shared pointer.
- F1 does not close P1-01, P1-03 or P1-02. Actual provider metadata/SSH provenance, trusted filesystem ancestors, supported Expo tunnel and manifest/Metro split and production lifecycle remain unverified. Next F2 only after actual F1 CI evidence; no new credentials or production authorization inferred. Keep Issue #7 open/Blocked and PR #26 unmerged.

## Event-driven running-only refresh design (2026-12-06)

**Disposition: design approved for investigation only; automatic transport BLOCKED.** Owner identified Tio-Money as a working Live Preview reference and approved the next reference-based design on existing PR #26. Preserve the explicitly required manual activation, running-only refresh, no wake on push, Stop without SSH, existing Expo login, no extra periodic API requests and no new branch. This is a proposed architecture change, not authorization to change production workflow, identities, permissions or risk acceptance.

### Immutable reference and baseline evidence

- Tio-Money main `6e4f226117e08a72a2e3049ca622b49c0df6257f`: [secretless push signal](https://github.com/im-tnyx/Tio-Money/blob/6e4f226117e08a72a2e3049ca622b49c0df6257f/.github/workflows/tio-money-preview-push-signal.yml), [trusted worker](https://github.com/im-tnyx/Tio-Money/blob/6e4f226117e08a72a2e3049ca622b49c0df6257f/.github/workflows/tio-money-eas-pr-preview.yml), [eligibility](https://github.com/im-tnyx/Tio-Money/blob/6e4f226117e08a72a2e3049ca622b49c0df6257f/.github/scripts/authorize-codespaces-preview.mjs) and [starter](https://github.com/im-tnyx/Tio-Money/blob/6e4f226117e08a72a2e3049ca622b49c0df6257f/scripts/start-codespace-expo.mjs) were inspected read-only. The signal does not check out branch files. The trusted receiver verifies run origin, actor, PR identity, current immutable SHA and unique label. Unlike TK-Money, the Tio worker can explicitly start a stopped Codespace on an eligible push; its Metro environment is inherited and it does not establish a separate runtime UID. Do not transplant its wake behavior, label authorization, broader environment handling or weaker source policy. December 4 observed eligibility failures and December 3 successful but skipped Live jobs do not independently establish current device-level Live success. Owner reports the reference works.
- TK-Money baseline `ec43022d7661a465e3e54ec42efd9fad0cc40325`: F1 actual GitHub-hosted cross-UID synthetic fixture PASS, 767/767 combined tests, Android/iOS exports PASS, zero skipped/failed/cancelled test cases. [Mobile](https://github.com/im-tnyx/TK-Money/actions/runs/47646173089/job/146071516552), [fixtures](https://github.com/im-tnyx/TK-Money/actions/runs/47646173148/job/146071516075). Genuine App 5032971 attribution PASS 146071984205; integrity FAIL 146071989778 solely the protected preview workflow. See [F1/F2 evidence](https://github.com/im-tnyx/TK-Money/pull/26#issuecomment-7456980228). F2 supported authenticated Expo tunnel/manifest signing separation remains unverified. Keep these findings and prior source admission, boot/generation, checkpoint/recovery and sanitization evidence.
- GitHub CLI upstream immutable `a2e5290fb623f189fd78b631d755e295a454ee42`: [SSH entry](https://github.com/cli/cli/blob/a2e5290fb623f189fd78b631d755e295a454ee42/pkg/cmd/codespace/ssh.go#L195) calls GetCodespaceConnection; [connection readiness](https://github.com/cli/cli/blob/a2e5290fb623f189fd78b631d755e295a454ee42/internal/codespaces/codespaces.go#L58-L117) re-reads state and calls StartCodespace if Shutdown. [Official SSH options](https://cli.github.com/manual/gh_codespace_ssh) do not document a no-start option. This establishes a real auto-start path in the inspected upstream implementation, not the exact installed runner binary or an executed race test. A separate Available check is not atomic with connection; an intervening stop or idle shutdown can invalidate it. Ordinary gh codespace ssh/cp, including cleanup/retry, cannot be approved for automatic refresh merely because a preceding state check passed. Do not intentionally wake a real Codespace to demonstrate this.

### Selected candidate contract

1. **Event admission (proposed):** borrow only the secretless non-main push signal and trusted default-main event receiver. No checkout/execution of branch-controlled code, untrusted artifacts, cache or arbitrary payload in credential-bearing jobs. Verify repository/owner identity, exact signal workflow ID/path, completed successful first-attempt push run and authenticated owner actor/triggering actor against GitHub metadata. Require an unambiguous currently open owner-authored same-repository main-targeting PR, exact head/base/merge-base and immutable full-tree/changed-path checks from PR #27. Deny foreign, stale, rerun, missing/ambiguous, protected/config or incompatible changes before privileged transport. Signal is notification only; it cannot select a PR, authorize a new head as trusted code, arm a session, publish OTA or start a Codespace. Do not introduce the Tio label as an authorization substitute. No new periodic scan.
2. **Manual activation:** existing owner-only first-attempt Live dispatch from trusted main remains the sole activation and wake authority. Exact identity and source/tunnel verification remain mandatory. A future replacement for the detached observer must record the selected PR, boot/session identity, generation, source tuple, managed process identity and dependency fingerprint under the existing private lifecycle lock. No persistent GitHub metadata credential or 90-second polling worker is required in the intended event-driven end state; this does not remove provider-issued credentials from the host or protect Expo signing state by itself. Activation record trust is unproven while PR code shares its UID; retain this residual blocker, not an attestation.
3. **Refresh:** automatic receiver may reach a session only via a separately verified transport that cannot start/resume a stopped or stopping machine, including failures, retries and cleanup. If no such capability is proven, return a non-mutating blocked/skip outcome; do not invoke standard SSH/SCP, start API, browser reconnect, port-forward connection, fallback or external keepalive. No external broker, public port, new secret, webhook endpoint, resident authenticated listener or additional cloud state is approved here. A truly already-running outbound channel is an alternative only after supported transport, authentication, idle-cost and lifecycle review. Once admitted, revalidate the current PR tuple immediately before import; under local flock require exact active PR/generation/boot, clean detached source and managed PID/tunnel/dependency state. Never switch active PR automatically, reinstall dependencies or recover/restart an unhealthy Metro automatically. Journal before mutation, revalidate exact served source afterward; same-SHA healthy event no-op. A closed PR or revoked session must not refresh; no stale event can re-arm. Event delivery may be delayed, skipped or reordered; reconcile the latest exact head only under the approved generation and fail closed on uncertainty.
4. **Stop / race contract:** preserve Stop as provider-only shutdown with no SSH, and manual reactivation as sole re-arm. Automatic notification/eligibility jobs must not share a pending concurrency slot that can replace an owner's queued Stop/Live dispatch (GitHub concurrency is not FIFO). Keep manual controls separate from automatic notification concurrency; local flock serializes admitted mutations. Shutdown terminates active runtime; no auto path may reconnect/wake after Shutdown, revive old generations after boot, or claim success for an interrupted import. Revalidate after transport and under lock, preserve pre-mutation journal and exact-new-boot recovery; a status check/concurrency group alone does not prove no wake. Acceptance covers auto-stop, idle timeout, Stop racing every transport/cleanup step, out-of-order pushes, close/reopen, manual switch and new boot, including absence of remote connection and start requests when stopped.

### Delivery gates and scope

| Slice | Proposed outcome | Gate |
| --- | --- | --- |
| E1 | Source-only signal/eligibility and lifecycle contract fixtures with fake APIs, no deployed receiver | Owner approval of exact test scope; prove stale/foreign/ambiguous events and inactive generations do not authorize side effects |
| E2 | Supported no-wake transport feasibility, including stop race and cleanup | BLOCKED until documented/pinned implementation evidence proves non-waking behavior; no speculative privileged workflow or live experiment |
| E3 | Replace local metadata polling with approved event transport and trusted session state | Separate implementation authorization, actual startup provenance and runtime credential/trust disposition required; preserve exact-source and recovery contracts |
| E4 | Fresh independent review, genuine required App checks, owner merge authorization and separately authorized live acceptance | Existing P1-01/P1-02/P1-03 gates remain open |

**Practical fallback for owner decision:** If no supported no-wake transport is available without adding infrastructure/credentials, prioritize a manual-only Live and explicit manual Refresh path, with no background metadata polling or automatic connection. That would change the requested automatic-refresh behavior and requires explicit owner approval; it does not itself resolve P1-01 or Expo same-UID credential isolation. Another alternative is retaining full isolation as the requirement and keeping automatic Live blocked while supported designs are investigated. Do not silently weaken the trust contract, enable automatic wake, move actual Expo credentials, or represent F1 as production security approval. Ready/Draft OTA paths are separate and unchanged.

Current authorized write: this existing task brief only. Tio-Money, production code/workflows, main, Currency PR #22 (observed `be17e5c9a9225d700d670b1454a62f15eef04047`), shared current pointer, existing account and Codespace configuration unchanged. No branch/user/token/secret/Environment creation, production dispatch, merge, protection exception or direct Project write. Issue #7 remains open/Blocked; Project direct sync PENDING_SYNC. Local working-tree/diff --check and actual installed CLI/provider runtime verification unavailable in this connector session. Native Daybreak hardening workflow unavailable; source-based design, not a completed scan. A new documentation-only revision needs its own exact-head CI. No fresh CI success inferred.

## E1 event-driven contract fixture (2026-12-06)

- Owner authorized next E1 following the design checkpoint. Existing PR #26, branch `fix/codespaces-ssh-login-context`, base `0d94824734cc015c8f31120f0cc8ec3dcb3cae0d`, trusted main `9a34d336fbf59c0288818b547cdae9ff22de3bc7`. Scoped writes: this brief and `tests/preview/event-driven-refresh-fixture.test.mjs` only. Same implementation owner; no runtime/workflow, dependency, provider configuration, user, token, secret, real service connection, dispatch, merge or protection changes.
- Ten test cases exercise a fixture-only event/refresh reference contract: authenticated immutable signal evidence, invalid/stale/foreign/rerun/ambiguous candidates, existing immutable PR and nested source policy, no transport when capability is unverified, stopped/unhealthy/wrong session denial, hypothetical same-generation compatible refresh, duplicate/no-op and existing journal, simulated Available-to-Shutdown race, Stop at each modeled phase, manual generation/new-boot replacement and late PR movement/verification failure. The actual existing manual-only dispatcher is also directly tested to deny a synthetic automatic event before API access. All event/run identifiers, pagination adapter, activation/transport state and lifecycle effects are fictional fixtures; no deployed signal or receiver. Source records feed the actual existing selectOwnerPreview and requireSourceDiff functions, not a claim of verified Git objects. The fake atomic no-wake offer and stop interleavings are required contract examples, not proof that a real GitHub Codespaces transport provides those semantics. No new automatic refresh is enabled. Do not mistake a passing model for provider race coverage or production security acceptance.
- Previous exact HEAD `0d94824734cc015c8f31120f0cc8ec3dcb3cae0d` actual [mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/47647519044/job/146075758285) and [fixture CI](https://github.com/im-tnyx/TK-Money/actions/runs/47647519027/job/146075758106) logs PASS 767/767, including real F1 hosted cross-UID case, Android/iOS exports, no skips/failures/cancellations. Genuine App 5032971 attribution PASS 146076030930, protected integrity FAIL 146076038564 solely .github/workflows/expo-pr-preview.yml. Expected new hosted total 58 theme + 200 preview + 501 attribution + 18 integrity = 777; verify actual exact-head CI and ten E1 results before declaring E1 executable acceptance. Local execution and git diff --check unavailable in GitHub-only session; trailing whitespace and changed paths checked remotely.
- E2 remains BLOCKED until supported non-waking transport evidence exists (including all stop/retry/cleanup races). No ordinary SSH/CP-based automatic receiver, external broker, provider-managed state mutation, background polling change or alternative trust policy authorized. F2/P1-01/P1-03 and P1-02 remain unresolved. If E2 cannot be established, obtain owner's explicit fallback decision instead of adding more hypothetical fixtures. Issue #7 open/Blocked; direct Project PENDING_SYNC. Preserve main, PR #22 observed `6df1ba48f5848e2b1ac21d5a7c6ab627a6709fd2`, shared current pointer, Tio-Money and existing Expo login.

## Owner decision: retain existing automatic refresh (2026-12-06)

Owner explicitly rejected the manual-refresh fallback ("refresh to auto hi hoga ye pahle banaya tha") and then authorized continuation of the narrowed SSH startup/credential-security scope. The existing manually activated, running-only local observer is the retained design. Preserve 90-second polling interval and bounded backoff, only the active owner PR, immutable source and managed Metro checks, compatible tunnel reuse, manual Stop/no SSH/no wake, generation/boot and interrupted-refresh recovery. No manual refresh replacement, automatic wake, new signal workflow, external relay, extra periodic API request, token or Codespace. This is not acceptance of unresolved same-UID credential risk.

E1/E2 are historical feasibility work, not the delivery path. [E1/E2 evidence](https://github.com/im-tnyx/TK-Money/pull/26#issuecomment-7457229822) records 777/777 at exact `0193c6ec1d02850685024cbb0526e5669665dda7` and why normal CLI transport cannot guarantee No Wake. Remove only the agent-authored, now out-of-scope E1 reference-model test `tests/preview/event-driven-refresh-fixture.test.mjs` from the candidate in a normal forward commit, retaining its original immutable [source and history](https://github.com/im-tnyx/TK-Money/blob/0193c6ec1d02850685024cbb0526e5669665dda7/tests/preview/event-driven-refresh-fixture.test.mjs). F1 real hosted Linux synthetic isolation tests remain relevant and are retained. No existing production behavior or existing baseline test is removed. Expected new validation total is 767 (58 theme + 190 preview + 501 attribution + 18 integrity); require actual new-head CI, not an inferred pass. Protected-workflow integrity remains a separate owner review/authorization gate.

### Next actionable security prerequisite

P1-01 is blocked on actual private startup provenance, not more generic tool availability or token-presence probes. The current candidate login command clears BASH_ENV/ENV before the inner Bash and named credentials/Node/loader variables after login; login profiles and the outer SSH shell can execute before those controls, and the Node executable is selected through PATH. The owner has already demonstrated viable login context, not trustworthy initialization. In particular the earlier provider metadata observation was non-root-owned and writable by others. Do not assume a root-owned profile makes its transitive inputs trustworthy; do not source provider JSON as shell, inject expected name, export/copy a real token, blindly chmod/chown provider metadata, pin a guessed Node path or add unsupported hooks.

Required owner-side or separately available trusted remote environment review, privately on the already-running dedicated preview Codespace only: establish actual outer SSH shell/startup mode; inspect the actual system and user login files and all transitively sourced executable/configuration inputs, executable resolution and mutable path ancestors; establish which supported provider initialization route supplies the name and session credential and whether PR-controlled code can alter the chain. Review sensitive contents only inside the owner's private environment, never return them in chat, CI or public repository. Return only redacted dispositions for startup chain completeness, whether workspace/user-writable code or inputs can execute before the controller, provider identity/credential provenance, trusted executable/ancestor resolution and any unresolved side effects. A metadata-only check or token-format result cannot substitute for this review. If no supported trusted initialization route is established, retain P1-01 and stop rather than add speculative profile workarounds. The current connector cannot execute remote commands or verify that private chain; no further capability probes are requested in this checkpoint.

P1-03 remains partial: merged nested tooling-name hardening and F1 synthetic UID tests are not an authenticated Expo/Metro security boundary. F2 failed to establish a supported complete split while retaining existing login/tunnel. Do not silently weaken isolation requirements or infer owner risk acceptance from the refresh behavior decision. P1-02 protected workflow integrity remains open. Actual Live, automatic refresh, physical Android/iPhone and Stop/no-wake acceptance pending separate review and authorization.

Scoped writes in this checkpoint: this task brief and removal of the unchanged E1-only fixture. No production files, main, Tio-Money, PR #22 (observed `6df1ba48f5848e2b1ac21d5a7c6ab627a6709fd2`), shared pointer, user/credential/configuration changes, actual remote command, dispatch, merge or protection exception. Keep Issue #7 open/Blocked, direct Project PENDING_SYNC. Local working tree and git diff --check unavailable; no independent review claimed.

## Owner scope change: commit-triggered Live refresh, zero polling (2026-12-06)

Owner explicitly supersedes the earlier decision to retain 90-second polling. Continue on existing PR #26, branch `fix/codespaces-ssh-login-context`, starting at `fb3185090c71e10aa44b46b9925cf5782c01f767`, trusted main `9a34d336fbf59c0288818b547cdae9ff22de3bc7`. The connected implementation account is im-tnyx; this is not independent review. Canonical [Issue #7](https://github.com/im-tnyx/TK-Money/issues/7) remains open/Blocked.

### Authorized scope and acceptance contract

- Fix only Codespaces Live. Manual owner-authorized Live is the sole wake/activation authority. Select one eligible PR and platform, serve its immutable revision through existing Expo Go tunnel, and record a single active generation.
- After an active PR receives a new eligible commit, a trusted GitHub event must initiate one logical automatic refresh per new SHA (deduplicate deliveries and coalesce superseded heads). No 90-second polling, scheduled metadata scans, unnecessary rebuilds or refresh on unchanged SHA. Event-time metadata validation is permitted. Other PR pushes, inactive sessions and duplicate/stale events must not mutate the preview. Selected PR merge/close is a terminal notification, not a refresh: revoke the active generation and invalidate queued work; reopening requires another manual activation. Main publishing remains independent. Do not restart a compatible Metro/tunnel unnecessarily.
- Stop remains manual, provider-only and independent of refresh. A stopped/stopping Codespace must never be started by refresh transport, retries, probes or cleanup, including a Stop/idle-shutdown race. A push cannot arm a new session. A separate owner manual start is required after shutdown or generation revocation.
- Preserve existing Merge, Draft Preview, EAS Update/OTA, main Expo Go Projects-card publication, mobile/fixture CI, product/finance code, Expo login and Stop implementation. No new branch, PR, Codespace, external broker, token, secret, public endpoint, permission expansion, protection bypass, merge or production dispatch is authorized. A dedicated trusted refresh notification/receiver is in scope only if transport and credential boundaries are established first; never execute PR-controlled code in a credential-bearing event job.
- Existing E1/E2 evidence is reusable; do not re-add the fictional no-wake transport fixture merely to increase test count. Existing polling remains an unaccepted transitional implementation until a secure event-driven replacement is proven. Do not remove it prematurely or claim the new architecture is delivered. If transport cannot meet the contract with existing capabilities, record the blocker and seek explicit authorization for a concrete alternative before changing infrastructure.

### Verified baseline and sequencing

- New production Live [run 47662444809](https://github.com/im-tnyx/TK-Money/actions/runs/47662444809/job/146122852966) failed at trusted disarm with ACTIVE_CODESPACE_NAME_MISSING on main `9a34d336fbf59c0288818b547cdae9ff22de3bc7`, targeting PR #22. The candidate login runner is not merged and was not executed. Do not repeat production dispatch until approved correction and merge.
- Baseline PR HEAD `fb3185090c71e10aa44b46b9925cf5782c01f767`: [mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/47648620675) 58 theme + 190 preview tests, Android/iOS export; [fixtures](https://github.com/im-tnyx/TK-Money/actions/runs/47648620630) 501 attribution + 18 integrity tests, 767/767 total. Genuine App 5032971 [guard](https://github.com/im-tnyx/TK-Money/actions/runs/47648619220) attribution PASS, integrity FAIL solely protected .github/workflows/expo-pr-preview.yml. New documentation HEAD requires fresh CI.
- Next: (1) confirm actual private SSH startup provenance and credential boundary (P1-01/P1-03); (2) establish supported non-waking event delivery against exact provider/CLI behavior, including Stop races; (3) only then implement scoped trusted notification/receiver and remove periodic observer, with real admission, deduplication, lifecycle and failure tests; (4) exact-head security review and protected-workflow disposition (P1-02); (5) separate owner merge authorization, then actual Android/iPhone Live, new-commit update, unchanged/foreign/duplicate events, tunnel reuse, Stop and no-wake validation. Preserve existing working flows.
- Current write: this task brief only. Production implementation is conditional on prerequisite evidence. Local working-tree, actual private Codespace startup/transport inspection and git diff --check unavailable through GitHub connector. Project #3 direct read/write unavailable; PENDING_SYNC, intended status Blocked; no duplicate card or board mutation. Preserve shared task pointer and PR #22.

## No-wake transport security feasibility checkpoint (2026-12-06)

Owner authorized continuation with security. Exact source baseline `be49aac8b111355f60dc4b96683538906ed368c1`, main `9a34d336fbf59c0288818b547cdae9ff22de3bc7`; PR #26 open, existing branch only. The task's zero-polling requirement remains binding. No production transport or startup change is made at this checkpoint.

- Verified exact-head [mobile logs](https://github.com/im-tnyx/TK-Money/actions/runs/47663889412/job/146127387777): 58 theme + 190 preview passed, zero failures/skips/cancellations, both platform exports. [Fixture logs](https://github.com/im-tnyx/TK-Money/actions/runs/47663889520/job/146127388123): 501 + 18 passed. Total 767/767; genuine App 5032971 [guard](https://github.com/im-tnyx/TK-Money/actions/runs/47663885276) attribution PASS 146127682790 and integrity FAIL 146127690530 solely protected .github/workflows/expo-pr-preview.yml. This does not establish runtime acceptance.
- Reverified immutable upstream GitHub CLI `a2e5290fb623f189fd78b631d755e295a454ee42`: [connection readiness](https://github.com/cli/cli/blob/a2e5290fb623f189fd78b631d755e295a454ee42/internal/codespaces/codespaces.go#L58-L117) calls StartCodespace on Shutdown after a state refresh. [SSH](https://github.com/cli/cli/blob/a2e5290fb623f189fd78b631d755e295a454ee42/pkg/cmd/codespace/ssh.go#L195) and [port commands](https://github.com/cli/cli/blob/a2e5290fb623f189fd78b631d755e295a454ee42/pkg/cmd/codespace/ports.go#L62) reuse that connection helper. Generated SSH config also proxies through gh SSH; documented [SSH options](https://cli.github.com/manual/gh_codespace_ssh) expose no no-start flag. The inspected upstream revision is not an attestation of the installed runner binary. A separate Available check cannot prove no wake in a Stop race. Do not use automatic SSH, SCP, port-forward CLI, generated SSH config, or undocumented provider connection endpoints.
- [GitHub private port guidance](https://docs.github.com/en/codespaces/developing-in-a-codespace/forwarding-ports-in-your-codespace?tool=cli) documents authentication using a Codespace session GITHUB_TOKEN that changes on restart. This does not prove an independently authenticated, non-waking commit-event delivery path. Do not transfer the provider-local token to Actions/webhooks, expose a public refresh listener, reuse the Expo tunnel for management commands, or add an unverified port fallback.
- Live repository metadata confirms TK-Money is public and personally owned. Do not register a general-purpose self-hosted Actions runner inside the credential-bearing Codespace: [GitHub secure use](https://docs.github.com/en/actions/reference/security/secure-use#hardening-for-self-hosted-runners) warns against public-repository self-hosted runners. Labels, branch checks, or a workflow condition are not a runner isolation boundary. No runner enrollment or configuration change.
- The documented [Codespaces REST API](https://docs.github.com/en/rest/codespaces/codespaces) separates lifecycle operations but no supported atomic no-wake remote execution operation has been established. Existing owner-authorized GitHub event admission can select a candidate, not deliver an event to a sleeping or active Codespace by itself. No production event receiver/polling removal until a supported delivery mechanism and actual credential boundary are established. No fake test model will close this gate.

### Concrete next design decision

The viable candidate to investigate if the owner explicitly expands infrastructure scope is a minimal authenticated event relay with an **outbound-only, generation-bound channel** opened by the already-running manually activated preview session. GitHub authenticates push notifications (verify webhook HMAC and immutable repository/PR/head metadata); the relay can notify only an active connected generation and has no Codespaces lifecycle credential, start API, arbitrary remote command or source authority. On disconnect/Stop, drop undeliverable events and never reconnect to a stopped host or queue activation. Revalidate exact source and current generation locally, serialize under the existing lifecycle lock and deduplicate head SHA. No periodic PR metadata polling; any transport liveness traffic must not trigger refresh or keep a stopped host alive. This is a proposal, not a selected service, authorization to create secrets/infrastructure, or proof of production isolation. Require a separate reviewed design for authentication, replay, generation expiry, least-privilege token handling, same-UID separation, shutdown and cost. If the owner does not authorize a supported transport expansion, keep event-driven delivery blocked rather than silently falling back to polling or auto-wake.

### Private runtime review remains the next executable prerequisite

Perform on the existing independently identified dedicated preview Codespace in an already-open trusted owner session, without starting a stopped service or executing unreviewed login profiles. Privately inspect the actual SSH account shell and startup mode, /etc/profile and its actual transitive includes, the first applicable user login profile and any sourced shell files, provider initialization and metadata readers, Node resolution and all relevant path ancestors/writable inputs. Compare against supported provider initialization; account for dynamically sourced files and commands, and record unresolved inputs as UNKNOWN. Inspect credential-bearing material privately; never print file contents, token values, environment dumps or shell traces to chat/CI/GitHub. Return only redacted PASS/FAIL/UNKNOWN dispositions and non-sensitive remediation categories. Do not chmod/chown provider state, execute untrusted code, change login, or claim a metadata-only survey proves provenance. P1-01 and P1-03 remain open; a secure delivery channel alone does not isolate Expo credentials. P1-02 integrity remains open separately.

Only this task brief is changed. No source implementation, dispatch, merge, credential/permission/protection change, production listener or new infrastructure. Preserve main, existing CI, Merge, Draft, EAS Update/OTA and Stop, PR #22 observed `4bd51719e2379d7782a15f47f932ebbcd9f33b20`, existing login and shared pointer. Local working tree, private Codespace terminal, direct Project #3 read/write and local diff --check unavailable through the current connector. Canonical Issue #7 remains open/Blocked; Project intended Blocked, PENDING_SYNC. New documentation HEAD needs fresh CI.

## Two-boundary SSH login environment hardening (2026-12-06)

Owner requested continuation of the Live correction with security on existing PR #26. Exact parent `f0dcb93ef55066be6430cee3d4b1abb9be0f6a37`, main `9a34d336fbf59c0288818b547cdae9ff22de3bc7`. Reviewed the subsequent existing Live SSH steps; their preflight/check/sync scripts do not explicitly require CODESPACE_NAME. Do not infer production success before a real run. Candidate login runner previously cleared Node/loader variables only inside the nested Bash after login, allowing inherited LD_PRELOAD/LD_LIBRARY_PATH to reach env/Bash and leaving LD_AUDIT and profile-reintroduced BASH_ENV/ENV outside its scrub. Fix narrowly: constant outer shell `command unset ... || exit 1` before launching env/Bash, same fixed inner `builtin unset ... || exit 1` before Node, retain provider-local GITHUB_TOKEN, exact stdin/arguments/ack and identity gates. Clear LD_AUDIT and BASH_ENV/ENV at both boundaries. No identity override, login/profile edit, permission or new credential. The outer SSH shell already executes before this scrub; profile execution and provider provenance remain unverified. This is defense in depth, not P1-01/P1-03 closure.

Targeted synthetic shell smoke test in agent container (Linux Bash, Node v22.16.0): actual proposed command delivered Node stdin/args and retained synthetic provider token, removed inherited loader/hooks, emitted no missing-library warning; five outer readonly cases aborted before Node. Not a production Codespace, full repo checkout or exact project Node 24 CI. Added two real Bash regression tests and expanded existing inner readonly cases; subsequent exact-head Actions logs for `abe220add340b3a10b7640523fdd56fc3e4b4618` verified both new tests and 769/769 overall. See the current delivery roadmap for run links and remaining gates. Previous `f0dcb93ef55066be6430cee3d4b1abb9be0f6a37` 767/767 [mobile](https://github.com/im-tnyx/TK-Money/actions/runs/47664301850), [fixtures](https://github.com/im-tnyx/TK-Money/actions/runs/47664302108); genuine [App guard](https://github.com/im-tnyx/TK-Money/actions/runs/47664335636) attribution PASS, integrity FAIL solely protected workflow. No workflow delta in this slice. Scoped writes: login runner, SSH login test and this evidence. Keep P1-01, P1-03, P1-02 and no-wake transport open. GitHub [fine-grained permissions](https://docs.github.com/en/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens#repository-permissions-for-codespaces-lifecycle-admin) distinguish lifecycle start write from read, but SSH transport support is not established; no new token or automatic SSH. Current connector denies private Codespaces API routes and cannot execute owner terminal. Preserve CI/Merge/Draft/OTA/Stop, Expo login, existing polling transitional behavior, main, shared pointer and other PRs. Issue #7 canonical Open/Blocked, Project PENDING_SYNC; no dispatch/merge/protection changes, local worktree unavailable.

## 2026-12-06 — Reconcile PR #26 after Currency Settings delivery

- Owner explicitly requested that PR #26 be reconciled with main. Integration only, not Live remediation, protected delivery, merge authorization or production dispatch. Before integration: existing branch `fix/codespaces-ssh-login-context` at `4162f99f38e11d758c08d5543b49e7d3e65062b0`, common ancestor `9a34d336fbf59c0288818b547cdae9ff22de3bc7`, current main `f2c4247441f05cd25581ffbcb60a9053c6930391` (verified normal squash merge of PR #22). PR #26 is open and Ready for review, 14 ahead/1 behind. Canonical Issue #7 remains open and Blocked by its recorded runtime/security prerequisites. The rolling Issue #7 handoff is the current authority for those prerequisites, not historical sections of the PR or this brief.
- Complete recursive Git tree comparison: 53 incoming main paths, seven PR-specific paths, zero path overlap. Preserve all main file entries (including the entire delivered Currency Settings source, its tests, finance rules and shared current-task pointer) exactly; overlay only the seven existing PR #26 paths, with this task checkpoint updated. All six other PR-specific source/workflow/test/runbook files retain their previous blob IDs and modes. The integration has two parents in order: previous PR #26 HEAD, current main. Publish non-force using expected previous HEAD after exact tree and scope verification. No new protected path change; existing .github/workflows/expo-pr-preview.yml delta is preserved, not approved or bypassed. No change to any Currency file, existing shared pointer, runtime implementation, login credentials, transport or production configuration.
- Previous exact-head PR #26 [mobile](https://github.com/im-tnyx/TK-Money/actions/runs/47666683267/job/146136142826) and [fixtures](https://github.com/im-tnyx/TK-Money/actions/runs/47666683286/job/146136142512) logs: 58 theme + 192 preview + 501 attribution + 18 integrity = 769/769, both platform exports, zero failed/skipped/cancelled tests. [Guard log](https://github.com/im-tnyx/TK-Money/actions/runs/47666678671/job/146136128826) published genuine App 5032971 attribution PASS 146136408860 and required integrity FAIL 146136419584 solely for the protected preview workflow. Main at `f2c4247441f05cd25581ffbcb60a9053c6930391`: [mobile](https://github.com/im-tnyx/TK-Money/actions/runs/47675025158/job/146162709562) 90 theme + 201 preview, Android/iOS exports; [fixtures](https://github.com/im-tnyx/TK-Money/actions/runs/47675025115/job/146162709507) 501 + 18, 810/810 total, [main audit](https://github.com/im-tnyx/TK-Money/actions/runs/47675025243/job/146162709788) and [main Projects-card publication](https://github.com/im-tnyx/TK-Money/actions/runs/47675025158/job/146163115249) successful on that merge SHA. These are prior revision-specific results; fresh combined CI and genuine required guard results must be checked on the integrated HEAD. Do not interpret an expected protected-path denial as a successful merge gate.
- Latest owner-provided private audit disposition from Issue #7 remains FAIL/UNKNOWN: P1-01 actual startup provenance and executable selection, P1-03 credential isolation, P1-02 independent security review/protected-workflow disposition and supported authenticated no-wake event transport remain blocking. Preserve the approved zero-periodic-polling, generation-bound refresh and selected-PR merge/close revocation contract; existing polling is transitional, not accepted delivery. Next technical prerequisite is the exact non-secret canonical Node path/version and reviewed startup/identity design, followed by separately approved restricted-runtime boundary and supported event transport. Do not repeat the failed production Live run, assume an absolute path alone proves provenance, weaken checks, expose credentials or infer acceptance from synthetic tests. PR #22 delivery and successful main publishing do not establish Live recovery or selected-PR terminal-event acceptance.
- Active rulesets 28285552 and 28328823 retained. No merge, bypass, branch deletion, new PR/issue, main mutation, production dispatch, permission or credential change. Issue #7 last verified owner-side Blocked, current board read unavailable; intended unchanged Blocked, PENDING_SYNC, no Project mutation. Preserve all other metadata. GitHub-only session: local working tree, literal git diff --check and private runtime unavailable. Current main's Currency closure pointer is inherited without alteration; separate Currency closure remains outside this scope. Replace the rolling Issue #7 and PR #26 handoff blocks with the new exact HEAD and current validation status after successful publication; preserve historical evidence.

## Main reconciliation after PR #29 (2026-12-07 IST)

Owner explicitly requested reconciliation of PR #26 with current main only. Prior PR head `c1eb9a4b10119e24334d92bf7e7527b29c2d3472`, common base `f2c4247441f05cd25581ffbcb60a9053c6930391`, new main `02557f7405c7634c2f8c5c3b72a9f4479374ca89` (owner-authorized squash merge of PR #29). PR metadata initially retained the old base SHA; actual main and feature branch refs and complete trees were independently verified. Complete non-truncated recursive trees establish 166 incoming changed paths, seven existing PR-specific paths, no overlap. Construct from exact main tree, overlay only the seven PR-specific paths; keep the six source/workflow/test/runbook entries byte-identical to prior PR HEAD and update only this task brief for the checkpoint. Two-parent commit ordered prior PR HEAD then current main; non-force ref update with expected old head. Preserve all incoming main file entries, including Account UI/Calendar/navigation fixes, tests and shared current-task pointer. Current main pointer is inherited, not independently reconciled for PR #29 closure. No production implementation or protected-path delta introduced by reconciliation. Existing protected workflow difference remains, not authorized for bypass or merge into main.

Exact-main [mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/47837086802/job/146690739176): 202 theme + 285 preview, both platform bundles passed; [fixtures](https://github.com/im-tnyx/TK-Money/actions/runs/47837086832) 501 attribution + 18 integrity passed (1006/1006 across suites); [post-merge attribution audit](https://github.com/im-tnyx/TK-Money/actions/runs/47837086808) and [main Expo Go Projects card](https://github.com/im-tnyx/TK-Money/actions/runs/47837086802/job/146691744382) passed. Main publication is not proof of PR #26 production Live. Parent PR #26 mobile and fixture CI passed; genuine App 5032971 attribution success 146165376585 and integrity failure 146165383270 apply to the prior head only. Fresh exact-integrated-head CI/guard evidence required.

Existing owner-supplied private audit remains FAIL/UNKNOWN and all P1-01 startup provenance/Node path, P1-03 credential separation, supported authenticated no-wake transport, P1-02 independent security/protected-delivery gate and production/device acceptance remain unresolved. Preserve manual Live start, active-PR-only SHA refresh, zero periodic polling target (existing transitional polling not accepted), compatible tunnel reuse, selected-PR merge/close revocation, manual Stop and strict no-auto-wake. No new production dispatch, login/credential change, provider mutation, permissions, workflow edit, main mutation, force/rewrite, merge of PR #26 to main, bypass, issue closure or branch deletion authorized. GitHub-only operation; no local checkout, literal git diff --check or private terminal. Issue #7 canonical status remains intended Blocked; last owner-side verified Blocked; Project #3 actual item unavailable, PENDING_SYNC, no mutation or duplicate. Retain current main pointer and other tasks unchanged. Update rolling Issue/PR handoffs after verifying published HEAD and current checks.

## Main reconciliation after PR #30 foundation archive (2026-12-07 IST)

Owner explicitly requested PR #26 reconciliation with latest main `0d8052f5e7d133af1ffa0c32f56a2cefd9e9d7ab` only. Prior PR HEAD `32783f0c41b1bdcf96b4829b874d7c5522158bd5`, common base `02557f7405c7634c2f8c5c3b72a9f4479374ca89`. GitHub confirms PR #30 owner-authorized squash merge. Complete recursive trees: six incoming Markdown paths, seven PR-specific paths, zero overlap. Build from exact main tree and overlay the seven existing PR paths, updating only this brief. Preserve the other six PR-specific source/workflow/test/runbook blobs and modes exactly; preserve all six incoming main documents, including both archives, original open acceptance follow-ups, archive index and corrected current-task pointer. Two-parent merge ordered prior PR HEAD then current main; publish non-force against expected prior HEAD. Existing protected workflow difference retained without any new workflow or implementation change.

Exact merged main [mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/47844824574/job/146717708201) passed 202/202 theme + 285/285 preview, TypeScript and both platform bundles; [fixtures](https://github.com/im-tnyx/TK-Money/actions/runs/47844824536/job/146717708623) passed 501 attribution + 18 integrity (1006/1006 combined); [post-merge audit](https://github.com/im-tnyx/TK-Money/actions/runs/47844824598) and [Expo Go Projects-card publication](https://github.com/im-tnyx/TK-Money/actions/runs/47844824574/job/146718847702) passed. PR #26 prior exact-head mobile and fixtures passed; App 5032971 attribution success 146695738162 and integrity failure 146695756830 remain prior-revision evidence. Fresh combined-head CI and required App results must be verified; expected existing protected workflow denial is not merge approval.

Owner-supplied runtime audit remains FAIL/UNKNOWN; P1-01 startup provenance and canonical Node path/version, P1-03 credential separation, supported authenticated no-wake event transport, P1-02 independent security/protected delivery and production/device acceptance remain unresolved. Preserve approved manual Live start, new eligible active-PR SHA refresh with zero periodic polling target, compatible tunnel reuse, selected-PR close/merge revocation, manual Stop and strict no-auto-wake. Existing transitional polling is not accepted production delivery. No PR #26 merge to main, bypass, production dispatch, credentials/permissions/configuration, force/rewrite, issue closure or branch deletion authorized. Issue #7 stays open/Blocked; actual Project #3 item unavailable, PENDING_SYNC, intended unchanged Blocked. Local checkout, literal git diff --check and private terminal unavailable (connector-only). PR #30 archive delivery and other task follow-ups are not changed or closed. Update rolling PR handoff and current Issue #7 comment with exact published head and checks; preserve the over-limit Issue description history.

## Main reconciliation after PR #32 (2026-12-07 IST)

Owner explicitly requests reconciliation of PR #26 with latest main only. Previous head `96b0c70ba19606b860fb6c61c09563ab11ef367b`, common base `0d8052f5e7d133af1ffa0c32f56a2cefd9e9d7ab`, latest main `b9a1f93084ae2d4ccf72f4b10e6c78650a2e35a3` (PR #32 squash merge). Complete recursive trees establish 25 incoming paths and seven existing PR-specific paths, zero overlap. Preserve every incoming main entry and all six non-brief PR-specific source/workflow/test/runbook blobs and modes byte-for-byte. Only this existing task brief is updated for handoff. Two-parent merge with prior PR HEAD first and latest main second; non-force ref update with expected old HEAD. No new functional, protected workflow, credential, permission, production or infrastructure change. Preserve shared current-task pointer as inherited from main. Do not integrate separate PR #31; it remains Draft, separately reconciled at `30c24e9c94f9840078fd8d27818d735386470f33`.

Exact main [mobile and Expo Go Projects-card publication](https://github.com/im-tnyx/TK-Money/actions/runs/47880235592) PASS (211 theme + 292 preview, TypeScript, Android/iOS bundles), [fixture CI](https://github.com/im-tnyx/TK-Money/actions/runs/47880235675) PASS and [main attribution audit](https://github.com/im-tnyx/TK-Money/actions/runs/47880235613) PASS. Prior exact PR head `96b0c70ba19606b860fb6c61c09563ab11ef367b`: [mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/47845436521/job/146719866162) PASS (202 theme + 300 preview; both exports), [fixture CI](https://github.com/im-tnyx/TK-Money/actions/runs/47845436734/job/146719867279) PASS (519 fixtures; 1021 total), [required App attribution PASS and integrity FAIL](https://github.com/im-tnyx/TK-Money/actions/runs/47845488993); actual guard log reports protected `.github/workflows/expo-pr-preview.yml`. Existing denial remains unresolved. Re-run exact integrated head checks; previous checks do not establish current-head or production success.

P1-01 actual private startup/executable provenance, P1-03 credential separation, P1-02 independent security review/protected-workflow gate and supported authenticated no-wake event transport remain open. Keep manual Live start, active-PR-only new SHA refresh, zero periodic polling target, compatible tunnel reuse, selected PR merge/close terminal revocation, manual Stop and strict no-auto-wake. Existing transitional polling is not accepted production delivery. No risk disposition, merge to main, protected-path bypass, production dispatch, login/credential change, provider mutation or issue closure authorized. Issue #7 remains open/Blocked; latest recorded Project observation in Issue #9 after PR #32 merge confirms #7 Blocked; direct Project read/write unavailable, PENDING_SYNC for fresh observation. No duplicate or field change. GitHub-only: local worktree, literal git diff --check and private terminal unavailable. Preserve historical evidence; update rolling PR checkpoint and append current Issue #7 handoff comment if description is over limit.

## Main reconciliation after PR #33 (2026-12-10 IST)

Owner requested aligning existing PR #26 with latest main only. Prior PR HEAD `a4cfaf5ceb782b18dc239d224c743f1623f9bfdc`, common base `b9a1f93084ae2d4ccf72f4b10e6c78650a2e35a3`, latest main `fed01409ee2a96b59f3f10d2007944c538cb5af5` ([PR #33](https://github.com/im-tnyx/TK-Money/pull/33) squash merge). Complete recursive trees: 345 prior-head, 373 main and 341 common-base non-tree entries; 37 incoming paths, seven existing PR-specific paths, one overlap `docs/EXPO-PREVIEW.md`. Apply the single main identity documentation replacement (`com.tanik` supersedes `com.tanik.tio`) to the existing PR runbook; preserve every other PR runbook line. Preserve all other 36 incoming main entries and five non-documentation PR-specific blobs/modes exactly; only this existing task brief receives a new handoff entry. Integrate via ordinary two-parent merge (prior PR HEAD first, main second), non-force expected-head ref update; no new functional or protected workflow delta beyond inherited main and existing PR changes. Keep shared current pointer and other PRs unchanged.

Exact incoming main [mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48523242118), [attribution audit](https://github.com/im-tnyx/TK-Money/actions/runs/48523242341) and [fixtures](https://github.com/im-tnyx/TK-Money/actions/runs/48523242366) report success. Prior PR head mobile/fixture CI passed (1037/1037 according to the current Issue #7 evidence); existing protected workflow integrity failure remains prior-revision evidence. Fresh integrated-head CI and genuine App checks are required; no success claimed before verification. Main introduces the manual Android QA build and identity migration; actual APK/device acceptance and deferred iOS/release/persistent signing stages remain separate. Do not dispatch builds or Live.

P1-01 private startup/executable provenance, P1-03 credential isolation, P1-02 independent security/protected delivery and supported authenticated no-wake transport remain unresolved. Preserve manual Live start, active-PR-only SHA refresh, zero periodic polling target, tunnel reuse, selected-PR merge/close revocation, manual Stop and strict no-auto-wake. Transitional polling is not production acceptance. No merge of PR #26 into main, force/rewrite, protection bypass, credential/permission change, new workflow or production dispatch authorized. Canonical Issue #7 remains open/Blocked; direct Project #3 item read/write unavailable, PENDING_SYNC for current observation (2026-12-10 IST), intended status unchanged, no duplicate or board mutation. Local worktree, literal git diff --check and private Codespace terminal unavailable (GitHub-only). Record published exact HEAD and current CI in the rolling PR handoff and latest canonical issue comment; preserve over-limit historical Issue body.

## Main reconciliation after Android toolchain/source-selection hardening (2026-12-10 IST)

Owner requested aligning existing PR #26 again with latest main. Prior HEAD `54ae33c7ca6600dced6dd8b66ef6d3965c8c7451`, common base `fed01409ee2a96b59f3f10d2007944c538cb5af5`, latest main `0346e70afc05976fdb47d3324965da06d66f8024`. Complete recursive non-tree comparison: 377 prior-head, 374 main, 373 common-base entries; seven incoming paths, seven existing PR-specific paths, zero overlap. Incoming changes harden pinned Android SDK preflight and support latest PR HEAD admission with immutable SHA pinning. Preserve every incoming main blob/mode and six non-brief PR-specific blobs/modes byte-for-byte. Append this existing task brief only. Use two-parent merge (prior PR head first, main second), expected-head non-force ref publication. No new functional/protected workflow changes beyond inherited main and existing PR changes, no other PR or main writes.

Incoming main exact-head TypeScript/mobile bundles, fixture CI, main attribution audit and Expo Go Projects-card publication all report success ([mobile job](https://github.com/im-tnyx/TK-Money/runs/149104454030), [fixture job](https://github.com/im-tnyx/TK-Money/runs/149104454662), [audit](https://github.com/im-tnyx/TK-Money/runs/149104454310), [publication](https://github.com/im-tnyx/TK-Money/runs/149105383591)). Separate Android QA build [job](https://github.com/im-tnyx/TK-Money/runs/149106303354) reports failure; persistent signing skipped. Actual APK/device acceptance remains pending; no diagnosis, fix or dispatch in this alignment scope. Prior PR HEAD 54ae33c: [mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48525161728) and [fixtures](https://github.com/im-tnyx/TK-Money/actions/runs/48525161751) PASS, genuine App 5032971 [attribution PASS](https://github.com/im-tnyx/TK-Money/runs/149078873473) and [integrity FAIL](https://github.com/im-tnyx/TK-Money/runs/149078888537). These checks are historical evidence only; verify fresh integrated-head results separately.

Retain P1-01 private startup/executable provenance, P1-03 credential isolation, P1-02 independent review/protected delivery and authenticated no-wake transport blockers. Preserve existing Live-only roadmap and frozen Merge/Draft/OTA/CI/Stop/Expo login and product behavior. No PR merge, production dispatch, force/rewrite, protection bypass, credential/permission change or issue closure authorized. Canonical Issue #7 open, intended Project #3 status unchanged Blocked, direct board item unavailable (PENDING_SYNC, 2026-12-10 11:33 UTC (17:03 IST)); no board write. GitHub-only, local worktree, literal git diff --check and private Codespace terminal unavailable. Update rolling PR checkpoint and append Issue #7 handoff with published exact HEAD and fresh check snapshot.

## Main reconciliation after dual-ABI Android QA delivery (2026-12-10 IST)

Owner requested aligning existing PR #26 with latest main only, separately from PR #31. Prior HEAD `e249504f134bc5f2da11819c0846fee115bfd1d7`, common base `0346e70afc05976fdb47d3324965da06d66f8024`, latest main `6c855788e280bc59ebf131509cd1788fc3393d8c`. Before integration: 20 ahead / 1 behind. Complete recursive non-tree comparison: 378 prior-head, 377 main and 374 common-base entries; 30 incoming paths, seven existing PR-specific paths, zero overlap. Incoming main changes include the dual-ABI Android QA build, candidate validation, native toolchain/runtime/manifest/signature verification and regression fixtures. Preserve every incoming main blob and mode and all six non-brief PR-specific blobs and modes exactly; only append this existing task brief. Use a two-parent merge (prior PR HEAD first, latest main second), publish non-force against expected prior HEAD after verifying the complete candidate tree and parents. No new functional or protected-workflow change beyond inherited main and existing PR changes. Preserve main current-task pointer and all other PR branches.

Prior exact-head [Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48536839632) and [attribution fixtures](https://github.com/im-tnyx/TK-Money/actions/runs/48536839670) PASS; a separate mobile run was skipped. Incoming main [Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48589015032), [fixtures](https://github.com/im-tnyx/TK-Money/actions/runs/48589014764) and [post-merge audit](https://github.com/im-tnyx/TK-Money/actions/runs/48589014732) PASS. Fresh integrated-head CI and genuine required App checks must be verified separately. No actual APK/device or private Codespace runtime acceptance claimed by synchronization.

Keep P1-01 startup/executable provenance, P1-03 credential isolation, P1-02 protected delivery/independent review and supported authenticated no-wake transport blockers open. Preserve existing manual Live activation, active-PR-only SHA refresh, zero periodic polling target, tunnel reuse, selected PR merge/close revocation, manual Stop, strict no-auto-wake and frozen unrelated flows; transitional polling is not production acceptance. No PR merge into main, force/rewrite, credentials, protection change, production dispatch, signing activation, issue closure or board mutation authorized. Keep PR #26 open and Ready for review, not merge-ready. Canonical Issue #7 verified open; Project #3 PENDING_SYNC (2026-12-10 IST), live item unavailable, intended Blocked unchanged, preserve all fields. Implementation owner: ChatGPT for bounded reconciliation; coordinating owner: repository owner. Local worktree, git diff --check and private terminal unavailable. Next: read back exact published SHA, zero behind, CI and guard status, and update rolling handoff while preserving historical evidence.

## E2B isolated Cloudflare relay candidate (2026-12-11 IST)

Owner continued E2B on existing PR #26; prior HEAD `3c275f10e82850e1ffd33cca7ba6e2dfaf45f614`, main `6c855788e280bc59ebf131509cd1788fc3393d8c`, 21 ahead/0 behind. Scope: new `.github/scripts/codespaces/event-relay/` protocol, Cloudflare adapter, disabled config, contract documentation, `tests/preview/event-relay.test.mjs`, and this brief only. Implementation owner ChatGPT; coordinating owner repository owner. No production import, deployment, new secrets, issuer deployment, permission, workflow/CI, app dependencies, lockfile, existing polling/Stop/Metro, main or PR #31 changes. Selected design: Ed25519 public-key verification of a single-use short-lived manual issuer admission ticket; separate raw-body HMAC webhook verification, exact repository and PR fields, SQLite-backed singleton DO, durable admission high-water, attached generation, bounded SHA history (1024), terminal/disconnect revocation, no offline queue, no timer/lifecycle credential/SSH. Candidate disabled by default, no public routes. Explicit delivery loss, replay/clock and storage-recovery limitations documented. Existing controller remains checkout authority; actual trusted ticket issuer and receiver integration deferred. See [contract](../../.github/scripts/codespaces/event-relay/README.md) and [prior design](https://github.com/im-tnyx/TK-Money/issues/7#issuecomment-7597687006).

Validation: actual Node cryptography/Fetch plus DO adapter unit tests included in existing preview glob, not actual workerd emulation. Local Node v22.16.0 (repo requires 24), no Wrangler cached and npm registry DNS unavailable; exact-head CI and pinned isolated workerd testing pending. Source-level self-review only, no independent security approval. P1-01 Node path owner evidence received but actual startup chain unresolved; P1-03 enforced credential isolation, P1-02 required protected workflow disposition and real no-wake/Stop/terminal delivery acceptance remain blocked. Prior exact-head CI 1191/1191 and genuine attribution PASS/integrity FAIL are historical. Canonical Issue #7 open; owner-connected Development Board #3 observed #7 in Blocked at this checkpoint, intended unchanged, no board write. Local git checkout unavailable. Do not remove existing transitional polling until actual authenticated replacement is proven; no replacement refresh timer. No merge, production dispatch or scope expansion authorized. Verify published exact SHA and checks, update rolling PR handoff and Issue comment.

## E2C GitHub-hosted workerd validation and issuer checkpoint (2026-12-11 IST)

Owner explicitly requested no local repository clone/setup and continued the GitHub-first validation scope. Prior PR HEAD `79a1f40b8ce4905a0b7ab6ff3c503736817a7d32`, main `6c855788e280bc59ebf131509cd1788fc3393d8c`, 22 ahead/0 behind. Actual prior mobile job 149447820803: 211 theme and 472 preview tests PASS (all 11 E2B relay cases executed), both bundles and TypeScript PASS; attribution fixture job 149447820638 PASS; genuine required attribution 149449081431 PASS, integrity 149449097200 FAIL. New scope only `.github/workflows/preview-relay-runtime.yml`, `tests/preview-relay/workerd.test.mjs`, relay README and this existing brief. Implementation owner ChatGPT, coordinating owner repository owner. Separate owner-PR-only path-filtered read-only GitHub-hosted job, pinned existing actions, no persisted checkout credential, no real secret or protected Environment. Temporary exact Miniflare 5.20261207.1 install with scripts disabled, matching optional Linux workerd binary, root dependencies/lock unchanged; transitive resolution is not fully locked, log lock digest and resolved runtime version. Real Worker/SQLite DO integration cases exercise actual socket delivery, admission races, terminal and disconnect, restart persistence. Synthetic signing only. Test timeouts are not refresh timers. Fresh runtime CI is required; do not infer pass or production hibernation/no-wake from source. New workflow remains subject to genuine protected-workflow integrity review (no bypass). Document trusted manual issuer and unconsumed-ticket Stop fencing requirement; do not implement insecure issuer, provision keys, or integrate until actual P1-01/P1-03 trust and fencing design are resolved. Preserve current Live polling transitional/unaccepted, no production import, main, PR #31, app, existing workflows, dispatch, merge, Cloudflare deployment, permissions or credential change. Canonical Issue #7 remains Open/Blocked; board last observed Blocked, no field change. No user local repo; GitHub-only source/tree verification and hosted test job. Update exact published HEAD and actual check snapshot in PR and Issue; next close runtime validation findings before E3.

### E2C runtime CI correction (2026-12-11 IST)

First actual hosted [runtime check](https://github.com/im-tnyx/TK-Money/actions/runs/48630693729/job/149453509893) at `3b391339185cf6794242f33381823c3396d4a3fe` resolved and launched the installed workerd executable; all five integration cases failed before Worker startup because Miniflare v5 rejects flat v4 constructor options (`ERR_VALIDATION`, missing workers array). The supported v5 migration helper `convertV4MiniflareOptions` converts options to the config-based manifest; explicit module definitions preserve the actual relay graph. Only the test harness and this evidence change; keep exact Miniflare version, denied outbound service, disabled registry, synthetic signing and all assertions. No production relay/workflow/credential changes. Require fresh hosted runtime evidence; no pass inferred. Source: upstream migration https://github.com/cloudflare/workers-sdk/pull/14994 and official Miniflare README. Existing blockers unchanged.

### E2C actual workerd terminal-close isolation (2026-12-11 IST)

Verified corrected exact head `ba3e6fda74890dbb9dd359cbd640d57c3f1cd8bb` against main `6c855788e280bc59ebf131509cd1788fc3393d8c` (24 ahead/0 behind). [Actual workerd job](https://github.com/im-tnyx/TK-Money/actions/runs/48631006931/job/149454605958) checked synthetic merge fdb6c867d4d52212b7b24b904bc51ed67c0c3df1, Node v24.22.3, Miniflare 5.20261207.1, workerd 1.20261207.1, lock digest 7c791b827240c7b345cb4f9673b8cc1f43cbfe3b7c3ff5820c7aa40093b3d787. Four of five actual runtime cases passed (disabled, concurrent admission, disconnect, durable restart); combined terminal delivery/close case failed WORKERD_EXPECTED_CLOSE. Actual terminal close still unverified. Mobile/fixture checks success; required App 5032971 attribution 149455688329 PASS, integrity 149455714213 FAIL. Scope: change only terminal integration test to actual native Node WebSocket over the existing loopback HTTP listener rather than the dispatchFetch response WebSocket bridge. Preserve auth, dedup, terminal and replay assertions, explicitly verify terminal hint separately, close code 1008, CLOSED state and clean handshake. This is a discriminating test, not a confirmed platform defect or fixed runtime. No production code or workflow edits, no secrets/issuer, deployment, polling change or local repo. Cloudflare close semantics reference https://developers.cloudflare.com/workers/runtime-apis/websockets/ ; Miniflare HTTP listener https://developers.cloudflare.com/workers/testing/miniflare/get-started/ ; Node bundled Undici WebSocketInit headers https://github.com/nodejs/undici/blob/main/docs/docs/api/WebSocket.md . Require new actual result before accepting E2C or advancing issuer/fencing; if failure persists, inspect exact close-path evidence and do not skip or loosen assertion. Keep Issue #7 Open/Blocked, no board change. Preserve independent review, protected workflow, P1-01/P1-03, actual no-wake/Stop gates.

### E2C bounded terminal close correction (2026-12-11 IST)

[Native loopback runtime check](https://github.com/im-tnyx/TK-Money/actions/runs/48631776055/job/149457337105) at `c999b8bb0f1e9f6388e5c7fb2514f41a483c4cae` confirms four cases PASS and the same terminal close timeout. The separately awaited terminal message and its exact fields passed before the close deadline, so changing dispatchFetch client transport alone does not resolve this finding. Do not claim a known Cloudflare bug or a proven underlying cause. The relay used await put() but SQLite write buffers may still be pending; its best-effort close helper swallowed any close exception even on the terminal path. Narrowly make terminal state durability explicit via ctx.storage.sync() before sending, then use strict server-initiated close (same code 1008). Preserve durable revoked state and return 503 on close exception with existing best-effort cleanup; no change to other delivery/admission/lifecycle semantics. Add a real handler regression with synthetic storage/socket adapter for flush ordering and explicit close failure/no further refresh/replay; keep the existing native runtime assertions unchanged. Official storage sync https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/#sync and WebSocket semantics https://developers.cloudflare.com/workers/runtime-apis/websockets/ . Scope only relay.mjs, existing unit test, relay README and brief. No production import, deployment, real secrets, timers, workflow change, main/PR #31 change, local clone, bypass, merge or issuer implementation. Fresh actual runtime evidence required; do not advance to issuer/fencing if still failing. All prior P1 and independent review gates remain open. Board last observed Blocked; no board mutation.

### E2C minimal close reproduction (2026-12-11 IST)

Owner continued terminal resolution on existing PR #26, prior HEAD `ae4bd0f3ac5e628ae5df683dde30c1f93d54761e`, main `6c855788e280bc59ebf131509cd1788fc3393d8c`, 26 ahead/0 behind. Prior exact-head [workerd](https://github.com/im-tnyx/TK-Money/actions/runs/48632250040/job/149459011819) still 4/5 PASS, same server-initiated close timeout after exact terminal message; explicit storage.sync and strict close did not resolve. Actual [mobile job](https://github.com/im-tnyx/TK-Money/runs/149459013940) 211 theme + 473 preview PASS including new terminal ordering/failure regression; fixture CI 149459013218 PASS; required App attribution 149460287136 PASS, integrity 149460301220 FAIL for both protected workflows. Board #3 owner-connected read confirms Issue #7 Blocked. Stop speculative relay edits. Scope: add test-only `tests/preview-relay/fixtures/close-probe.mjs` and append comparison to existing `tests/preview-relay/workerd.test.mjs`; append this brief. No actual relay/config, workflow, toolchain, other code or branch changes. Six real runtime subtests with same pinned workerd and compat date: regular DO socket, hibernatable close-only, hibernatable send+close, storage flush + send/close inside blockConcurrencyWhile, same with close callback gate, and storage flush under gate then send/close outside. Each uses real native Node loopback WebSocket and separate HTTP finish, reports before/after server readyState, client state, terminal message count, peer close callback/code and clean status, and requires independent server-initiated close 1008; no client close satisfies assertion. Existing five runtime tests retained without weakening. No production import or exposed service: fixture has its own temporary binding and loopback listener, denies outbound. Official close behavior https://developers.cloudflare.com/workers/runtime-apis/websockets/ clarifies hibernatable close callback reply requirements even with auto-reply compat; no assertion of a provider bug. Fresh CI must determine actual failing combination; if all minimal probes pass, inspect actual relay-specific behavior next; if any fail, isolate the smallest failing case and use supported runtime semantics rather than repeated guessed patches. No user local repository, secret, real cloud service, issuer integration, polling change, merge, dispatch, bypass, main or PR #31 change. Keep P1-01/P1-03, P1-02, real provider acceptance and trusted issuer fencing blocked pending evidence.

### E2C isolated transport correction (2026-12-11 IST)

Actual [minimal workerd matrix](https://github.com/im-tnyx/TK-Money/actions/runs/48633555600/job/149463650383) at `3faa3befccb2709e3fe434abcee3560dcec91ae8`, main `6c855788e280bc59ebf131509cd1788fc3393d8c`, 27 ahead/0 behind: regular PASS with server 1->2 and client 3, code 1008 clean=true; all five hibernatable cases failed, including close-only without persistence or lock. In every failing probe server callback state=3, code=1008, clean=true while client state=2 and close event timed out; original relay test remains 4/5. This isolates the behavior to pinned runtime hibernatable transport path, not a proven upstream/hosted bug. Previous exact-head mobile and fixture success; App attribution 149464889980 PASS, integrity 149464906116 FAIL. Use documented standard WebSocket API in disabled candidate as bounded evidence-based correction. Explicit volatile generation registry, no hibernation fallback, generation-aware event cleanup and persisted high-water; missing socket never restores admission or offline hints. Keep strict original five actual tests (including native close code/CLOSED/clean), mandatory standard probe, and retain unused five hibernatable comparisons unchanged as opt-in diagnostics RELAY_CLOSE_PROBE_MATRIX=1 with historical failing run. No claim those five pass. Add lost-registry fail-closed unit. Source scope only relay.mjs, worker.mjs, unit and runtime test, relay README, brief; no workflow/production import/config/dependency/secret/deployment or unrelated changes. Document non-hibernating duration-cost trade-off; production cost and infrastructure authorization still required. No local clone, timer, SSH/wake, auto-reconnect, issuer, merge, dispatch or protection bypass. P1-01/P1-03/P1-02 and provider Stop/no-wake acceptance remain blocking; existing polling transitional. Verify fresh exact-head CI before advancing.

### E2D/E2E isolated trusted issuer and Stop fencing candidate (2026-12-11 IST)

Owner explicitly continued both phases on existing PR #26. Prior HEAD `4eab336629a65c6cf309e0283ff3a9dde4666b07`, main `6c855788e280bc59ebf131509cd1788fc3393d8c`, 28 ahead/0 behind; actual workerd 149467759827 7/7 PASS, mobile 149467759885 211 theme + 474 preview PASS including 13 relay cases, fixtures 149467759982 PASS, genuine attribution 149469103846 PASS, integrity 149469122067 FAIL. Implementation owner ChatGPT, coordinating owner repository owner. Scope: protocol.mjs, new issuer.mjs signing core, relay.mjs, existing unit/runtime tests, README and this brief only. Extend canonical ticket with exact immutable base/merge-base and Codespace identity (not client attestation), separately signed control inspect/reserve/stop on disabled candidate, durable revision CAS and exact one-use pending reservation, release after matching receipt, no unreserved/legacy admission, Stop invalidates unused and attached admission and flushes before revoke/close; stale commands denied, pending PR close revokes. No installed issuer, real credential, verified startup, external deployment, workflow/provider shutdown/polling/root lock change or local clone. Old undeployed record schema fails closed. Actual trusted caller and P1-01/P1-03 boundary must be verified before integration; preserve independent provider-only Stop if relay fence fails, no activation until confirmed fence, no periodic retry. Synthetic tests; require fresh exact-head runtime and mobile evidence. P1-02 integrity/independent review, real provider no-wake/Stop, cost/deployment approval pending. Issue #7 open/Blocked, last board read unavailable PENDING_SYNC, intended unchanged. No main/PR #31 mutation, merge, dispatch or bypass.

### E2D/E2E bodyless control compatibility correction (2026-12-11 IST)

Actual first [hosted runtime job](https://github.com/im-tnyx/TK-Money/actions/runs/48637321866/job/149477106153) at `9f0e59bfff7cf2b18e68397e789f302f52f0e35b` ran 8 cases, 3 PASS / 5 FAIL: the control-dependent cases got 403 at initial signed inspect/Stop; standard transport probe still passed. No actual issuer/Stop acceptance. The candidate used a null-body-object check instead of a zero-byte protocol check; the runtime may represent an empty POST as a stream. Narrow correction: authenticate before examining any body bytes, deny nonzero declared length or any actual byte using zero-byte bounded reader; retain all signature, expiry, origin, revision, reservation and close assertions. Add both unit and hosted regression cases proving nonempty signed control cannot mutate revision and empty control can. No change to actual workflow, credential, transport, deployment or polling. Root cause requires fresh hosted evidence; do not assume PASS. Source verification through GitHub tree; user local repo not required.

### E3 isolated event receiver candidate (2026-12-11 IST)

Owner requested E3 on existing PR #26. Prior HEAD `403eeeb86db10f92baa31239e40c5ce8d184e42b`, main `6c855788e280bc59ebf131509cd1788fc3393d8c`, 30 ahead/0 behind; actual previous workerd job 149478357517 9/9 PASS, mobile job 149478357120 211 theme + 481 preview PASS, fixture job 149478357128 PASS, required App attribution 149479533716 PASS/integrity 149479552072 FAIL. Implementation owner ChatGPT; coordinating owner repository owner. Reviewed existing runSessionCycle/refreshActiveRevision and worker: current periodic observer and non-abort-aware operations are not safe direct receiver callbacks. Scope new event-relay/receiver.mjs, new tests/preview/event-receiver.test.mjs, append existing workerd suite, relay README and brief only. One native Node WSS attempt, explicit trusted-origin and signed exact target validation, canonical generation/PR-bound hints, one activation reconciliation, dedup and bounded one-pending-bit coalescing, serialized authoritative callback without webhook SHA, terminal abort and generation-scoped cleanup after settling, no periodic checks, autonomous retries, auto-reconnect, heartbeat or lifecycle capability. One-shot handshake failure deadline distinct from refresh scheduling. Actual callbacks remain synthetic; no direct production import, actual Git/Metro cancellation or trust assertion. Existing poll remains transitional/unaccepted. Add eleven unit and two real workerd/native loopback tests; preserve all prior cases. Require fresh exact-head evidence. Review bounded abort-aware actual controller operations, lock/checkpoint and publication fences, issuer/key and endpoint provenance, P1-01/P1-03 isolation before E4/E5; P1-02 integrity and independent review, actual no-wake/Stop and infrastructure cost/deploy approval still open. No local repo, real key, cloud deployment, existing workflow, app, main/PR #31, merge, dispatch or bypass. Issue #7 open/Blocked; board last observed Blocked/current PENDING_SYNC (prior browser read unavailable), no board write. GitHub-only source/tree checks; no local working-tree check.

### E4A.1 actual controller cancellation boundaries (2026-12-11 IST)

Owner requested E4A on existing PR #26. Prior HEAD `78d7e3fdf928bba68ff6400e8ad9b998594fa2ea`, main `6c855788e280bc59ebf131509cd1788fc3393d8c`, 31 ahead/0 behind; actual E3 runtime 149488657134 11/11 PASS, mobile 149488657829 211 theme+492 preview PASS including all 11 receiver units, fixture 149488657365 PASS, required App 5032971 attribution 149490072194 PASS/integrity 149490089882 FAIL. Implementation owner ChatGPT; coordinating owner repository owner. Reviewed actual active-preview-session, starter syncSelected, metadata, served-source and private flock/checkpoint. Scope active controller, starter optional event-only sync boundary callback, served-source optional cancellation, existing active test, new event-controller-http.test.mjs, relay README and this brief. Add actual optional event mode to runSessionCycle/refreshActiveRevision, exact record and worker/boot/PR guard under existing lifecycle lock, event-loop yields, fixed abort code not retryable, no stale write/revoke or interrupted checkpoint removal after uncertainty; event unchanged-head base drift revokes rather than imports. Actual callback adapter prepared but not invoked; signal propagates to metadata GET and Metro HTTP reads, safe checks before major syncSelected mutation phases. Legacy calls unchanged; no new periodic timer. Tests seven controller scenarios (including actual flock) and three HTTP/metadata cases (including real loopback). No new packed graph imports, dependency/workflow changes, real credential, local repo, cloud deployment, main/PR #31, merge, dispatch or bypass. Critical remaining E4A.2: synchronous Git fetch/import/checkout/read and npm install can block event loop; Metro startup/shutdown multi-step cancellation and bounded lock wait need explicit safe settlement. Do not claim immediate cancellation, force-kill, rollback or actual provider Stop/no-wake; keep checkpoint and dependency stamp. Do not wire receiver/remove polling until actual async operation boundaries and P1-01/P1-03 trusted startup/credential isolation, P1-02 protected review, issuer/key/endpoint authority and deployment approval are addressed. Fresh exact-head CI required. Issue #7 open/Blocked; board tab unavailable at fresh read, PENDING_SYNC status last observed Blocked, intended unchanged, no board write. GitHub-only tree validation, local working-tree/git diff --check unavailable.

### E4A.2a non-blocking Git/npm command candidate (2026-12-11 IST)

Owner requested E4A.2 on existing PR #26. Prior HEAD `2e96158d0403909196a9b265329a1d19b70c1159`, main `6c855788e280bc59ebf131509cd1788fc3393d8c`, 32 ahead/0 behind. Actual workerd 149493674340 11/11 PASS; mobile 149493678969 211 theme+501/502 preview, ten new cancellation tests PASS; single stale packed test regex failed on extended syncSelected arguments. Fixture 149493674862 PASS, genuine App attribution 149494946152 PASS/integrity 149494965748 FAIL. Implementation owner ChatGPT; coordinating owner repository owner. Scope active controller, existing preflight process helper (no new local import graph), source-tree and served-source verification, starter, active and new settlement tests, relay README and brief. Introduce event-only async spawn with output cap, existing command timeout/one-shot SIGTERM to direct child, wait close and detect remaining original session/group; no process-group kill, no early Promise.race abort. Shared fetch/import and immutable-tree command plans; preserve exact Git policy, manual path, checkout and incomplete npm stamp, event checkpoints and lifecycle lock. Abort observed while command runs; no next command, success stamp/publication or interrupted-marker removal after uncertainty. Retain temp repo on event failure; cleanup requires later owner/reviewed recovery. Add real subprocess, redacted failure, synthetic npm stamp and real disposable Git parity tests. Maintain legacy literal call forms and assert event form too. Direct child may ignore TERM or pipes may remain open; escaped descendants cannot be ruled out. No hard settlement bound or full tree cancellation claim. Metro start/stop internal boundaries, actual restricted process/credential custody and lock cancellation remain open; P1-01/P1-03, P1-02 independent protected review and provider/cost approval remain gates. No production workflow, new periodic timer, receiver activation, polling removal, local user repo, real credential, deployment, main/PR #31 change, dispatch, merge or bypass. Fresh exact-head tests required. Board tab unavailable, Issue #7 open/Blocked, PENDING_SYNC last observed Blocked/intended unchanged. Remote tree checks only; local worktree/git diff --check unavailable.

### E4A.2a exact-head evidence and fixture correction (2026-12-11 IST)

At `05598d4f1e1a9c70bf8e9cd3bda6147bec162a14`, [actual mobile job](https://github.com/im-tnyx/TK-Money/actions/runs/48643259875/job/149498315678) 211/211 theme, 505/506 preview; all four new async regression cases PASS, both legacy/event packed-worker assertions PASS. Only existing readonly outer Bash fixture failed on spawnSync EPIPE while Bash intentionally exited before consuming its pipe. This is a fixture transport race, not evidence of successful trusted SSH startup or a production security fix. Preserve all actual Bash nonzero exit, readonly diagnostic and no Node/completion assertions, supply equivalent synthetic input from a private file descriptor to both readonly tests, no production login edits. Workerd 149498315472 11/11 PASS, fixture 149498315463 PASS, genuine attribution 149498914776 PASS/integrity 149498934595 FAIL. Extend settlement suite with real offline zero-dependency npm ci lifecycle fixture and same-session surviving child denial; no external network dependency, process-group signaling, or production changes. Require fresh exact-head CI. Escaped descendants, hard settlement bound, Metro boundaries, actual startup/credential isolation and provider acceptance remain open. No activation/polling change, no main/PR #31 mutation, local repo, deployment, dispatch, merge or bypass. Issue remains Open/Blocked.

### E4A.2b.1 command-session observation and cancellable lock admission (2026-12-11 IST)

Owner requested E4A.2b continuation on existing PR #26; implementation owner ChatGPT, coordinating owner repository owner. Prior verified HEAD `fd895b4663f69455e4a88307c5e67a55fd133b41`, main `6c855788e280bc59ebf131509cd1788fc3393d8c`, 34 ahead/0 behind. Actual mobile 149500178643 211 theme +508 preview PASS, workerd 149500176419 11/11 PASS, fixture 149500175766 501+18 PASS (1249 total), genuine App 5032971 attribution 149501359665 PASS/integrity 149501376956 FAIL on BOTH .github/workflows/expo-pr-preview.yml and .github/workflows/preview-relay-runtime.yml; two active rulesets require their respective App checks. Scope seven files: existing preflight helper, starter, active controller, two existing preview tests, relay README and this brief. Observe all live groups in the spawned command's original session; preserve observed uncertainty even on abort, create current-source interrupted marker for observed unsettled pre-selection command if generation unchanged, retain pending evidence on thrown event errors (legacy safe-retry unchanged). Signal only the spawned flock acquisition child on Stop, await close, fence legacy marker/task admission, keep active task lock until its own settlement; cleanup lock remains unsignalled and generation-scoped. Real Linux separate-group survivor and cancelled waiter fixtures, synthetic early/post-prepare uncertainty test, existing actual flock active-owner assertion retained. No change to Metro group/pidfd predicates, workflow, packed local import graph, existing polling/activation/Stop, main or PR #31. No local user repo, real credential, production activation, dispatch, deployment, merge or bypass. Candidate pending exact-head hosted CI; no independent approval. Next: E4A.2b internal managed Metro startup/shutdown fences and verified scoped process custody; escaped session, inherited pipes, uncooperative child, startup provenance, same-UID credential isolation, issuer/endpoint, costs and actual provider Stop/no-wake remain open. Issue #7 Open/Blocked, Project #3 last observed Blocked, fresh board access unavailable PENDING_SYNC, no board write; intended unchanged. Remote-only work, local working tree/git diff --check unavailable.

### E4A.2b.2 managed Metro lifecycle cancellation candidate (2026-12-11 IST)

Owner requested continuation on existing PR #26. Implementation owner ChatGPT; coordinating owner repository owner. Prior exact HEAD `8a7cac9cbac3bda7f116ba05b2027870187d7497`, main `6c855788e280bc59ebf131509cd1788fc3393d8c`, 35 ahead/0 behind; actual mobile job 149507068744 211 theme +511 preview PASS, including all three new E4A.2b.1 cases and active-lock settlement; workerd 149507069992 11/11 PASS, fixtures 149507068519 501+18 PASS; total 1252/1252. Genuine App 5032971 attribution 149508336023 PASS/integrity 149508352954 FAIL on both protected workflows. Scope existing preflight helper, starter, active controller, relevant existing tests, relay README and task brief. Event-only checkpoint propagation through ownership retries, readiness/HTTP/tunnel, startup admission/identity and retry, shutdown and record boundaries. Async event-only TERM via same pidfd script and private unlinked stdin, no event KILL; after successful admitted TERM helper settle bounded read-only group/port checks before final cancellation. Existing manual path and ownership predicates preserved. Startup cancellation after launch but before verified record can leave unrecorded child: do not adopt/signal, retain interrupted checkpoint and deny same-boot recovery; verified record is custody evidence, not successful session publication. Real Linux pidfd test and synthetic cancellation tests; exact-head hosted CI required. No full tree isolation, hard deadline or production proof; remaining actual scoped process custody, escaped descendants, inherited pipes, uncooperative child, P1-01/P1-03 trust/credential isolation, P1-02 independent protected review, trusted issuer/endpoint, cost/deployment and provider Stop/no-wake. No receiver activation, polling removal, workflow, dependency, main/PR #31, local user repo, credential, production dispatch, merge, bypass or deployment. Issue #7 open/Blocked, board last observed Blocked/live unavailable PENDING_SYNC; no board write. Local working tree/git diff --check unavailable.

Validation scope includes four new cases: synthetic retry and shutdown admission cancellation, synthetic post-TERM settlement, actual Linux async pidfd wrong-tick denial/verified TERM, and real Linux managed npm-shaped startup/loopback readiness cancellation plus delayed TERM under flock and custody retention. Existing packed-worker signature and tunnel reuse source assertions updated to assert the expanded event path alongside legacy behavior. Fixture is not actual Expo/provider validation. Remote-only pre-publication review and exact path checks; fresh hosted execution required.

### E4A.2b.3 finite-command scoped custody and early recovery (2026-12-11 IST)

Owner requested continuation on existing PR #26; implementation owner ChatGPT, coordinating owner repository owner. Prior exact HEAD `bb14e480f7ea24383efb70fd40bed845336f192b`, main `6c855788e280bc59ebf131509cd1788fc3393d8c`, 36 ahead/0 behind. Actual mobile 149511799642 211+515 PASS, fixtures 149511799836 501+18 PASS, workerd 149511799825 11/11 PASS, 1256/1256; all four E4A.2b.2 regressions PASS. Genuine App attribution 149512908264 PASS/integrity 149512927030 FAIL on both protected workflows. Scope existing preflight/starter/controller, three existing preview suites, relay README and task brief. Fixed Linux child-subreaper supervises finite event commands, requires prctl/pidfd, minimal launcher env/private env and proof channels, no fallback, waits all adopted children to ECHILD, adopts ordinary setsid descendants, denies successful result for adoption/missing proof; one-shot deadline TERM only via supervisor-owned direct-child pidfd. No hard settlement bound, no arbitrary signal or KILL escalation. Event durable checkpoint before first local command, exact atomic retarget before import, preserve on error/cancel including early admission. Existing legacy worker/manual path remains; Metro event shutdown denies any observed remaining member of its original session without expanding signaling. Persistent Metro is not contained by finite supervisor. Strengthened existing two survivor tests plus six new tests (setsid closed/inherited stdio, uncooperative TERM, proof/env separation, durable early CAS, Metro survivor). CI pending, not independent approval. Actual scoped persistent Metro custody, hostile same-UID isolation and supervisor loss, P1-01/P1-03, P1-02, trusted issuer/endpoint, cost/deploy and actual provider Stop/no-wake remain unresolved. No E4B/polling removal, receiver activation, workflow, dependency, new privilege, credential, local user repo, main/PR #31, production dispatch, deployment, merge or bypass. Issue #7 Open/Blocked; board last observed Blocked, direct board access unavailable PENDING_SYNC, no board mutation. Remote-only tree checks; local worktree/git diff --check unavailable.

### E4A.2b.4 persistent Metro custody and supervisor failure recovery (2026-12-11 IST)

Owner requested continuation on existing PR #26; implementation owner ChatGPT, coordinating owner repository owner. Prior exact HEAD `48016754d0f5cace5816d039e785ba0e31ec523a`, main `6c855788e280bc59ebf131509cd1788fc3393d8c`, 37 ahead/0 behind. Actual mobile 149516968870 211+521 PASS, fixtures 149516968466 501+18 PASS, workerd 149516968970 11/11 PASS, 1262/1262, all six new tests and previous survivor cases PASS; genuine App attribution 149518261966 PASS/integrity 149518278253 FAIL for both protected workflows. Scope seven existing paths: preflight helper, starter, controller, two preview suites, relay README and brief. Event persistent subreaper with fsynced prelaunch journal, durable exact supervisor/child launch and ECHILD settlement receipts, private env/receipt descriptors, existing npm arguments, no new privilege/dependency/service. Revalidate parent/boot/PID/ticks/custody ID with existing ownership, retain journal and interrupted checkpoint after uncertain cancellation or loss. Supervised TERM only through existing pidfd group; no event/manual KILL escalation for supervised record; wait receipt and observed group/session/port clear before removing record then journal. Explicit manual stale recovery only with valid positive settlement or different kernel boot and no observed live recorded identities/sessions/port; same kernel and missing proof (including init tick change) deny. Legacy Metro remains legacy; persistent supervisor not a same-UID security boundary or provider proof. Strengthened real startup/TERM fixture and three added cases: journal recovery, real synthetic escaped descendant/supervisor loss and finite missing proof. Exact-head hosted CI pending, no independent approval. Remaining P1-01/P1-03 actual trusted startup/credential isolation, P1-02 exact-head protected review, trusted issuer/endpoint/cost/deploy, actual provider Stop/no-wake and owner-reviewed recovery when kernel does not change. No polling removal, workflow changes, receiver activation, main/PR #31, local user repo, new privilege/credential, production dispatch, merge, bypass or deployment. Issue #7 Open/Blocked; Project last observed Blocked, fresh board unavailable PENDING_SYNC, no board write; remote-only tree checks, local working tree/git diff --check unavailable.

Prepublication self-review: require final port/session checks after custody settlement, resample supervisor PID/ticks/group/session and child parent relation, reject unsafe journal/record races, use fixture-only identity-verified fault injection and independent bounded release markers. New kernel recovery is intentionally stricter than container init change; owner approval needed for any broader recovery contract. No provider execution claim.

### E4A.3 integrated lifecycle, security and recovery audit / E4A.3a remediation (2026-12-11 IST)

Owner requested E4A.3 audit and then "Go next" for E4A.3a on existing PR #26. Implementation owner ChatGPT, coordinating owner repository owner. Reviewed exact prior HEAD `271953f97f90d793a0d33d6fee71236e8776c157`, main `6c855788e280bc59ebf131509cd1788fc3393d8c`, 38 ahead/0 behind, all 452 tree entries; root AGENTS only. Actual mobile job 149538742100: 211 theme PASS, 523/524 preview PASS (one stale startup identity source regex at self-healing.test.mjs:126; new persistent and finite fault-injection fixtures pass; platform bundle export not established for failed job). Fixtures 149538742175 501+18 PASS, workerd 149538742468 11/11 PASS; total 1264/1265. Genuine App 5032971 attribution 149540025456 PASS/integrity 149540042406 FAIL for .github/workflows/expo-pr-preview.yml and .github/workflows/preview-relay-runtime.yml, both active rulesets require their respective App check. Independent review unavailable (existing Copilot quota comment). Self-review findings: P1-A1 final publication local/custody gap, P1-A2 legacy Metro admission/transition, P1-A3 composite/kernel recovery mismatch, P1-A4 existing P1-03 credential isolation, P1-A5 receiver/actual controller integration, P1-A6 existing P1-01 provider startup provenance, P1-A7 trusted issuer/endpoint, P1-A8 existing P1-02 protected integrity; P2-A1 stale assertion CI regression, P2-A2 abrupt controller loss before PID publication test, P2-A3 potentially indefinite finite settlement, P2-A4 standard WS cost/deployment approval. Audit NO-GO for E4B.

Approved E4A.3a scope six existing paths: preflight helper, controller, active/self-healing tests, relay README and this brief. Fix stale assertion without relaxing existing PID/UID/cwd/group/session/command mismatch tests; require launch-derived Metro PID and supervised custody before record write. Event success/superseded disposition requires fresh existing exact local proof after final metadata and a synchronous exact Metro identity/listener/supervisor custody and record snapshot check after final checkpoint; reject missing/non-synchronous/non-true result, resample generation and abort state before publication. Retain checkpoint on failure. Four new controller cases; strengthen real Linux supervisor loss fixture with final helper before/after fault and mismatched custody ID. Legacy polling, terminal dispositions and manual activation unchanged. Final sample is not atomic OS or same-UID isolation; remote tuple may move during local checks, addressed by existing hint policy, not a new polling path. Hosted exact-head CI pending. No new dependencies, workflow, credential, privilege, provider invocation, production activation, deployment, E4B, main/PR #31, merge or bypass. Container has Node 22.16.0, no repository checkout; public Git remote DNS unavailable, so local worktree/git diff --check and exact project Node 24 execution unavailable. Remote tree and whitespace checks only. Issue #7 Open/Blocked; Project #3 last observed Blocked, live browser/API unavailable PENDING_SYNC; no board write. Next E4A.3b after exact-head green CI: owner-reviewed unified recovery and supervised Metro admission, include terminal post-mutation marker cleanup safety and abrupt controller failure; then E4A.3c isolated receiver integration, E4A.3d runtime trust/security gates. Actual provider Stop/no-wake and Android/iOS acceptance remain open.

### E4A.3b unified recovery and supervised Metro admission (2026-12-11 IST)

Owner requested this slice on existing PR #26. Implementation owner ChatGPT, coordinating owner repository owner. Prior exact HEAD `6cc5567ac54242797045802bc21a80c753bb2c83`, main `6c855788e280bc59ebf131509cd1788fc3393d8c`, 39 ahead/0 behind. Actual mobile 149552616494 211+528 PASS, fixtures 149552615515 501+18 PASS, workerd 149552615974 11/11 PASS, total 1269/1269; corrected identity assertion and four final-fence cases pass; genuine App attribution 149553737484 PASS/integrity 149553754105 FAIL on both protected workflows. Scope seven existing paths: preflight, active controller, starter, two preview test suites, relay README and this brief. Shared strict kernel UUID comparison, no init-only recovery, require linked Metro custody evidence and no observed listener before source marker recovery; journal cleanup stays with starter. Event-only admission requires supervised identity and real live listener/journal proof before pending reservation/commands; sync/Stop refuse legacy, final publication requires supervised identity. Terminal metadata after mutation preserves checkpoint; pre-mutation terminal/retry requires final local proof, incomplete prepare denies retry. Six new tests and existing abrupt recovery fixture strengthened. Recovery resamples the journal and Metro record around Git validation; a typed SourceMoved during the real prepare adapter is regression-tested with synthetic command results. Actual controller loss fixture covers pre-record launch journal and explicit positive settlement cleanup. This does not implement or authorize production manual bootstrap: future trusted activation needs verified provider isolation, exact source/dependency/account, durable activation and safe fresh supervised launch; no automatic migration or claim that empty port establishes legacy settlement. Deliberate decision to tighten manual interrupted recovery too; same-kernel restart may require owner-reviewed recovery. Exact-head hosted CI pending. No local checkout/Node 24 execution, no independent review. Remaining actual provider isolation and bootstrap P1-A2, receiver integration E4A.3c, runtime trust gates E4A.3d P1-01/P1-03/P1-02, issuer/endpoint/cost/deployment, Stop/no-wake and Android/iOS acceptance. No workflow, dependency, privilege, credential, main/PR #31, deployment, dispatch, activation, polling removal, merge or bypass. Issue #7 Open/Blocked; Project #3 last observed Blocked, live board capability unavailable PENDING_SYNC, no board write. Remote tree and whitespace checks only; git diff --check unavailable.

### E4A.3c isolated receiver lifecycle / supervised bootstrap contract (2026-12-11 IST)

Owner requested this slice on existing PR #26. Implementation owner ChatGPT, coordinating owner repository owner. Prior exact HEAD `a2016d757609e5e6c86de1181574c6da6b725d2e`, main `6c855788e280bc59ebf131509cd1788fc3393d8c`, 40 ahead/0 behind. Actual mobile 149556441141 211+534 PASS, fixtures 149556441547 501+18 PASS, workerd 149556440848 11/11 PASS, total 1275/1275; six new recovery/admission cases PASS. Genuine App 5032971 attribution 149557524931 PASS/integrity 149557544743 FAIL on both protected workflows. Scope six existing files (controller, receiver comment, active test, workerd test, relay README and task brief) plus new candidate relay lifecycle module; root AGENTS only. Compose actual signed opener and controller callbacks, exact immutable local provisional tuple and real worker identity for actual adapter, one-shot lock-scoped supervised admission/no pending marker; require exact initial record at activation; never hold flock over network/socket; failed admitted connection revokes only matching generation and preserves recovery. Four new controller cases, one actual hosted native workerd integration with real signing/SQLite/receiver/controller/private state/flock and synthetic metadata/source/Metro. Bootstrap contract documents trusted provider isolation, fresh state, durable activation checkpoint, exact source/account/dependency/supervised launch and provisional record, short-lived reservation after slow startup, activation reconciliation before external Live publication; actual trusted bootstrap orchestration and provider extinction proof not implemented. The new composition is deliberately not wired or packed for production, no new CLI, credentials, dependency, workflow, provider call, polling removal, main/PR #31, deployment, merge or bypass. Static remote tree/whitespace review; exact-head hosted CI pending; local working tree/Node 24/git diff --check unavailable. P1-01/P1-03 actual runtime trust and credential isolation, P1-02 protected independent review, issuer/endpoint/cost/deploy and real Stop/no-wake/device evidence remain open. Issue #7 Open/Blocked; Project #3 last observed Blocked/live board unavailable PENDING_SYNC, no board write. Next E4A.3d runtime trust and security gates after CI; production bootstrap and trusted packing remain separately reviewed integration gates, E4B NO-GO.

### E4A.3d runtime trust, credential isolation and security gates (2026-12-11 IST)

Owner requested continuation on existing PR #26; implementation owner ChatGPT, coordinating owner repository owner. Exact prior HEAD `e76c9992441909961984768859acf84bb2f4de71`, main `6c855788e280bc59ebf131509cd1788fc3393d8c`, 41 ahead/0 behind. Actual mobile job 149560237149: 211 theme PASS, 535/538 preview PASS (three new ticket fixtures rejected by strict UUID v4 admission; no platform export evidence on failed run); fixture job 149560235508: 501+18 PASS; actual workerd 149560235630: 12/12 PASS including integrated Stop. Total 1277/1280. Genuine App 5032971 attribution 149561287716 PASS/integrity 149561307423 FAIL for .github/workflows/expo-pr-preview.yml and .github/workflows/preview-relay-runtime.yml. Both active main rulesets 28285552 and 28328823 require their respective App checks; no change requested. Root AGENTS only. Scope five existing paths: controller, isolated lifecycle module, active controller tests, relay README and this brief. Correct fixture UUID v4 without weakening issuer; enforce matching v4/variant at local receiver binding only; legacy records unchanged. Reserved real-runtime opener explicitly denies before input/state/network, with no configurable trust override. Isolated candidate remains testable; source denial is not enforced same-UID isolation or an approved alternative caller. Two added regression tests, corrected three fixtures; exact-head hosted execution pending. No protected workflow, dependency, privilege, identity, credential, main/PR #31, local user repo, provider dispatch, relay deploy, activation, polling removal, merge or bypass.

Reconciled prior owner UID feasibility, F1 actual hosted synthetic cross-UID test and F2 locked Expo source design (see earlier F1/F2 sections). P1-01 missing actual private outer shell/transitive startup and executable/provider provenance; P1-03 unresolved supported separation of authenticated Expo tunnel/manifest signing and PR-controlled Metro/npm execution, even with sanitized env and subreaper. F1 is not provider or actual credential evidence. Actual provider isolation, trusted event packing/bootstrap, issuer/key/endpoint/cost approval, P1-02 independent protected review, provider Stop/no-wake and device acceptance remain blocking. Documented concrete evidence owners and stop conditions in relay README; no new generic capability probes or hypothetical privileged prototype. Deliberate conservative decision to disable the unused real opener pending trust implementation; no risk-acceptance policy selected. Owner's automatic-refresh requirement and existing login preserved; alternative reviewed-head-only residual-risk policy would need separate explicit approval. E4B NO-GO. Next action: verify corrected exact-head CI, then actual private startup/provenance review and supported Expo runtime separation decision with sanitized findings only. Direct private Codespace terminal and local worktree/Node 24/git diff --check unavailable; no independent approval. Issue #7 Open/Blocked; Project #3 last observed Blocked, browser extension context unavailable PENDING_SYNC, no board write. Remote tree/static checks only.

### E4A.3d.1 actual runtime provenance and Expo credential isolation feasibility (2026-12-11 IST)

Owner requested continuation on existing PR #26. Coordinating owner repository owner, implementation owner ChatGPT. Exact reviewed functional HEAD `798b13ef44274c6f0c3c06e5b5e581c192f1f937`, main `6c855788e280bc59ebf131509cd1788fc3393d8c`, 42 ahead/0 behind. Actual mobile job 149563021246: 211+540 PASS, all three corrected ticket fixtures, both gate tests and real hosted F1 cross-UID fixture PASS, Android/iOS exports PASS. Fixtures 149563021837: 501+18 PASS; workerd 149563021283: 12/12 PASS; 1282/1282 total, no failed/skipped/cancelled cases. Actual guard 149563526223: genuine App 5032971 attribution 149564117218 PASS/integrity 149564130591 FAIL for .github/workflows/expo-pr-preview.yml and .github/workflows/preview-relay-runtime.yml. Both active rulesets 28285552 and 28328823 still require their respective check.

Source feasibility re-review: current lock Expo 58.1.2, nested CLI 58.1.24, @expo/metro 58.1.0 and nested Metro 0.88.1, other Metro 0.87.1. Upstream release-tag @expo/cli@58.1.24 resolves to immutable 3eec2d25da22329d52254ed256e207869a3ee8c4, but that source package.json reports 58.1.15 and differing constraints. No exact npm artifact bytes available via registry/CDN in this session; installed binary/artifact equivalence UNKNOWN. Release-tag source inspection (not published-artifact proof) confirms project config, account-signed tunnel, authenticated manifest/signing and Metro execution paths remain coupled; server-side evaluation exists but actual mobile reachability not established. Expo public docs do not establish a supported external authenticated signer/bundler split; proxy URL override and alternate tunnel do not create isolation. TK-Money actual source still sanitizes named env variables but launches npm/Expo without a UID transition; metadata token and existing account trust boundary are unresolved. Exact source admission and F1 synthetic success are not equivalent to actual credential isolation.

Scope is documentation-only in this brief and relay README. Added concrete R1-R6 redacted private-review handoff with positive evidence requirements and stop conditions; no hypothetical privileged prototype or additional generic capability probes. Actual private Codespace terminal unavailable; browser extension context unavailable, Project #3 last observed Blocked/PENDING_SYNC, no board write. No local repository checkout or git diff --check; static remote tree/path/whitespace verification only. Independent review not established. No runtime, workflow, dependency, identity, credential, main/PR #31, provider call, dispatch, activation, deployment, merge or bypass. Preserve current login, automatic-refresh requirement, legacy polling and fail-closed real opener. E4A.3d.1 disposition BLOCKED, E4B NO-GO. Next actionable dependency is actual owner-side private startup provenance and exact artifact/supportable isolation review; return sanitized PASS/FAIL/UNKNOWN only. Do not select a reviewed-head-only residual-risk alternative or assume new credential/privilege authorization. Issue #7 remains Open/Blocked; a green CI alone does not establish P1-01/P1-03/P1-02 or provider acceptance. Fresh documentation-head checks required if committed.

## Main synchronization checkpoint (2026-12-13 IST)

Owner authorized alignment of existing PR #26 with latest main only. Prior PR HEAD `d05e15b391f5f308670dbb79e1badf59487231c7`, observed main `328586169dee2ea37a8a074dfae9861e7c614ba3`, common ancestor `00b8759f504f28a3d9063368fa3ff31d30ae1ddf`; 49 ahead/4 behind before synchronization. Repository owner remains coordinator; ChatGPT performed bounded branch synchronization only. Preserve main's governance, finance, Expo, dependency and security updates and all PR-specific implementation blobs. The only overlapping path is `docs/EXPO-PREVIEW.md`: retain the PR's polling-removal text and inherit main's relocated historical reliability-task link. This brief records the synchronization; prior execution history is unchanged. No feature expansion, new PR, main write, force push, protection change, provider operation, production activation or merge into main. Existing scope lock, No Wake transport blocker, startup provenance, credential isolation, independent review and protected workflow gates remain unresolved; Issue #7 remains open/Blocked. Fresh exact-head CI and governance checks required; earlier receipts are historical. Connector-only tree verification; local checkout, local tests, git diff --check and direct Project #3 read/write unavailable (PENDING_SYNC; no board mutation). Next action: verify published HEAD/base and fresh CI, then retain existing owner decision gate; no autonomous implementation.


## Automatic-refresh final blockers resolution (candidate follow-up to 0fe4a472)

Prior local candidate `0fe4a4729520b0c28c5f10bd94f11511001b80a0` (built on published PR #26 HEAD `3f5112ebe1b1c28457c112e038c1dd30cef37f3f`, base `328586169dee2ea37a8a074dfae9861e7c614ba3`) received three bounded remediation items before candidate publication:

1. **P1-ENV-01 — Subprocess credential isolation:**
   - Added `ghChildEnv(env)` allowlist (`GH_TOKEN`, `PATH`, `HOME`, `LANG`, `LC_ALL`, `TMPDIR`, `RUNNER_TEMP`) to `.github/scripts/codespaces/activate-pr-preview-event.mjs` and applied it to both default `verifyCodespace` (`gh api`) and `runSsh` (`gh codespace ssh`).
   - Audited newly introduced subprocess boundaries and applied `ghChildEnv(env)` to `createStopCodespacesApi(env, run)` in `.github/scripts/codespaces/stop-dedicated-preview.mjs` so `RELAY_ADMISSION_PRIVATE_KEY` and unrelated env vars never enter `gh api` during `codespaces_stop`.
   - Added negative secret-sentinel tests using synthetic tokens/proxy overrides in `tests/preview/active-preview-session.test.mjs` and `tests/preview/manual-recovery.test.mjs`.
   - Raised the bounded `PROG_BYTES` frame limit in `SSH_DEMUX` and `buildFramedActivationInput` from `2 MiB` to `8 MiB` (`8 * 1024 * 1024`) because the nested closed `buildActivePreviewProgram()` bundle exceeds `2 MiB`.

2. **P2-TEST-01 — Real detached activation & lock-interruption integration:**
   - Added a Linux real-subprocess fixture in `tests/preview/active-preview-session.test.mjs` exercising `SSH_DEMUX -> packed activate-event -> spawnDetachedEventDaemon -> daemon-event -> ACTIVE_EVENT_READY` against an ephemeral loopback GitHub metadata API, loopback WebSocket relay upgrade server, and disposable Git repo.
   - Verifies real fd 3/4 anonymous transport, `ACTIVE_EVENT_READY`, persisted `workerPid`/`workerTicks`, zero synthetic metadata token leakage in stdout/stderr/`/proc/<workerPid>/{environ,cmdline}`, closed readiness fd `4` and secret fd `3` (`readlinkSync` confirms only non-pipe socket reuse if fd 3 is allocated), concurrent `disarm` + `SIGTERM` interruption while `daemon-event` holds `startup.flock`, preservation of `active-refresh-pending.json` and safe recovery across boot boundary, and generation-scoped `disarm` `SIGTERM` settlement.

3. **P2-AUTH-01 — Repository-scoped read-only metadata credential contract:**
   - Preferred owner-provisioned credential for `PREVIEW_METADATA_TOKEN`: a GitHub **fine-grained PAT** restricted solely to `im-tnyx/TK-Money` with **Contents: Read-only** and **Pull requests: Read-only** permissions (no `CODESPACES_TOKEN`, `EXPO_TOKEN`, `GITHUB_TOKEN` workflow token, write scopes, or App 5032971 reuse).
   - `requireScopedMetadataToken` (used by both `activate-pr-preview-event.mjs` and `active-preview-session.mjs`) enforces token prefix (`github_pat_` / `ghs_`, rejecting `ghu_` / `gho_` / `ghp_`) purely as a **syntax check**; prefixes never prove repository scope or read-only permissions.
   - Expiry, revocation (`401`/`403` -> `ACTIVE_LOCAL_AUTH_DENIED`), and bounded unrecoverable rate limits (`ACTIVE_METADATA_RATE_LIMIT_REACTIVATE`) fail closed without automatic token renewal or fallback to broad credentials. Owner rotation procedure: revoke/replace the configured metadata credential at rest and re-run manual `codespaces_live` dispatch to activate a fresh generation with the updated credential.

This remains a local unpushed candidate awaiting independent exact-SHA review; no push, merge, rebuild, relay deployment, webhook creation, or production Live dispatch performed. Hosted `workerd` runtime and rebuilt Codespace / physical device validations remain pending.


## Hosted workerd blocker fix & unresolved Copilot thread evidence (follow-up to 3fa913e1)

Published PR #26 candidate `62065a8bc85ddc9d497fc7a2c8b6b4dd42bee73b` (replayed with identical trees to `3fa913e105f68a209a0b569a83d0e03271b810fd` after updating commit `29f7d56b` / `30021193` identity to `im-tnyx`) passed `Expo mobile checks` (`50496982926`: `686` PASS / `0` FAIL / `9` SKIP, `1027/1027` Account Data, `F1` PASS, Android/iOS bundles exported), `Commit attribution fixture tests` (`50496982933`: `501`+`48` PASS), `Governance checker fixtures` (`50496982934`), and App `5032971` `Commit attribution guard` (`155812029674`), while `Preview relay runtime checks` (`50496982930`, job `155811735851`) failed 1/13:

- **Root cause & fix (`tests/preview-relay/workerd.test.mjs:563-597`):**
  The 13th test (`actual workerd verifies control-client reservation, merged-PR revocation and relay stop fence`) called an undefined `runtime()` helper instead of `setup(t)` and bypassed `acceptWire` / `waitEvent`. Updated the test to accept `t`, use `setup(t)` (preserving `t.after` disposal and `outboundAttempts === 0`), connect with `acceptWire(mf, res.admission)`, and assert clean `code: 1008` / `wasClean: true` / `WebSocket.CLOSED` alongside `reserveRelayAdmission`, `res.revision === 1`, merged-PR `revoke` hint, and `fenceRelayStop` `{ fenced: true, revision: 3, state: 'idle' }`.

- **Unresolved Copilot review threads evidence map (do not resolve without owner authorization):**
  1. `4973484346` (`isResolved: false`, `.github/workflows/mobile.yml:16` — Expo identity fixture coupling): Fixed in `1a08ce82b3a0dbaffd701e69cc22ed282a7544dc` and `8d0b6adfc3a1be39c685aeda1d4d7089ec50382b`; verified by `tests/preview/build-preview-summary.test.mjs`, `codespace-expo.test.mjs`, `expo-go-preview.test.mjs`, `main-card.test.mjs`, `self-healing.test.mjs`, `draft-eas-update.test.mjs`, `mobile-qa-identity.test.mjs`, and `mobile-qa-native.test.mjs`.
  2. `4973484371` (`isResolved: false`, `active-preview-session.mjs` — `INTERRUPTED_REFRESH_RECOVERED` message parity): Fixed in `1a08ce82b3a0dbaffd701e69cc22ed282a7544dc`; verified by `tests/preview/ssh-login-context.test.mjs` (`controller recovery output survives the login result parser`).
  3. `4987952542` (`isResolved: false`, `scripts/codespaces/restricted-preview.c:184` — atomic root attestation publish): Fixed in `7cfc3fa521c85fd447bb894deff0f7f461f06005`; verified by `tests/preview/restricted-preview.test.mjs:431` (`atomic attestation publication never exposes partial JSON, preserves no-replacement, and cleans staging`).
  4. `4987952574` (`isResolved: false`, `tests/preview/restricted-preview.test.mjs:22` — explicit skip when non-Linux or non-UID-1000): Fixed in `7cfc3fa521c85fd447bb894deff0f7f461f06005` (`t.skip(...)`).
  5. `4987952594` (`isResolved: false`, `tests/preview/restricted-preview.test.mjs:187` — explicit skip when candidate ports occupied): Fixed in `7cfc3fa521c85fd447bb894deff0f7f461f06005` (`t.skip(...)`).
  *(Thread `4987952552` for the 100-char slug limit was also fixed in `7cfc3fa5` and is already `isResolved: true`.)*

## Local PR #26 rollback and base-retarget candidate (2026-12-19 UTC)

Owner-authorized implementation on existing PR #26 only. Coordinating owner: repository owner; implementation writer: Codex. Baseline published HEAD `82e09fda7dc638459ff414a40295a6c15151fe1c`; base `328586169dee2ea37a8a074dfae9861e7c614ba3`. PR #47 and its checkout remain untouched. This candidate is local and requires independent Antigravity review before any push.

Scope: `event-relay/protocol.mjs`, `receiver.mjs`, `relay.mjs`, their focused preview tests, `tests/preview-relay/workerd.test.mjs`, and this brief. Previously seen SHA values are now reconciliation hints, including repeated rollbacks and duplicate deliveries. The trusted controller still reselects current GitHub PR metadata and makes unchanged state idempotent. A signed, exact-repository/PR `pull_request.edited` main-to-other-base event durably advances the relay generation and sends terminal `base-retarget` to the receiver. Pending admission is revoked too. A retarget-back or stale synchronize cannot rearm it; a new manual activation is required. No new polling, wake, queue, service, credential path, source admission relaxation, workflow, or Stop change.

Focused synthetic relay/receiver tests: 38 PASS, 0 FAIL, 0 SKIP. Prior disposable pinned Miniflare 5.20261207.1 actual workerd integration: 14 PASS, 0 FAIL, 0 SKIP, including rollback through the controller and terminal base-retarget. TypeScript and syntax checks passed. Initial complete preview suite without Expo identity had 663 PASS, 28 FAIL, 9 SKIP; with synthetic Expo identity and borrowed older root dependencies, 682 PASS, 10 FAIL, 9 SKIP. The remaining observed failures included a mismatched `expo-notifications` version (`58.1.11` installed versus `58.1.12` pinned), absent Java/keytool, and native artifact checks. A fresh isolated lockfile install and full-suite rerun are pending after the temporary worktree was recreated; do not treat the earlier full-suite failures as resolved. Attribution fixture checks passed 501/501 and integrity fixture checks passed 48/48; rerun if the candidate tree changes. Hosted exact-head CI and physical Live acceptance remain pending. Issue #7 and Project #3 remain Blocked.

Final local validation after isolated `npm ci --ignore-scripts` against the exact lockfile: full preview suite with synthetic public Expo identity had 686 PASS, 6 FAIL, 9 SKIP. With a sanitized credential-free process environment, 689 PASS, 3 FAIL, 9 SKIP. Two remaining failures require absent local Java/keytool. The third is the unrelated native npm shell fixture: this Codespace's `/etc/bash.bashrc` reads unset `PS1` under the fixture's `bash -u`; standalone reproduction confirmed the same error. No native QA code or pin was changed. The focused relay/receiver suite passed 38/38, pinned disposable real workerd passed 14/14, TypeScript and changed JavaScript syntax passed, attribution fixture passed 501/501, integrity fixture passed 48/48, and committed diff whitespace check passed. These are local synthetic results, not hosted CI or actual device/Live evidence. No push, deployment, provider wake, Live/Stop dispatch or merge occurred.


## Copilot review 6425300261 remediation candidate (2026-12-19 UTC)

Follow-up local candidate on top of published PR #26 HEAD `32dea47b228ea9b2d28dbdde8cc03d7482fce52b` (base `328586169dee2ea37a8a074dfae9861e7c614ba3`). Remediates all seven actionable findings from Copilot review `6425300261`:

1. **`4989102264` (No-Wake):** Added `requireAvailableCodespace()` in `.github/scripts/codespaces/activate-pr-preview-event.mjs` requiring `metadata.state === 'Available'` (rejecting `Shutdown`, missing, or malformed states) before admission reservation and SSH activation. Inherent provider race between final `GET /user/codespaces/<name>` and OpenSSH connect remains documented; no auto-wake on refresh.
2. **`4989102291` (SSH quoting):** Added `posixQuote()` in `.github/scripts/codespaces/activate-pr-preview-event.mjs` and single-quoted the multiline `SSH_DEMUX` program passed through `gh codespace ssh` so OpenSSH remote-shell joining preserves the complete Python program. Regression test executes the joined command through `/bin/sh -c`.
3. **`4989102309` (Controller PID reuse):** Added `CONTROLLER_PIDFD_TERM` / `sendControllerPidfdTerm()` in `.github/scripts/codespaces/active-preview-session.mjs` opening Linux `pidfd_open()` before validating `/proc/<pid>` UID, start ticks, process group, and session, and signalling via `pidfd_send_signal()`. Tested against mismatched ticks, verified session leader, and already-exited PID.
4. **`4989102336` (Relay response buffering):** Replaced `response.text()` in `.github/scripts/codespaces/event-relay/control-client.mjs` with streaming `readBoundedText()` enforcing `MAX_RESPONSE` (4096 bytes) on both declared `Content-Length` and streamed chunks, cancelling oversized/stalled bodies cleanly (checking `didAbort` before `{ done: true }` so stalled stream aborts throw `RELAY_TIMEOUT` reliably). `fenceRelayStop()` absorbs failures so unconditional API-only Codespace Stop always proceeds.
5. **`4989102351` (Cross-UID command custody):** Updated `COMMAND_CUSTODY` in `.github/scripts/codespaces/preflight-pr-codespaces-preview.mjs` to capture `child_ticks` alongside `pidfd_open(child.pid)` and route `PermissionError` (`EPERM` when child drops to `tkpreview`) through the existing root-installed `/usr/local/libexec/tk-money-preview/restricted-preview signal <child_pid> SIGTERM` with `[[child_pid, child_ticks]]` stdin while preserving the `ECHILD` settlement barrier.
6. **`4989102376` (Cross-UID Metro signalling):** Updated `signalEventMetroGroup()` in `scripts/codespaces/start-codespace-expo.mjs` to accept `useRestricted = streamed` and select `RESTRICTED_LAUNCHER signal <pid> SIGTERM` in streamed event mode, matching `signalMetroGroup()`.
7. **`4989102394` (Kernel start ticks):** Added `start_ticks()` in `scripts/codespaces/signal-owned-metro.py` accepting full 64-bit unsigned kernel ticks (`1..18446744073709551615`, rejecting leading zeros/malformed values) while keeping `positive()` PID/group bounds at `1..2147483647`.

Local unpushed candidate pending independent Antigravity review; no push, merge, bypass, thread resolution, rebuild, relay deployment, webhook creation, or Live/Stop dispatch performed.

## Final bounded P1/P2 remediation candidate (2026-12-20 UTC)

Owner scope: existing PR #26 only; published parent `484a4c22a3b3e33f59e02871054e0dd802bf1dba`, main `328586169dee2ea37a8a074dfae9861e7c614ba3`. Coordinating owner: repository owner; implementation writer: Codex. PR #47's local checkout remains `060e28dddd9eb1a239b3913653719030b0368907`; its remote branch independently advanced to `5091676f0f3fbfda3024c6bbceb951a2f7e49b91`. Neither was modified. Allowed correction paths: `.devcontainer/Dockerfile`, `.devcontainer/ssh-pre-shell.conf`, `scripts/codespaces/restricted-preview.c`, `.github/scripts/codespaces/event-relay/protocol.mjs`, their focused preview/workerd tests, `docs/EXPO-PREVIEW.md`, and this brief. No workflow, source allowlist, native QA, Expo project/account, OTA, Projects Card or Stop change.

**P1 SSH pre-shell provenance remains BLOCKED for production.** The image candidate installs root-owned `PermitUserRC no` and `PermitUserEnvironment no`, rejects a preexisting `Match` block in its base sshd config, and appends the first `Match User node` RC denial. Synthetic OpenSSH `sshd -T` with a disposable generated host key confirms those options, including resistance to a *later* matching `PermitUserRC yes`. This does not prove the provider-managed `gh codespace ssh` daemon uses the image config. The current Codespace has no installed trusted shell or host keys for an effective `sshd -T` query. The pinned SSH feature's install script changes main sshd config and starts `/etc/init.d/ssh` but cannot attest provider-selected daemon, config, authorized-key forced commands, system SSH rc, PAM, or a prior provider `Match` block. No real activation frame or credential was sent. Before any production activation, a trusted provider-side inspection must identify the actual sshd executable/argv/config and effective `sshd -T -C user=node`, show root-owned non-writable config and ancestors, `PermitUserRC no`, `PermitUserEnvironment no`, safe authorized-key source/options and forced-command handling, and safe system SSH rc/PAM. A disposable full SSH sentinel-frame test is still required; the config-only synthetic test is not an interception proof. Do not treat image presence as startup provenance.

**P1 Expo credential risk remains an owner decision.** Installed locked Expo 58.1.4 / CLI 58.1.26 source: `UserSettings.js` chooses `EXPO_TOKEN` or a session in Expo HOME; `whoami` resolves current user; `AsyncWsTunnel.js` obtains an account-owned signed tunnel URL; `codesigning.js` obtains/caches a development certificate/private key and signs manifests in the Expo process. Expo documents account-limited reusable personal tokens, not a proven single-project ephemeral CLI credential ([programmatic access](https://docs.expo.dev/accounts/programmatic-access/)); Expo Go requires matching CLI and device accounts ([sign-in guidance](https://docs.expo.dev/troubleshooting/expo-go-sign-in-required/)). The restricted production launcher now uses a dedicated install scratch HOME/Landlock path, separate from the runtime Expo HOME, so npm lifecycle scripts are denied that HOME by the candidate policy. Actual production-mode Landlock execution is pending. `whoami` and Metro still share the authenticated restricted UID/process with PR-controlled Metro/server-route execution. No supported way to isolate that account/session from the same process while retaining standard CLI signing and tunnel has been proven. Existing `node` login is unchanged; no credential copy, token or migration occurred. Owner must decide whether to accept this precisely scoped Expo-session exposure for preview-only operation, or separately authorize a different authentication architecture. GitHub/Codespaces and controller credentials remain a non-waivable boundary.

**P2 base retarget corrected locally.** `protocol.mjs` now validates terminal destination bases using Git branch syntax independent of the stricter Live source grammar. Signed selected-PR main-to-`release+qa`, `feature@team`, `release=qa`, `release;qa` and a Unicode Git base revoke pending and active generations. Source admission still rejects `release+qa`. Malformed bases, foreign PRs and invalid signatures do not change state; retarget-back and stale synchronize cannot rearm. Existing receiver test aborts in-flight rollback on terminal base-retarget. Pinned workerd integration now uses a plus-containing base. No polling, automatic wake, queue or source admission change.

**P2-COV-01 actual privileged execution remains BLOCKED.** Current dedicated production Codespace has `sudo` but no Docker/Podman socket or disposable VM; unprivileged user namespaces are disabled and `tkpreview`/production launcher are absent pending rebuild. Creating users, installing setuid binaries or changing this Codespace is prohibited. The new source-policy test and existing skipped cross-UID test are not production-binary execution evidence. Proposed separately authorized disposable hosted Linux job: read-only checkout without persisted credentials/secrets; create test-only `node` and `tkpreview` users on the ephemeral runner; compile and install the *production* setuid launcher and root-owned signal helper from this exact candidate; use synthetic stub npm/Expo commands and empty HOME; assert wrong PID/ticks/group/session denial, valid pidfd TERM, actual `COMMAND_CUSTODY` timeout and ECHILD settlement, lock release only after settlement, uncooperative fail-closed custody, streamed Metro TERM through private unlinked FD, and production-mode Landlock/attestation. Record sanitized commands/results and destroy runner. Workflow change and execution require separate owner authorization; no fixture-mode binary or UID monkeypatch may substitute.

Documentation now separates relay-disabled manual Live from separately provisioned relay-enabled automatic selected-PR refresh; it records provider wake race, at-most-attempt delivery and unaccepted Expo risk. Production relay stays disabled. Full validation and local candidate SHA are recorded at handoff below after tests; Issue #7 and Project #3 remain Blocked, Project live read/write PENDING_SYNC. No push, rebuild, credential provision, deployment, webhook, Live/Stop dispatch, thread resolution, merge or bypass.

Validation on the isolated candidate worktree before commit: focused relay/receiver/SSH/restricted launcher tests **48 PASS, 0 FAIL, 9 SKIP** (57 total); real pinned workerd integration **14 PASS, 0 FAIL, 0 SKIP**; complete preview suite **698 PASS, 3 FAIL, 10 SKIP** (711 total). The three local failures reproduce independently: two synthetic native QA tests cannot find Java/keytool, and the native npm preparation test fails in this Codespace's `/etc/bash.bashrc` because `PS1` is unset. These do not establish a candidate code defect, but the full local suite is not green. The 10 skipped cases include cross-UID/privileged runtime coverage and must not be presented as execution proof. TypeScript, `expo install --check`, C `-Wall -Wextra -Werror` syntax, Android and iOS Expo exports, attribution fixtures **501/501**, integrity fixtures **48/48**, and `git diff --check` passed. No actual privileged production-mode launcher fixture or SSH sentinel-frame test was run; both remain blocked pending a separately authorized disposable host or provider-side verification. Exact local candidate commit SHA will be reported at handoff after committing this brief; remote PR #26 remains unchanged.

## Bounded SSH configuration correction after independent review (2026-12-20 UTC)

Owner-authorized continuation of local `b617f7767860496d249c9fac19ae09d02c7d559e`; published PR #26 and main remain `484a4c22a3b3e33f59e02871054e0dd802bf1dba` and `328586169dee2ea37a8a074dfae9861e7c614ba3`. Independent Antigravity verdict was BLOCKED on the Dockerfile negated-grep, missing-config and Feature-order defects. No new PR, remote push, production rebuild or privileged host change is authorized. Coordinating owner: repository owner; implementation writer: Codex; independent candidate re-review pending.

The pinned `ghcr.io/devcontainers/features/sshd:1.1.0` is installed **after** the Dockerfile. The earlier Dockerfile write could create an incomplete `/etc/ssh/sshd_config` before OpenSSH installation, and `! grep` succeeds on missing or unreadable input. The correction keeps the supported SSH feature and adds the local `preview-ssh-guard` Feature with `installsAfter` on sshd. Its root build-time installer checks a preexisting readable regular `sshd_config`, first-position exact Include, every included `.conf` for earlier/conflicting directives or Match, absence of preexisting main Match, root-owned non-writable configuration/executable paths and ancestors, and absent or root-owned non-writable system SSH rc. It atomically installs the first included policy, appends `Match User node` with `PermitUserRC no`, then checks the actual image `sshd -T -f ... -C user=node,host=localhost,addr=127.0.0.1` for both RC and environment denial. Any discrepancy fails the image build. Synthetic tests use a disposable host key and copied sshd binary, plus missing/unreadable config, conflicting directive, Include ordering, included Match, earlier include, unsafe system rc and unsafe trusted shell negatives. This still does **not** prove the provider-selected daemon/config, authorized-key options, forced command, PAM/system hook or actual framed-stdin interception. A real provider-side inspection and disposable sentinel-frame run remain activation blockers.

`INSTALL_SCRATCH` moved to sibling `/var/lib/tk-money-preview/install-runtime` outside Metro's `/var/lib/tk-money-preview/runtime`. The production launcher sets npm HOME, TMPDIR and cache to that sibling, applies Landlock with only managed checkout plus install scratch writable, drops to `tkpreview` and closes descriptors above stderr before `npm ci`. Absolute paths and symlinks targeting Expo HOME or Metro runtime should be denied by that policy; production-mode proof is still pending. `npm ci` lifecycle scripts retain write access to `PREVIEW_ROOT`, so they can persistently affect dependencies later processed by authenticated Expo. The authenticated Expo CLI/Metro process retains session or token access; neither persistent source/dependency tampering nor same-process Expo credential exposure is claimed eliminated. Owner must decide whether to accept both preview-only residual risks, or authorize a different supported architecture. Do not grant Expo authentication to the restricted worker before that decision.

Disposable fixture proposal requiring separate owner authorization: use a fresh `ubuntu-24.04` GitHub-hosted runner (or equivalently disposable VM) with job `permissions: {}` and checkout of the exact reviewed SHA using `persist-credentials: false`; provide **no** repository/Expo/Cloudflare/Codespaces secrets. Create disposable `node` and `tkpreview` UIDs, root-owned `/var/lib/tk-money-preview/{checkout,runtime,install-runtime}`, `/run/tk-money-preview` and empty Expo HOME. Compile `scripts/codespaces/restricted-preview.c` without `TK_PREVIEW_FIXTURE`, install root:root mode 4755, and install exact `signal-owned-metro.py` root:root mode 0755. Supply synthetic fixed-path `/usr/local/bin/npm` and checkout `node_modules/.bin/expo` stubs in the disposable image only. From the `node` account run `restricted-preview install/whoami/metro` with synthetic project identifiers; use probe stubs to attempt absolute and symlink reads of Expo HOME, Metro scratch, provider-like private files, inherited descriptor 3 and privileged sockets; assert denial, unchanged UID/GID/capabilities, no privilege escalation and expected writable install checkout. Inspect root-owned attestation and pidfd-bound signal helper with live disposable `tkpreview` process groups: wrong PID, start ticks, group and session must fail; valid TERM must settle; force actual `COMMAND_CUSTODY` PermissionError fallback and timeout, cooperative descendant ECHILD settlement and lock release, uncooperative descendant fail-closed lock retention, and event-mode streamed TERM via an unlinked private stdin FD. Separately start a loopback-only `sshd` using disposable host/client keys, a disposable user HOME and synthetic framed sentinel, then assert writable user rc/key environment cannot see sentinel while the trusted shell receives the frame. Capture only sanitized exit codes/assertions. Tear down the runner. The existing Codespace cannot host this fixture: `unprivileged_userns_clone=1` yet `unshare -Ur true` returns `Operation not permitted`, and there is no Docker/Podman socket; its users, setuid binaries and provider settings remain untouched. A hosted workflow or disposable VM execution needs separate owner approval.

Documentation distinguishes Worker `RELAY_ENABLED=false` from repository `vars.TK_MONEY_PREVIEW_RELAY_ENABLED`; both must be enabled in a separately approved deployment. Relay remains disabled. Review-correction validation and exact local successor SHA will be reported after tests and commit; GitHub read-back: PR #26 open at published HEAD `484a4c22a3b3e33f59e02871054e0dd802bf1dba` targeting main `328586169dee2ea37a8a074dfae9861e7c614ba3`; Issue #7 open. Project #3 is retained Blocked with live field read-back PENDING_SYNC; no Project write was authorized.

Review-correction validation in `/tmp/tk-money-pr26-remediation` before successor commit: complete preview suite **722 tests, 709 PASS, 3 FAIL, 10 SKIP**. The three failures reproduce from unavailable Java/keytool (two native QA synthetic-key tests) and local `/etc/bash.bashrc` referencing unset `PS1` (native npm preparation); none was suppressed. Ten skips include actual cross-UID and privileged tests. Focused SSH/restricted/relay/receiver suite after the final assertions: **68 tests, 59 PASS, 0 FAIL, 9 SKIP**. Pinned disposable actual workerd integration **14/14 PASS**, TypeScript, Expo dependency compatibility, Android/iOS exports, C and Python/shell/JS syntax, attribution fixtures **501/501**, integrity fixtures **48/48**, and diff whitespace checks passed. `unshare -Ur true` failed `Operation not permitted` despite sysctl value `1`. No image rebuild, provider SSH sentinel, root-installed production binary, real Expo login or device test was performed. The independent Antigravity report body was not present in this workspace or attached files; the owner-supplied BLOCKED verdict and enumerated defects were the review input. Publication and merge remain blocked pending independent review of the successor candidate and the earlier production security decisions.

## Hosted security fixtures and Expo auth feasibility (2026-12-20 UTC)

Owner authorized hosted-only security fixtures within existing PR #26 using the existing `Expo mobile checks` (`validate`) job and `npm run preview:test`, with no workflow modifications, no existing Codespace modifications, no real credentials, and no push. Candidate builds directly on `2ce4fd5a63fdeab925e77076ce1bbd588dc18323` (published PR #26 HEAD `484a4c22a3b3e33f59e02871054e0dd802bf1dba`, main `328586169dee2ea37a8a074dfae9861e7c614ba3`). PR #47 local (`060e28dddd9eb1a239b3913653719030b0368907`) and remote (`5091676f0f3fbfda3024c6bbceb951a2f7e49b91`) remain preserved.

### Scope A — Hosted security fixtures (`tests/preview/hosted-security.test.mjs` + `tests/preview/hosted-security/`)
- Executed via existing `npm run preview:test` (`node --test tests/preview/*.test.mjs`) in `Expo mobile checks` (`validate`) — no `.github/workflows/*.yml` edit needed.
- Explicitly gated to `GITHUB_ACTIONS === 'true'`, `GITHUB_REPOSITORY === 'im-tnyx/TK-Money'`, `GITHUB_EVENT_NAME === 'pull_request'`, `GITHUB_HEAD_REF === 'fix/codespaces-ssh-login-context'`; skips locally with an explicit reason string; fails hard if hosted identity, secret-absence checks, or `docker` are missing.
- Archives exact `git archive HEAD` into a temp build context and runs an ephemeral container with `--rm --network none --pids-limit 128 --memory 1g`, synthetic keys/users/stub `npm`/`expo`, and zero credentials or external access.
- Covers: production-mode (non-`-DTK_PREVIEW_FIXTURE`) setuid-root `restricted-preview` binary (verifies `fixture identity invalid` absent and `trusted controller identity required` present), real `node` and `tkpreview` UIDs, Landlock `install-runtime` isolation (read/write denial of `/home/tkpreview/.expo`, `/var/lib/tk-money-preview/runtime`, symlinks, `/run/provider-env-sentinel`, `/run/tk-money-preview/controller-sentinel`, `/etc/tk-preview-escape`, inherited FD 9 closure), root-owned `/run/tk-money-preview/<pid>-<ticks>.json` attestation (owner `0`, mode non-`0o022`, `pid`, `startTicks`, `uid`, `port`, `root`, `bootId`), cross-UID `pidfd` signalling and wrong-PID/ticks/group/session rejection, `COMMAND_CUSTODY` `PermissionError` timeout fallback and adopted descendant `ECHILD` custody with `startup.lock` release check, streamed unlinked-FD `signalEventMetroGroup(..., true)`, and real loopback `sshd` configured by `configure.py` against planted `~node/.ssh/rc`, `~node/.bashrc`, and `authorized_keys` `environment=` with sentinel frame round-trip and `sshd -T` verification.
- Hosted execution is **NOT_RUN** until pushed and executed in GitHub Actions after independent review and separate owner push authorization. Existing Codespace remains unchanged; provider-managed SSH daemon provenance remains a separate post-rebuild gate.

### Scope B — Secure Expo authentication feasibility (installed `expo@58.1.4` / `@expo/cli@58.1.26`)
- Inspected installed `@expo/cli@58.1.26`: `api/user/UserSettings.js` reads `EXPO_TOKEN` or `getSettings().get('auth', null)` under `getExpoHomeDirectory()`; `start/server/AsyncWsTunnel.js` calls `createSignedTunnelUrl` via GraphQL using `getUserAsync`; `utils/codesigning.js` retrieves/caches development certificates/private keys and calls `signManifestString`; `start/server/BundlerDevServer.js` couples `AsyncWsTunnel` and `UrlCreator` in the same process as Metro and PR-controlled server routes.
- Storage comparison:
  - **GitHub Actions Secrets:** appropriate for isolated CI jobs (`publish_main_card`); does not isolate Metro from an injected token at runtime.
  - **Codespaces Secrets:** injected into Codespace env; vulnerable to same-UID env/proc inspection unless stripped and still exposed once passed to Metro.
  - **Root-owned credential file:** protects at rest from `node`, `tkpreview`, and `npm ci`; does not prevent runtime exposure inside the authenticated Expo/Metro process.
  - **Trusted credential broker:** cannot separate manifest signing and signed tunnel creation from Metro under supported SDK 58 CLI interfaces without replacing the CLI bundler/tunnel/signing architecture.
  - **Role-limited personal access tokens / robot users:** Expo documents reusable account/role-scoped tokens (`Limit access` on personal tokens; fixed account roles `Viewer`, `Developer`, `Release Manager`, `Admin`, `Runner` on robot users) — **no** single-project ephemeral CLI credential. Physical **iOS** Expo Go requires CLI and device accounts to match (`tnyx-23`), so a robot user cannot satisfy physical iPhone matching.
  - **Minimum permissions:** `Developer` is the standard role for build/dev write flows; whether `Viewer` suffices for `whoami`, `createSignedTunnelUrl`, and dev-cert retrieval for `tanik` is unverified and must be tested explicitly before relying on it.
- Runtime risk vectors requiring owner disposition:
  1. Same-process session/token exposure inside Metro / PR-controlled server routes.
  2. Persistent `npm ci` write access to `PREVIEW_ROOT` affecting later authenticated `whoami`/`metro` executions (`node_modules/.bin/expo`, `app.config.js`, `metro.config.js`).
- Encrypted storage at rest alone is **not** sufficient runtime isolation. Account `tnyx-23` (2FA enabled), project `tanik`, `node` login, and Expo Go Projects Card remain untouched; zero real credentials provisioned.

### Local validation record
- Focused suite, full preview suite, C syntax, Python/JS syntax, TypeScript, `expo install --check`, Android/iOS exports, attribution/integrity fixtures, and `git diff --check` are reported in the handoff message for this exact candidate commit.

## Hosted fixture attestation namespace correction (2026-12-20 UTC)

Published PR #26 HEAD `92ebd975043bec3b793d5222f5bee30cd49204d3`, main `328586169dee2ea37a8a074dfae9861e7c614ba3`. GitHub `Expo mobile checks` job [`156153610053`](https://github.com/im-tnyx/TK-Money/actions/runs/50606725902/job/156153610053) executed the mandatory Docker fixture and reported `FIXTURE_READY_TIMEOUT`; the other preview cases were 712 PASS, 1 FAIL, and workerd was 14/14 PASS. The wrapper suppressed successful driver stdout on Docker failure, so the log alone did not label the blocked readiness step. Exact published source establishes a deterministic first-Metro failure: `prepare_runtime()` placed `controller-sentinel` inside `/run/tk-money-preview`, while the production launcher's `cleanup_stale_attestations()` rejects every entry there that is not a canonical `<pid>-<startTicks>.json` or its staging name. The first `launch_metro(8081)` therefore exits before creating `metro-ready-8081`, and its five-second `await_file` reports the observed generic timeout. This is fixture namespace contamination; the production fail-closed attestation rule is retained.

The bounded correction moves synthetic controller state to root-owned `/run/tk-money-controller`, updates both installer denial probes, asserts the attestation directory is empty before Metro, and reports a fixed stage category plus immediate child-exit detection at readiness waits. Diagnostics contain no paths, command output, credential material or environment values. No production launcher, workflow, source admission, relay or Expo authentication changes. This successor remains local pending independent Antigravity exact-SHA review and separate push authorization. Hosted re-execution is required before claiming privileged fixture PASS; provider-managed SSH and actual Live/device acceptance remain separate blocked gates. PR #47 and production relay are untouched; Issue #7 remains open and Project #3 Blocked, with live Project read-back pending.

Local validation after a fresh `npm ci --ignore-scripts --no-audit --no-fund` in the isolated candidate worktree (Node 24.22.3): complete preview suite **723 total, 706 PASS, 6 FAIL, 11 SKIP**. The mandatory hosted fixture explicitly skipped locally; no local Docker runtime is installed. Two failures require absent Java/keytool; three APK signing-input fixtures reject the existing Codespace `GITHUB_TOKEN` by design; one unrelated native npm preparation shell fixture exits 1 in this Codespace. A credential-free focused rerun of signing-input plus workspace tests gave **17 PASS, 1 FAIL**, confirming the three APK failures disappear while the native npm fixture persists. No failing test was disabled. TypeScript, Expo dependency compatibility, C `-Wall -Wextra -Werror` syntax, Python/JS syntax, attribution fixtures **501/501**, integrity fixtures **48/48**, and `git diff --check` passed. Actual corrected Docker fixture execution, Expo exports on the new HEAD, protected integrity and physical device checks remain pending exact-head hosted validation and production approval. Independent review has not yet occurred.

### Independent P1 follow-up: second synthetic sentinel (2026-12-20 UTC)

Antigravity confirmed the original `controller-sentinel` diagnosis but found `install_boundary()` still wrote `fd-sentinel` into the same attestation-only `/run/tk-money-preview` directory. This would reproduce the first-Metro rejection even after the first correction. The new local successor places both synthetic controller and FD sentinels under root-owned `/run/tk-money-controller`; FD sentinel ownership is checked as root:root and mode exactly `0600`. The attestation namespace is asserted empty after setup, after install, and immediately before the first Metro launch; later phase checks admit only canonical root-owned, non-writable production attestation filenames. The focused contamination regression injects `fd-sentinel` between phases and requires rejection, then accepts a canonical record. The only remaining fixture references to `/run/tk-money-preview` are its directory creation, namespace checker and canonical record read. RuntimeError diagnostics now pass a strict bounded uppercase category check, with a fixed fallback; no arbitrary exception text is emitted. The production launcher and mandatory hosted enforcement remain unchanged. The hosted Docker correction remains NOT_RUN; fresh independent verification of the exact successor and separate owner push authorization are required.

Focused contamination regression: **1 PASS, 0 FAIL, 1 explicit hosted-only SKIP** locally. Python/JavaScript syntax and `git diff --check` PASS; integrity fixtures **48/48 PASS**. Attribution result and successor SHA are recorded in the handoff. Only the three identified Python bytecode artifacts generated during review were removed. No production Codespace or remote ref was changed.

## Option A root-controlled Expo token custody candidate (2026-12-20 UTC)

Owner approved local implementation on published PR #26 HEAD `d4327e61ca77ccb1e5cc020994d70d812391a895`, main `328586169dee2ea37a8a074dfae9861e7c614ba3`. Coordinating owner: repository owner; implementation writer: Codex. Scope: production restricted launcher, devcontainer directory setup, hosted synthetic fixture, Expo preview documentation and this brief. No workflow, Expo account/project, native QA, Projects Card, OTA, Stop or relay modification. PR #47 remains preserved.

The root-installed launcher now reads a fixed `/etc/tk-money-preview/expo-token` only for `whoami` and `metro`, validating root:root mode `0700` parent, root:root mode `0600` regular single-link file, bounded printable token, and stable file identity across read. It opens with no-follow and nonblocking flags, never takes a path or token from PR/controller arguments, and never prints the value. It clears inherited environment, applies existing Landlock/UID isolation, uses a dedicated empty runtime Expo HOME, and injects `EXPO_TOKEN` only into authenticated runtime before exec; install and signal never read it. An absent token blocks authenticated modes before any session fallback. The devcontainer creates the empty root directory and runtime HOME but does not provision a credential. Synthetic hosted fixture now covers missing, malformed, oversized, unreadable, wrong-owner/mode, symlink, parent-mode, old-session fallback, credential-free install, authenticated injection, token rejection, atomic rotation and recovery, plus the prior production-mode setuid/Landlock/pidfd/custody/SSH checks. Hosted execution on this unpushed successor is NOT_RUN; do not infer its pass from the earlier HEAD.

The owner selected conditional Expo-only residual risk: token and signing material enter standard authenticated Expo CLI/Metro and its runtime children. Npm lifecycle scripts can persistently modify the managed checkout later processed in that runtime; the current source-only admission and separated install HOME reduce other exposure but do not remove this residual. The existing CLI's token branch takes precedence over `~/.expo/state.json`; no full session is copied. Role sufficiency (Viewer, Runner, Developer maximum), account/project scope, actual signed tunnel/manifest and physical Android/iPhone compatibility remain post-rebuild real-account gates requiring separate authorization. Rotation requires Stop/settlement before atomic replacement because an already-running process can retain an old token; revocation and incident response are documented in `docs/EXPO-PREVIEW.md`. No real token, login, rebuild, Live activation, relay deployment, push or merge occurred. Issue #7 stays OPEN and Project #3 Blocked; Project field sync remains PENDING_SYNC.

Local validation on the unpushed successor worktree: focused launcher/hosted fixture tests **6 PASS, 0 FAIL, 10 SKIP**; the production Docker fixture is an explicit local SKIP and will be mandatory after an approved push. Complete preview suite **724 total, 707 PASS, 6 FAIL, 11 SKIP**; two local failures require unavailable Java/keytool, three native archive tests correctly reject this Codespace's injected `GITHUB_TOKEN`, and one unrelated native npm shell fixture exits 1. The same six local environmental failures were present before this token change; no failing check was suppressed. TypeScript, Expo dependency compatibility, production-mode C compile with the Dockerfile hardening flags, Python/JS syntax, attribution **501/501**, integrity fixtures **48/48**, and `git diff --check` PASS. A fresh hosted production-mode test is required; no real role, account, manifest, tunnel or device test has been run. Exact local successor SHA and independent review state are reported at handoff.
