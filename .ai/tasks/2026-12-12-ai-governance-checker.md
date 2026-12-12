# Automated governance checker

| Field | Value |
| --- | --- |
| Task / assignment | AI-GOV-CHECKER / GOV6-R1 |
| Status | Candidate; fresh hosted checks, live evidence collection and independent review open |
| Objective | Deterministic read-only checks for documentation, current assignment scopes, lifecycle evidence and exact revision validation |
| Implementation owner / coordinator | ChatGPT GOV6-R1 / repository owner |
| Approval evidence | Owner said `Go next` after the Phase 5 candidate report and next Phase 6 scope. Authorizes a separate checker candidate; not permission to merge, bypass, change credentials/permissions, introduce a required gate or mutate Project data. |
| Branch / observed base | `ci/ai-governance-validation` / `aabb7d4816c165476673d498b1aad77c4d67bd3d` |
| Related work | [PR #36](https://github.com/im-tnyx/TK-Money/pull/36) documentation at `daac87e33a8b9e4df56a349c740ca2f3a6cb0d00`; [PR #44](https://github.com/im-tnyx/TK-Money/pull/44) protection at `e2317a691a790c257039ae31032a3b35f1cf1025`; both still Draft and unmerged |
| Project / local sync | PENDING_SYNC; direct Project read-back and full local checkout not established; synthetic Git fixture tests only |

## Scope

Allowed paths: [checker](../../scripts/governance/check.mjs), [fixtures](../../scripts/governance/check.test.mjs), [usage and input contract](../../scripts/governance/README.md), [read-only supplemental fixture workflow](../../.github/workflows/governance-fixtures.yml), and this task brief. No package/dependency, application source, existing workflow/guard, root policy, signing, ruleset, credential, other-branch, issue or Project changes. No new required check, privileged environment, background Project automation, or merge/bypass authorization.

Use the existing main base to keep this candidate independent of pending PRs #36 and #44. Read the proposed canonical [workflow](https://github.com/im-tnyx/TK-Money/blob/daac87e33a8b9e4df56a349c740ca2f3a6cb0d00/.ai/core/workflow.md), [task template](https://github.com/im-tnyx/TK-Money/blob/daac87e33a8b9e4df56a349c740ca2f3a6cb0d00/.ai/tasks/TEMPLATE.md), and current [Project mapping](../../.github/PROJECTS.md) as design inputs; do not silently merge either pending branch. No permanent second registry: the coordinator supplies an ephemeral versioned snapshot from approved briefs and verified live evidence. Docs-only mode reads actual committed objects. Snapshot mode checks the stated current task/assignment identity, task blob, local origin refs, ancestry, literal write-scope overlap, current validation and lifecycle transition assertions. Unknown/incomplete evidence is not a full PASS. A checker result is not authorization or a live approval.

## Validation and remaining limits

Local Node v22.16.0 and Git 2.47.3: 42/42 deterministic tests passed using disposable repositories and synthetic data. Tested features include missing docs/anchors/task blobs, duplicate assignments, blocked reservations, prefix overlaps, stale or moving refs, wrong validation head/base, missing required checks, false PASS/Done, reopen/closed disposition, symlink/traversal rejection, CLI exit behavior, and preservation of dirty worktree and refs. No real repository mutation during fixture execution. Exact candidate source Git blobs match the locally tested bytes: checker `2b42ed75437ba6ae2dcece75ce1ac4950b49520e`, fixtures `7f6e68004974d1aa08be00a70ea412a963b17448`. Hosted fixture workflow uses the repository's pinned Node version; fresh hosted results are pending. Local full-repository integration, complete live assignment/Project snapshot and independent review NOT RUN. The supported Markdown subset and local-only evidence boundaries are documented in the [usage contract](../../scripts/governance/README.md). No claim of full governance automation, actual concurrency isolation or authentication of supplied approval/check assertions.

PR #44 prior exact head: hosted [fixture suite](https://github.com/im-tnyx/TK-Money/actions/runs/49005746118) 501 attribution + 48 integrity PASS; [mobile](https://github.com/im-tnyx/TK-Money/actions/runs/49005746101) PASS; [App attribution](https://github.com/im-tnyx/TK-Money/runs/150733051710) PASS; [App integrity](https://github.com/im-tnyx/TK-Money/runs/150733058058) FAIL. [Trusted log](https://github.com/im-tnyx/TK-Money/actions/runs/49005746160/job/150732784450) confirms only three protected paths (guard guide, matcher, integrity fixtures). Those checks do not activate the matcher or authorize merging. Human/agent technical access separation remains BLOCKED per PR #44's verified admin-role finding; no permissions changed. PR #36 documentation remains pending delivery.

## Handoff

Publish one separate draft PR with exact tested blobs and five authorized paths; verify candidate tree, single parent, links, added-line whitespace and live refs before publication, then read back. The new workflow path is guarded by the existing trusted matcher; verify actual App and runner evidence for the published revision. The fixture workflow is read-only and supplemental, not trusted enforcement. No execution with write credentials and no new required CI gate. Keep all three PRs separate until their independent reviews, fresh checks and owner decisions are recorded.

Next: verify fresh exact-head governance fixtures, mobile and both App checks, review checker limitations and actual evidence collection requirements; resolve access separation in a separately authorized scope. Recommended integration order remains PR #44 protection, PR #36 governance docs, then checker delivery, each with fresh base reconciliation and separate explicit owner authorization. A future automatic snapshot collector or trusted enforcement integration is a separate design/security decision. Do not infer Project Done, merge or bypass from any result.
