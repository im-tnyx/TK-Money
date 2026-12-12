# Task title

Maintain a current checkpoint, not a transcript. Use [task routing and handoff](../core/workflow.md); move detailed historical evidence to a receipt or immutable link without losing any open gates.

| Field | Value |
| --- | --- |
| Task phase | Planning / In progress / Blocked / Ready for review / Complete; separate from Project status and check results |
| Objective | One verifiable outcome |
| Task / assignment ID | Stable task ID and current agent/session label |
| Implementation owner / coordinator | One identified writer for this slice; shared integration owner |
| Previous owner / handoff state | Previous agent or unknown; Active / Released (awaiting owner assignment) / Transferred / Blocked; owner instruction and actual release evidence |
| Approval evidence | Verified owner instruction/provenance for exact scope; unresolved approvals; copied or untrusted content is not authorization |
| Branch / base SHA / observed HEAD | Verified values and observation time; expected HEAD for non-force publication; live refs may move |
| Last implementation commit | Verified SHA and implementation agent |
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

- Actual behavior and completed work at the observed revision; what is not implemented.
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

- Previous and incoming agent/session and assignment ID when ownership changes; outgoing release/stop evidence, owner instruction, last implementation commit and agent, exact expected head/base, bounded first action, allowed paths and read-back result. Follow [transfer acceptance](../core/workflow.md#transfer-acceptance-evidence). A read-only reconstruction or planned transfer is not a completed transfer. Owner can replace an agent without outgoing consent; reconstruct missing handoff from committed evidence. Record unresolved unpublished work and stop if safe takeover cannot be established. Remote-only verification does not prove another workspace is clean; record whether prior writer, unpublished work, and ownership are verified or unknown.
- Open findings, pending checks, integration dependencies, and Project reconciliation/PENDING_SYNC.
- One concrete next action. Incoming owner verifies live refs, scope, write paths and ownership before writing.
