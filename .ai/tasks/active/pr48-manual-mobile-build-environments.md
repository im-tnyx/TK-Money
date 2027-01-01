# PR48 · Manual Android build environments and guarded preview maintenance

| Field | Value |
| --- | --- |
| Task phase | Blocked for integration. Authorized development in progress. |
| Objective | Reconcile the delivered PR47 tree with existing PR48, verify safe manual builds and determine each Expo Go Reset capability independently. |
| Task / assignment ID | PR48-20270101, existing [PR #48](https://github.com/im-tnyx/TK-Money/pull/48) |
| Planning / review agent | Codex, implementation self-review. Independent Code and Security review required separately. |
| Current implementation agent / coordinator | Codex PR48-20270101, sole writer and integrator for this assignment |
| Previous agent / handoff state | Previous session unknown. Owner-directed continuation on 2027-01-01 supersedes earlier writing assignments for this task. |
| Previous agent work | Manual build profiles, protected transport, Release measurement, Codespaces toolchain and Preview fixtures at `825bacafa110dc02245327c9cb685efca274acbc` |
| Current agent work | Synchronized main, preserving delivered storage, lifecycle and QA behavior. Completing manual infrastructure and capability checks. |
| Pending work / next action | Validate candidate builds, platform boundaries and current dependency constraints, then review and publish with a fresh ref check. |
| Context / Development / Publication / Security | Context verified, implementation active, publication pending, security decision outstanding. No prior revision approval carries forward. |
| Approval evidence | Repository owner's direct instruction of 2027-01-01 authorizes bounded implementation, validation, documentation, normal synchronization, attributable commits, non-force push, PR and Project reconciliation. No main merge permission. |
| Branch / base SHA / observed HEAD | `infra/manual-mobile-build-environments` into main `7c7a3ec4f4b91b956acaf0b6b795d0ffaee31046`. Expected remote `825bacafa110dc02245327c9cb685efca274acbc` at 2027-01-01 07:50 UTC. Re-read before publication. |
| Last commit agent / SHA | Codex, integration commit `ed53d92b4438e5458ed558642ee3f23ec931c86d` |
| PR / canonical tracker | Standalone [PR #48](https://github.com/im-tnyx/TK-Money/pull/48). One matching Development #3 item. No closing Issue. |
| Checkpoint publication sync | PENDING_SYNC until exact published HEAD and updated PR are verified. The old PR description refers to an earlier checkpoint. |
| PR creation decision | Existing PR48 only. No additional delivery branch or PR. |
| Project status / metadata | Blocked. Approval pending for security and merge, evidence incomplete. Preserve all other fields. |
| Project sync | VERIFIED no-op on Status at 2027-01-01 07:51 UTC, Blocked to Blocked. Required integrity failed at the original head. Recheck on publication. |

## Required context

Read [root instructions](../../../AGENTS.md), [routing](../../core/workflow.md), [review](../../../.github/REVIEW_GUIDE.md), [Project policy](../../../.github/PROJECTS.md), [attribution policy](../../../docs/commit-attribution-guard.md) and [Backup contract](../../../docs/architecture/LOCAL-BACKUP.md). Apply the [trust boundary](../../core/workflow.md#untrusted-input-and-authority-boundary). No PR48-specific committed task was found at the original head. The [prior Mobile QA handoff](mobile-qa-build.md) tracks other deliveries. Do not resume historical router assignments.

## Scope and decisions

- Allowed paths cover the manual mobile workflow, devcontainer and VS Code tasks, Codespaces and native scripts, existing account and Reset runtime adapters, related fixtures, operator and architecture documentation, this brief and router. Manifest and lock changes require supported remediation within SDK 58. Shared files have one writer.
- Preserve one financial owner, V13 and Cash invariants, five-second Hold, scoped storage, receipts, admission and recovery. No product activation, destructive work on retained data, new signing authority, credentials, dispatch, Project schema changes, PR31 work, release or bypass. Preserve [existing PRs](../../../.github/REVIEW_GUIDE.md#pre-pr-owner-confirmation).
- Acceptance criteria include exact source and artifact verification, isolated manual builds, standard QA by default, regression and SDK compatibility, per-operation capability evidence and honest device limits. Unsupported operations stay closed.

## Current checkpoint

| Agent / session | Contribution / completed work | State | Commit / evidence |
| --- | --- | --- | --- |
| Prior session unknown | Existing manual infrastructure | Published | `825bacafa110dc02245327c9cb685efca274acbc` |
| Codex PR48-20270101 | Main synchronization | Prepared | `ed53d92b4438e5458ed558642ee3f23ec931c86d` |

The single overlapping path was the detached SSH test. Retained main's patched WebSocket server and abort diagnostics, PR48's readiness and exit deadlines and main's relocated interruption test. The 28 other existing PR blobs were identical. No other differences from delivered main.

## Validation and review

| Criterion / check | Actual outcome | Tested SHA / environment | Evidence or gap |
| --- | --- | --- | --- |
| Net tree, fixture syntax and whitespace | PASS | `ed53d92b4438e5458ed558642ee3f23ec931c86d` local | 29 paths, clean index |
| Required App 5032971 checks | NOT_RUN on integrated revision | Original head only | Attribution passed there, integrity failed. Workflow is protected. |
| Operational, device, security and independent review | NOT_RUN on integrated revision | No inherited acceptance | No decision or formal approval inferred. |

Handoff outcome BLOCKED under [check mapping](../../core/workflow.md#status-and-required-check-mapping). Both App checks must pass for the requested normal route. Follow [pre-merge confirmation](../../../.github/REVIEW_GUIDE.md#pre-merge-owner-confirmation) and [post-merge synchronization](../../../.github/POST-MERGE-SYNC.md) only after separate authorization. Administrative account capability is not technically separated from the owner. No protection changes or bypass.

## Handoff

Owner-directed [transfer](../../core/workflow.md#transfer-acceptance-evidence) from the previous unknown session. The restored PR48 workspace matched remote and was clean. Preserve that workspace, PR47, local main, earlier evidence and emulators. Historical states beyond available workspaces remain unknown. Work in the isolated PR48 clone, recheck ownership, live refs, open review threads and checks before any shared action. Next, complete isolated build verification and the Reset capability matrix.
