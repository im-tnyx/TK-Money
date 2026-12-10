# Account agent continuation tracker

This is the compact live resume index for TK-Money Account work on Draft PR #31, not a separate product specification or permission to activate or merge. Root [AGENTS.md](../AGENTS.md) remains authoritative. Detailed evidence stays in the linked task briefs. Do not rely on chat context, an old agent's memory, or an unchecked checkbox.

## Resume checkpoint (2026-12-11 IST)

| Field | Value |
| --- | --- |
| Repository / branch | im-tnyx/TK-Money / `feat/finance-domain-foundation` |
| PR / tracking | [Draft #31](https://github.com/im-tnyx/TK-Money/pull/31) / [Issue #9](https://github.com/im-tnyx/TK-Money/issues/9) (open) |
| Coordinator / implementation owner | Repository owner / ChatGPT for evidence integration; Codex completed APK-only emulator execution and handed back evidence; owner physical operator |
| Last tested implementation SHA | `2e78a3b6b6f50d1455453c128654658d69264788` (1951/1951 CI, universal debug APK, x86_64 pre-commit external interruption/recovery aggregate PASS; physical same-source interruption pending) |
| Last observed main | `6c855788e280bc59ebf131509cd1788fc3393d8c` |
| Current active slice | C8d.3c pre-commit native process interruption, [active brief](tasks/2026-12-11-account-native-process-interruption.md) |
| Current product state | V3 Cash/Bank synthetic selection; V10 unselected; production storage blocked |
| Last completed evidence | C8d.3c x86_64 emulator readiness, external termination PID 22982, new PID 25329 and aggregate recovery PASS; [receipt](tasks/2026-12-11-account-native-process-interruption.md#c8d3c-hosted-build-and-emulator-checkpoint-2026-12-11-ist). C8d.3b physical safety/restart owner report at 81872aa remains separate. |
| Next safe action | Owner verifies same universal APK 2e78a3b on fresh physical Android sandbox: arm once, verify ready/uncommitted and disabled actions, Force Stop exact app, relaunch and inspect once. Record model/OS/ABI, local hash and captures. Do not rerun on emulator. Then review separate post-commit and unresolved native fault scope; no activation. |
| Project #3 | PENDING_SYNC: intended Blocked for native activation, direct item access unavailable; no metadata mutation. Observed 2026-12-10T18:11:35.043Z |
| Approval | Owner explicitly selected C8d.3c Native Process Interruption on 2026-12-11; isolated pre-commit fixture authorized. No production, provider activation, merge, protection change, or retained-file fault. |

## Mandatory resume and handoff protocol

1. When asked to continue Account work ("go next account", "next", agent handoff), read root AGENTS, [current pointer](current.md), this tracker, and the active slice brief before editing. Re-read remote branch/PR head, main, relevant rulesets/checks, canonical Issue and Project item when available. Inspect actual changed paths since the recorded tested SHA; do not assume tests passed at a new head. For local work also verify clean worktree and active runner; for remote-only work document those limits.
2. Take only the first incomplete, unblocked, owner-authorized action in the queue. Read the active brief's allowed write paths, existing implementation, acceptance and dependencies. Coordinate ownership and any shared files. If another writer has moved HEAD, reconcile before writing. Never overwrite unrelated work or take a parallel slice without recorded assignment. A later milestone remains planning, not authorization.
3. Record source SHA, scope, owner, checks with links and exact environment, device observations, expected/actual result, remaining blockers and next action before publishing/handoff. Keep verified facts separate from owner reports, injected faults, physical tests, and planned work. Append historical evidence in briefs; update this short resume checkpoint and status rows rather than creating multiple competing trackers. The checkpoint records the last observed parent/tested SHA; the published commit's own SHA is obtained from Git, never invented or self-referenced.
4. At each transition (start, blocked, review, completion), synchronize canonical Issue/Project fields only within authorized scope. If unavailable, keep PENDING_SYNC; do not create duplicate cards. Verify scoped tree/diff, expected HEAD and post-publication state. Preserve redacted synthetic evidence; no credentials, absolute device identifiers, real financial data or APKs in Git.
5. Stop at explicit approval gates; a passing CI, a "go next" continuation, or an updated tracker cannot waive activation, destructive action, protected-path disposition, independent review, merge or production authorization. No V3 fallback, live hot-switch, reset, force push or silent skipped tests.

## Sequential queue

Status terms: DONE (only the named scope), IN PROGRESS, READY (authorized implementation), PENDING (planned / prerequisites incomplete), BLOCKED. GitHub Project status is separate.

| ID | Scope | State / acceptance | Next dependency / owner |
| --- | --- | --- | --- |
| C8a-C8c4 | Domain, isolated migrations, recovery and four integrated screen hosts | DONE for implementation + host/automated evidence; device not implied | [Native integration brief](tasks/2026-12-10-account-native-integration.md) |
| C8d.2b2 | Canonical native ownership, V3 retirement contract, inactive V10 | DONE implementation; process and device gates remain | Keep existing provider selection |
| C8d.3a | Corrected isolated Android fixture | DONE for named fixture: 1943 CI tests, build and two owner-device PASS results at `3deea22`; old failure cause unknown | [Reservation brief](tasks/2026-12-10-account-diagnostic-reservation.md) |
| C8d.3b | Dual-ABI offline diagnostic APK | IN PROGRESS for evidence completeness; implementation, CI/build, x86_64 emulator and physical Android fixture/restart (owner report) PASS; physical ABI/hash/metadata and captures pending | [Physical receipt](tasks/2026-12-10-account-diagnostic-dual-abi.md#c8d3b-physical-android-owner-checkpoint-2026-12-11-ist); no fresh rerun; preserve sandboxes |
| C8d.3c | Actual native fault/process interruption harness | IN PROGRESS; pre-commit implementation, 1951 CI tests, build, x86_64 actual interruption and aggregate recovery PASS; physical same-source test pending; post-commit/native close/response faults open | [Receipt](tasks/2026-12-11-account-native-process-interruption.md#c8d3c-hosted-build-and-emulator-checkpoint-2026-12-11-ist); owner physical test next; no fresh rerun |
| C8d.3d | iPhone disposable native diagnostic | PENDING; exact reviewed source, signed physical device build and observed results | Mac/signing availability and owner operator |
| C8d.3e | Retained V3 baseline | PENDING; exact served SHA and Android/iPhone 11 cases each, model/OS/Expo Go/time, no reset | [Device checklist](../docs/architecture/ACCOUNT-NATIVE-DEVICE-CHECKLISTS.md), owner/operator |
| C8d.4 | Pre-activation gate review | BLOCKED; native faults, baseline, identity/collision, dependency and Integrity Guard disposition, independent review | Separate review and explicit owner approval before provider change |
| C8d.5 | Guarded V10 synthetic selection | BLOCKED; verified V3 retirement and full new process; exactly one V10 owner, no V3 fallback; adjacent upgrade of retained synthetic file | Separate action-specific authorization after C8d.4 |
| C8d.6 | Retained V10 integrated acceptance | PENDING; Android/iPhone 15 cases each, all six groups, offline persistence, balances, recovery, themes | After approved selection; stop on mismatch |
| C8e | Independent integration/delivery review | PENDING; exact reviewed SHA and disposition of open findings | C8d.6; separate delivery approval |
| C2 | Production storage/security | BLOCKED; encryption/key lifecycle, identity, backup/restore/privacy and production approval are independent | Do not infer production readiness from diagnostic or synthetic V10 |
| Delivery | Dependency-based PR split and squash merges | PENDING proposal; audit ownership/order and shared migrations before deciding branch count | Separate owner authorization; no branch split/merge now |

## Key evidence / blockers

- C8d.3c [Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48626470912) 1951/1951 PASS, [universal APK](https://github.com/im-tnyx/TK-Money/actions/runs/48627454192) PASS, Codex emulator external pre-commit termination and aggregate recovery PASS. Physical and iOS pending; no independent per-field database read. SQLAction/R8 and ACCESS_LOCAL_NETWORK review findings persist. [Detailed receipt](tasks/2026-12-11-account-native-process-interruption.md#c8d3c-hosted-build-and-emulator-checkpoint-2026-12-11-ist).

- C8d.3b exact-source [CI](https://github.com/im-tnyx/TK-Money/actions/runs/48613737597) and [universal build](https://github.com/im-tnyx/TK-Money/actions/runs/48615252064) PASS; [emulator receipt](tasks/2026-12-10-account-diagnostic-dual-abi.md#c8d3b-hosted-build-and-emulator-checkpoint-2026-12-11-ist) records Codex handoff, checksum match, x86_64 native library load, fixture and restart results. Physical Android safety and restart now owner-reported PASS; exact local hash/runtime ABI and metadata still pending. Release R8 SQLAction warning and ACCESS_LOCAL_NETWORK permission necessity are unresolved review findings; debug PASS is not production clearance.

- [Exact C8d.3a CI](https://github.com/im-tnyx/TK-Money/actions/runs/48604298303) 1943/1943 PASS, [APK build](https://github.com/im-tnyx/TK-Money/actions/runs/48608181533) PASS; [reservation brief](tasks/2026-12-10-account-diagnostic-reservation.md) holds artifact, hash, app ID, test observations and limits. APK SHA and source SHA are different values. Old and new diagnostic apps and retained Expo Go sandbox must stay untouched.
- App 5032971 integrity check failed at tested source; attribution passed. Active rulesets 28285552 and 28328823. Protected workflows and root AGENTS require independent exact-head review/disposition; never bypass or claim success from Mobile CI. Existing project and advisory/identity blockers stay open. Project status cannot be verified through available connector.
- Production remains blocked. Earlier safety fixture does not prove actual response loss, failed close or mid-transaction process death. C8d.3c separately demonstrates the named pre-commit interruption on x86_64 emulator only, not physical/iOS or production acceptance; post-commit and actual native response/close faults remain open. Device-specific V3 rows stay NOT RUN until individually evidenced. No claim of confirmed original Android failure root cause.

## Required context for current task

For C8d.3c read [active interruption brief](tasks/2026-12-11-account-native-process-interruption.md), its fixed scratch fixture and data/preview tests; do not infer actual fault acceptance from the older Account restart PASS.

Read [reservation brief](tasks/2026-12-10-account-diagnostic-reservation.md), [native integration architecture](../docs/architecture/ACCOUNT-NATIVE-INTEGRATION.md), [device checklist](../docs/architecture/ACCOUNT-NATIVE-DEVICE-CHECKLISTS.md), [Project guide](../.github/PROJECTS.md), [guard guide](../docs/commit-attribution-guard.md), then current slice source and tests. For C8d.3b inspect [diagnostic workflow](../.github/workflows/storage-diagnostic-apk.yml) and [isolated prep](../scripts/native/prepare-storage-diagnostic.mjs). Subsequent slice briefs follow [TEMPLATE.md](tasks/TEMPLATE.md).
