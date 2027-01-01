# PR48 · Manual Android build environments and guarded preview maintenance

| Field | Value |
| --- | --- |
| Task phase | Blocked for merge. Implementation and review handoff in progress. |
| Objective | Reconcile the delivered PR47 tree with existing PR48, verify safe manual builds and determine each Expo Go Reset capability independently. |
| Task / assignment ID | PR48-20270101, existing [PR #48](https://github.com/im-tnyx/TK-Money/pull/48) |
| Planning / review agent | Codex, implementation self-review. Independent Code and Security review required separately. |
| Current implementation agent / coordinator | Codex PR48-20270101, sole writer and integrator for this assignment |
| Previous agent / handoff state | Previous session unknown. Owner-directed continuation on 2027-01-01 supersedes earlier writing assignments for this task. |
| Previous agent work | Manual build profiles, protected transport, Release measurement, Codespaces toolchain and Preview fixtures at `825bacafa110dc02245327c9cb685efca274acbc` |
| Current agent work | Integrated delivered PR47, scoped Contents Reset, isolated manual Android tooling, publisher lock maintenance and synthetic verification. |
| Pending work / next action | Check the published revision, both App checks, normal hosted jobs and current findings. Obtain independent Code and Security review, required acceptance and a fresh owner security decision. |
| Context / Development / Publication / Security | Context verified. Development checkpoint below. Publication and exact revision checks require live readback. Owner risk decision outstanding. No prior revision approval carries forward. |
| Approval evidence | Repository owner's direct instruction of 2027-01-01 authorizes bounded implementation, validation, documentation, normal synchronization, attributable commits, non-force push, PR and Project reconciliation. No main merge permission. |
| Branch / base SHA / observed HEAD | `infra/manual-mobile-build-environments` into main `7c7a3ec4f4b91b956acaf0b6b795d0ffaee31046`. Observed remote `825bacafa110dc02245327c9cb685efca274acbc` at 2027-01-01 09:54 UTC before publication. The PR API still showed the historical merge base. Branch and pull refs agreed on the remote head. |
| Last commit agent / SHA | Codex, verified implementation checkpoint `28abfd5137fa8e48cb8a70e93942fb567cd87776` before this brief. Use the live PR head and tree for the subsequent documentation commit. |
| PR / canonical tracker | Standalone [PR #48](https://github.com/im-tnyx/TK-Money/pull/48). One matching Development #3 item. No closing Issue. |
| Checkpoint publication sync | This brief precedes the authorized same-branch publication. The [live PR](https://github.com/im-tnyx/TK-Money/pull/48) records the subsequent publication, hosted results, current Project readback and any later corrections. |
| PR creation decision | Existing PR48 only. No additional delivery branch or PR. |
| Project status / metadata | Blocked. Approval pending for security and merge, evidence incomplete. Preserve all other fields. |
| Project sync | VERIFIED no-op on Status at 2027-01-01 07:51 and 09:55 UTC, Blocked to Blocked. One matching PR across 20 items. Required integrity failed at the original head. Recheck on publication. |

## Required context

Read [root instructions](../../../AGENTS.md), [routing](../../core/workflow.md), [review](../../../.github/REVIEW_GUIDE.md), [Project policy](../../../.github/PROJECTS.md), [attribution policy](../../../docs/commit-attribution-guard.md) and [Backup contract](../../../docs/architecture/LOCAL-BACKUP.md). Apply the [trust boundary](../../core/workflow.md#untrusted-input-and-authority-boundary). No PR48-specific committed task was found at the original head. The [prior Mobile QA handoff](mobile-qa-build.md) tracks other deliveries. Do not resume historical router assignments.

## Scope and decisions

- Allowed paths cover the manual mobile workflow, devcontainer and VS Code tasks, Codespaces and native scripts, existing account and Reset runtime adapters, related fixtures, operator and architecture documentation, this brief and router. Compatible maintenance of the separate EAS publisher manifest and lock is included. The app lock stays at the delivered SDK 58 baseline. Shared files have one writer.
- Preserve one financial owner, V13 and Cash invariants, five-second Hold, scoped storage, receipts, admission and recovery. No product activation, destructive work on retained data, new signing authority, credentials, dispatch, Project schema changes, PR31 work, release or bypass. Preserve [existing PRs](../../../.github/REVIEW_GUIDE.md#pre-pr-owner-confirmation).
- Acceptance criteria include exact source and artifact verification, isolated manual builds, standard QA by default, regression and SDK compatibility, per-operation capability evidence and honest device limits. Unsupported operations stay closed.

## Current checkpoint

| Agent / session | Contribution / completed work | State | Commit / evidence |
| --- | --- | --- | --- |
| Prior session unknown | Original manual infrastructure and earlier review corrections | Published | `825bacafa110dc02245327c9cb685efca274acbc` |
| Codex PR48-20270101 | Ordinary merge of main into the existing branch | Verified locally | `ed53d92b4438e5458ed558642ee3f23ec931c86d` |
| Codex PR48-20270101 | Scoped Go admission, selected V13 file and enrollment, no Complete path in Go | Android emulator evidence | `3563a48b5f0d50b5ba217a9700d836a1b1e7b77b` |
| Codex PR48-20270101 | SDK 58 standard Debug projection and protected Google profile | Local build and policy verification | `6212b8c`, `be67139`, `a45148e` |
| Codex PR48-20270101 | Supported transitive publisher updates, two stale pins removed | Signature and version checks | `53945c5` |
| Codex PR48-20270101 | Root-owned manual host, isolated worker, private Metro, operator guides | Image tested, private environment pending | `e3d5489`, `8dd1f67`, `7950134` |
| Codex PR48-20270101 | Require all six new named Reset cases and preserve the data bridge | Tested | `15712d305a03a1fb4ee987bbc945d30d95885ace`, tree `549e1045b803059b9acd3915e04df769ceaf5229` |
| Codex PR48-20270101 | Isolate the detached recovery fixture and require refusal while its port is occupied | Tested on identical implementation and test files | `28abfd5137fa8e48cb8a70e93942fb567cd87776` |

The only synchronization conflict was the detached SSH fixture. Kept main's patched WebSocket server and phase diagnostics, PR48's bounded readiness and exit checks and main's relocated flock interruption test. The 28 other PR blobs were unchanged at integration. All remaining paths initially matched delivered main.

## Runtime and build decisions

- [Reset admission](../../../docs/architecture/LOCAL-BACKUP.md#supported-reset-runtimes) uses the single financial owner. Android Go 58.0.7 reported a host-wide SQLite default. Require its scoped document URI and verify the actual SQLite main path. iOS 58.0.9 requires the native scoped default. Reject missing enrollment continuity or uncertain notification inventory. No Go notification cancellation or host clear.
- Contents Reset is **SUPPORTED_IMPLEMENTATION_DEVICE_ACCEPTANCE_PENDING**. Standard Go Complete Reset is **EXPO_GO_RESET_CAPABILITY_BLOCKED**. Go cannot prove the Backup Owner's credential and recovery inventory. No guessed absence, recovery downgrade or replacement Reset.
- Keep [standard QA](../../../docs/MOBILE-QA-BUILD.md) as the default. It binds the Debug manifest and contributor evidence. [Protected Google development](../../../docs/GOOGLE-DEV-MANUAL-BUILD.md) requires exact current main and separate independent Release evidence. [Codespaces](../../../docs/CODESPACES-ANDROID-BUILD.md) requires an independently provisioned worker mapping. No privilege grant, protected dispatch, retained signing or Backup activation.
- Preserve the [existing Projects card](../../../docs/EXPO-PREVIEW.md). Local loopback and exports are pre-merge evidence only. No branch publication to that card.

## Validation and review

| Criterion / check | Actual outcome | Tested revision / environment | Evidence or gap |
| --- | --- | --- | --- |
| Integration | PASS | `ed53d92` | 29 paths, whitespace clean and no unresolved files |
| Android Go DEV and minified non-DEV | PASS locally | `3563a48` on two disposable API 36 x86_64 AVDs | Cash and Bank, cancellation, five-second Hold, one receipt, identity and preference continuity, generation 0 to 1, secondary experience markers intact. Card and iOS pending. |
| Native Android QA | PASS locally | Same app source on an isolated dual-ABI standard build | Unsigned verification and separate single-use synthetic installation. Two receipts, generation 2. Mounted defaults and six groups, warm and cold verification. No protected key. |
| Dependencies and app suites | PASS | `8dd1f676cf1af81497b569af6cdd94bf197ec7bf` on Linux | 595 installed with scripts disabled, SDK and TypeScript, 1,443 data, 291 domain, 350 theme and 51 private host tests. Android inventory and BackupPresence passed. |
| Governance and attribution fixtures | PASS | `8dd1f67` | 131 governance, 501 attribution and 48 guard fixtures. Full docs scan passed. |
| Preview | PASS | `15712d3` under a Linux subreaper | 864 passed, 11 skipped, zero failed. Nine skipped synthetic cases passed separately. Two hosted-only contexts remain distinct. All 104 data files and six new named cases required. |
| Operator image and policy | PASS locally | Linux Node 24.22.3, npm 11.19.1, JDK 17 QA and 21 development | 263 focused policy tests, ShellCheck, actionlint, clean environment and private home checks. Real Codespace, protected provider and signing steps NOT_RUN. |
| Required App 5032971 checks | Local attribution PASS, integrity FAIL | Trusted main scripts over `15712d3` | Sole protected path is the existing mobile QA workflow. Require both hosted results on the live HEAD. No bypass. |
| Independent Code and Security review | NOT_RUN on the handoff revision | 14 historical unresolved threads at pre-publication readback | Reassess old and new findings against the latest revision. No self-approval or automatic resolution. |

The first Preview attempt flagged the six additions to the delivered 1,437 tests and an unreaped detached worker under a container with sleep as PID 1. Named TAP checks preserve the bridge and the existing SSH assertions pass under normal process reaping. Earlier code-specific results apply only where Git verifies unchanged inputs.

An additional pre-publication Linux run exposed a second fixture conflict. Detached recovery assumed an idle 8084 while the parallel self-healing tests bind that port. The fixture now selects an idle candidate, verifies that an actual loopback listener prevents recovery and leaves the pending bytes intact, then requires success after close. The production custody gate is unchanged. The corrected full run passed 864 tests with 11 skips and no failures. A focused rerun also passed with a separate listener occupying 8084 throughout. The direct data run passed 1,443 cases. Both standard and Expo Go exports completed for Android and iOS locally.

### Residual security decision

The app lock retains 11 unique advisory IDs, two High and nine Moderate. Both High runtime paths remain unverified. Parent version constraints prevent the required major updates within this SDK. The separate publisher moved from 84 to 74 unique IDs, including removal of its one Critical. Restoring the supported CLI dependency range adds one Moderate to this tooling scope that was already open in the app. Its npm package rollup rose from 15 to 18. Across both locks 94 unique IDs became 83, including 38 High, 31 Moderate and 14 Low. No forced or new unsupported override. A fresh revision-specific owner decision and independent security assessment remain required. Keep any private findings and the local registers out of GitHub.

## Handoff

Owner-directed [transfer](../../core/workflow.md#transfer-acceptance-evidence) from the prior unknown session. Preserve the restored PR48 checkout, PR47 workspace, local main, earlier evidence and all retained AVDs. The implementation writer works only in the isolated clone. Consult the owner's private CI, Project and Hindi handoff receipts. The live PR revision and readbacks supersede this pre-publication snapshot.

Handoff is **BLOCKED** under [check mapping](../../core/workflow.md#status-and-required-check-mapping). The owner and independent reviewers must reconcile protected-path policy and open findings, assess residual risk and record remaining device acceptance. The administrative account does not provide technical role separation. No protection changes or bypass. Follow [pre-merge confirmation](../../../.github/REVIEW_GUIDE.md#pre-merge-owner-confirmation) and [post-merge synchronization](../../../.github/POST-MERGE-SYNC.md) only with separate authority for delivery.
