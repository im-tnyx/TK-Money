# Task title

Maintain a current checkpoint, not a transcript. Use [task routing and handoff](../core/workflow.md); move detailed historical evidence to a receipt or immutable link without losing any open gates.

| Field | Value |
| --- | --- |
| Status | In progress / Blocked / Ready for review / Complete |
| Objective | One verifiable outcome |
| Implementation owner / coordinator | One writer for this slice; shared integration owner |
| Approval evidence | Owner instruction/link for exact scope; unresolved approvals |
| Branch / base SHA / observed HEAD | Verified values and observation time; live refs may move |
| Last implementation commit | Verified SHA and implementation agent |
| PR / canonical tracker | PR URL; existing Issue or standalone PR; Project item URL if verified |
| Project status / metadata | Observed Status and applicable fields; unreturned values unknown |
| Project sync | VERIFIED / PENDING_SYNC; timestamp, previous/intended fields, evidence or failure reason |

## Required context

- Applicable instructions, approved decisions, relevant source/test paths; no blanket archive read.

## Scope and decisions

- Allowed write paths, shared paths and their owners; explicit non-goals.
- Dependencies, related slices and integration order; separate owner decisions if scope expands.
- Acceptance criteria, including failure/recovery and affected platforms; for UI, shared layout tokens, safe areas and approved full-bleed exceptions.

## Current checkpoint

- Actual behavior and completed work at the observed revision; what is not implemented.
- Open findings, unresolved decisions, pending acceptance and next safe action.
- Historical evidence links with exact SHA/environment/provenance. Old checkpoints are not current instructions.

## Validation and review

| Criterion / check | Actual outcome | Tested SHA / environment | Evidence or gap |
| --- | --- | --- | --- |
| Applicable acceptance or required check | PASS / FAIL / NOT RUN / N/A | Exact revision | Link, reason, remaining risk |

- Required vs supplemental checks from live rules; distinguish concrete security findings from infrastructure failures. Record skipped/unavailable checks and why.
- Independent review: Performed / Skipped / Unavailable / Deferred. Record reviewer relationship, review type, exact reviewed SHA, findings and dispositions; never infer formal GitHub approval.
- Handoff outcome: PASS / REVIEW / PARTIAL / BLOCKED (see workflow); owner merge authorization is distinct.
- Pre-merge confirmation: [report](../../.github/REVIEW_GUIDE.md#pre-merge-owner-confirmation), PR/HEAD/base, actual work, tests, review, remaining gates, normal vs human-owner-only bypass route and proposed method. Record explicit owner permission only after the report for that revision. Agents never execute bypass.

## Handoff

- Previous and incoming implementation owner when ownership changes; last implementation commit and agent.
- Open findings, pending checks, integration dependencies, and Project reconciliation/PENDING_SYNC.
- One concrete next action. Incoming owner verifies live refs, scope, write paths and ownership before writing.
