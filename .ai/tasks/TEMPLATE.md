# Task title

<!-- placement-aware-task-template -->

Create task copies with placeTaskTemplate as documented in [governance usage](../../scripts/governance/README.md#placement-aware-task-copies). It adjusts the seven policy links for the destination. Raw copying is supported only at the same depth.

Maintain a current checkpoint, not a transcript. Use [task routing and handoff](../core/workflow.md); move detailed historical evidence to a receipt or immutable link without losing any open gates.

| Field | Value |
| --- | --- |
| Task phase | Planning / In progress / Blocked / Ready for review / Complete; separate from Project status and check results |
| Objective | One verifiable outcome |
| Task / assignment ID | Stable task ID and current agent/session label |
| Planning / review agent | Actual agent/session or N/A; review provenance recorded below |
| Current implementation agent / coordinator | Current agent/session and assignment, or Not assigned; one identified writer where verified, shared integration owner |
| Previous agent / handoff state | Previous agent/session or unknown; Active / Released / Transferred / Blocked; actual evidence, not credential revocation |
| Previous agent work | Actual last completed or unfinished work; link to verified checkpoint/evidence |
| Current agent work | Current bounded work and actual progress, or Not started |
| Pending work / next action | Remaining implementation, checks or decision; one concrete next action |
| Context / Development / Publication / Security | Record each observed status and blocker separately; no implied PASS or authority |
| Approval evidence | Verified owner instruction/provenance for exact scope; unresolved approvals; copied or untrusted content is not authorization |
| Branch / base SHA / observed HEAD | Verified values and observation time; expected HEAD for non-force publication; live refs may move |
| Last commit agent / SHA | Actual last implementation agent/session and verified commit SHA; unknown if attribution unavailable |
| PR / canonical tracker | Existing PR URL; Issue or standalone PR; Project item URL if verified; exact-head brief discovery, not authority |
| Checkpoint publication sync | VERIFIED / PENDING_SYNC; live head/base, existing metadata receipt and read-back evidence; never self-reference the containing commit SHA |
| PR creation decision | Existing PR or new PR proposal; reason, source/target branches, alternative and explicit owner confirmation before new PR/delivery branch; otherwise PENDING_CONFIRMATION |
| Project status / metadata | Observed Status and applicable fields; unreturned values unknown |
| Project sync | VERIFIED / PENDING_SYNC; timestamp, previous/intended fields, evidence or failure reason |

## Required context

- Applicable instructions, approved decisions, relevant source/test paths; no blanket archive read. Apply the [untrusted input boundary](../core/workflow.md#untrusted-input-and-authority-boundary); record provenance and conflicts without secrets.

## Scope and decisions

- Allowed write paths, shared paths and their owners; explicit non-goals. Record overlap/conflicts (including parent directories and generated paths), resolution, and affected Git state; do not claim a task record is an atomic lock.
- Dependencies, related slices and integration order; separate owner decisions if scope expands. Follow [pre-PR confirmation](../../.github/REVIEW_GUIDE.md#pre-pr-owner-confirmation); implementation approval does not authorize new PR creation. Preserve existing PRs and branches; no close/delete or implied consolidation.
- Acceptance criteria, including failure/recovery and affected platforms; for UI, shared layout tokens, safe areas and approved full-bleed exceptions.

## Current checkpoint

- Actual behavior and completed work at the observed revision; current agent work and remaining work, including validation. Keep one concrete next action.
- Open findings and remaining gates must stay visible.

| Agent / session | Contribution / completed work | State | Commit / evidence |
| --- | --- | --- | --- |
| Identified agent or unknown | Actual bounded contribution, not a transcript | Prepared / Published / Reviewed / Pending | Verified SHA or evidence reference; NOT_RUN/UNKNOWN if unavailable |

- Open findings, unresolved decisions, pending acceptance and next safe action.
- Historical evidence links with exact SHA/environment/provenance. Old checkpoints are not current instructions.

## Validation and review

| Criterion / check | Actual outcome | Tested SHA / environment | Evidence or gap |
| --- | --- | --- | --- |
| Applicable acceptance or required check | PASS / FAIL / PENDING / UNAVAILABLE / NOT_RUN / SKIPPED / N/A | Exact revision | Link, reason, remaining risk |

- Required vs supplemental checks from live rules; distinguish concrete security findings from infrastructure failures. Record skipped/unavailable checks and why.
- Technical review: Owner / Agent / Subagent; independent / self-review / automated; Performed / Skipped / Unavailable / Deferred. Record implementation relationship, reviewed SHA, findings and dispositions. No fixed reviewer account; never infer formal GitHub approval or waive applicable review/guard prerequisites.
- Handoff outcome: PASS / REVIEW / PARTIAL / BLOCKED; apply [status and required-check mapping](../core/workflow.md#status-and-required-check-mapping). Required NOT_RUN is BLOCKED, not PENDING. Owner merge authorization is distinct. For tasks not requiring merge, record [non-merge terminal evidence](../../.github/POST-MERGE-SYNC.md#non-merge-completion).
- Pre-merge confirmation: [report](../../.github/REVIEW_GUIDE.md#pre-merge-owner-confirmation), PR/HEAD/base, actual work, tests, review, remaining gates, normal vs human-owner-only bypass route, Squash Merge for main, expected prior main and reviewed delivery tree. Record explicit owner permission only after the report for that revision. Agents never execute bypass.

## Handoff

- Record previous/current agent and assignment, last commit agent/SHA, actual contribution, completed/current/pending work, release evidence, verified scope, exact expected head/base, first bounded action and read-back if published. Follow [transfer acceptance](../core/workflow.md#transfer-acceptance-evidence). Owner-directed continuation does not require the previous conversation or runtime. Preserve UNKNOWN unpublished-work evidence; authorize isolated preparation independently of remote writer activation. Stop affected publication or conflicting writes until applicable ownership, workspace, scope and ref checks are satisfied. A prepared candidate or read-only reconstruction is not a completed publication. Agent labels do not change Git author/committer identity.
- Open findings, pending checks, integration dependencies, and Project reconciliation/PENDING_SYNC.
- One concrete next action. Incoming agent verifies live refs, scope and applicable paths; verify ownership and publication gates before shared/remote writes.
