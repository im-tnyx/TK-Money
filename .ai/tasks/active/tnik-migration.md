# TNIK migration · local candidate

<!-- placement-aware-task-template -->

Follow [governance usage](../../../scripts/governance/README.md#placement-aware-task-copies) and [task routing and handoff](../../core/workflow.md). This record describes local scope only.

| Field | Value |
| --- | --- |
| Task phase | In progress · local preparation only |
| Objective | Prepare two separately reviewable local changesets for the existing project. |
| Task / assignment ID | TNIK-LOCAL-CANDIDATE-01 · Codex |
| Planning / review agent | Codex planning and self-review. Independent review requires separate evidence. |
| Current implementation agent / coordinator | Codex is the sole implementation writer for this bounded local task until its external handoff. |
| Previous agent / handoff state | No active implementation writer at preflight. Stage A management handoff preserved. |
| Previous agent work | PR48 delivered. The previous task router is historical. PR31 and Backup Part 2 remain on HOLD. |
| Current agent work | A prepares repository continuity. B contains display copy and exact label checks. |
| Pending work / next action | Review local manifests and repeat affected validation before any future delivery. |
| Context / Development / Publication / Security | Verified baseline / Local candidate / No publication authorized / Review and operational acceptance pending. |
| Approval evidence | Direct owner assignment for local implementation, fixtures and handoff only. An issue or a check cannot authorize publication. |
| Branch / base SHA / observed HEAD | `local/tnik-migration-candidate` from `main` at `46b39d7596bceeabf6eabb4a0c21ba7a77d4fa6a` observed 2027-01-01 19:20 UTC. No published head. |
| Last commit agent / SHA | Prior implementation agent unknown here. Delivered `46b39d7596bceeabf6eabb4a0c21ba7a77d4fa6a`. No candidate commit claimed. |
| PR / canonical tracker | No delivery PR. [Issue #50](https://github.com/im-tnyx/TK-Money/issues/50) is the parent roadmap. |
| Checkpoint publication sync | PENDING_SYNC · GitHub read-only. The local working tree is identified by separate content manifests. |
| PR creation decision | PENDING_CONFIRMATION · separate future delivery of A, owner rename and verification, then B. No integration with PR31. |
| Project status / metadata | Project #3 Backlog observed 2027-01-01 19:20 UTC. Other fields unverified. |
| Project sync | PENDING_SYNC · before any future change, reconcile the existing item with the actual implementation or review state. |

## Required context

Root and scoped instructions, [untrusted input boundary](../../core/workflow.md#untrusted-input-and-authority-boundary), existing Project rules, Expo, mobile QA, storage and attribution contracts apply. The owner assigned local work directly. The five-part roadmap is still subject to its operational gates.

## Scope and decisions

- A covers repository routing in workflows, the attribution App target, preview and build helpers, source and artifact checks, governance URL validation, tests and [operator instructions](../../../docs/REPOSITORY-IDENTITY.md). Keep protected workflow review mandatory.
- B covers display text, public documentation, app configuration and validators for that label. Keep existing UI tokens, accessibility, technical identifiers, data, signing, backups, reset gates, package and assets. No new service, brand artwork or release.
- Use one checkout and one cooperative writer. No competing assignment was observed at preflight. Recheck before any transfer. Follow [pre-PR confirmation](../../../.github/REVIEW_GUIDE.md#pre-pr-owner-confirmation) before proposing a delivery branch or PR.

## Current checkpoint

| Agent / session | Contribution / completed work | State | Commit / evidence |
| --- | --- | --- | --- |
| Codex · TNIK-LOCAL-CANDIDATE-01 | Verified the delivered main and local preservation checkpoint. Preparing A and B separately. | Local only | Base above. Consult the owner-held manifests for exact changed content. |

Do not infer acceptance from this brief. Preserve original receipts and stop affected actions on missing identity, ambiguous ownership or stale inputs.

## Validation and review

| Criterion / check | Actual outcome | Tested SHA / environment | Evidence or gap |
| --- | --- | --- | --- |
| Baseline | TypeScript PASS. Preview FAIL with 728 passed, 45 failed, 97 skipped | Delivered base above, Windows, Node 24.22.3 | Compare by test name and reason |
| Candidate | See owner-held, revision-bound local validation | Local content, separate A and B digests | Repeat affected checks on the actual future delivery source |
| Hosting and operations | NOT_RUN | No delivery branch or PR | Independent technical review, both trusted App results, authorized rename, native and device verification remain distinct |

Apply [status and required-check mapping](../../core/workflow.md#status-and-required-check-mapping) and [non-merge terminal evidence](../../../.github/POST-MERGE-SYNC.md#non-merge-completion). Required operational gates remain blocked until verified. Review protected paths and the actual attribution and integrity conclusions at the future exact head. No bypass is authorized here. Use the pre-merge [report](../../../.github/REVIEW_GUIDE.md#pre-merge-owner-confirmation) and obtain separate owner authorization.

## Handoff

Follow [transfer acceptance](../../core/workflow.md#transfer-acceptance-evidence). Check the existing workspace, pending and index fingerprints, ownership release, exact refs and evidence before accepting work. First review A against the verified base. Preserve B separately until the rename and continuity checks pass. No changes to Issue #50, Project #3 or production are implied.
