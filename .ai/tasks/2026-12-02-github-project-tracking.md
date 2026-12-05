# GitHub Project tracking and agent synchronization

| Field | Value |
| --- | --- |
| Status | In progress; branch reconciliation with merged PR #5 complete locally; independent review and merge pending |
| Objective | Reverify and correct delivery board gaps; document evidence-driven agent updates |
| Implementation owner | Codex; handoff from ChatGPT recorded below |
| Approval evidence | Owner requested the original Project documentation slice and separately authorized PR #17 branch reconciliation and focused governance remediation on 2026-12-05; no merge or protection-bypass authorization |
| Branch / base SHA | `docs/github-project-tracking-20261202` / historical merge base `bf83ecf55fde0a587d4a1e7a6895db08d4203d2b`; synchronized with `main` at `eed55e68b55c6ebb8d3e320217dc0570edf303f5` |
| Last implementation commit | Previous PR head `4c0220e88e7b81c8b350cc53a7cfc45ab87d9ada` (ChatGPT documentation slice); reconciled candidate SHA recorded in PR #17 after publication |
| Tracking Issue | [#16](https://github.com/im-tnyx/TK-Money/issues/16) |
| Project | [TK Money · Development #3](https://github.com/users/im-tnyx/projects/3) |
| Project sync | VERIFIED read-only on 2026-12-05 at 07:55 UTC: [canonical Issue #16 card](https://github.com/users/im-tnyx/projects/3/views/1?filterQuery=Govern+GitHub+Project+tracking&pane=issue&itemId=325142734&issue=im-tnyx%7CTK-Money%7C16) remains In Progress, Priority P1, Module Foundation, Work Type Documentation; no Project write needed or made. Workflow settings are inaccessible, as recorded below. |
| PR | [Draft PR #17](https://github.com/im-tnyx/TK-Money/pull/17) |
| Merge authorization | Not granted |

## Required context

- [Agent instructions](../../AGENTS.md), [Project guide](../../.github/PROJECTS.md), [Post-merge sync](../../.github/POST-MERGE-SYNC.md).

## Scope and decisions

- Historical 2026-12-02 scope: verify the then-reported private linked Project, preserve its nine roadmap Issues and views, and correct unsafe automation and missing Blocked status. On 2026-12-05 at 07:55 UTC, the live API instead reported the linked Project as **public**. Visibility was not changed in this task; owner authorization is required for any visibility change.
- Historical 2026-12-02 workflow UI evidence: eight enabled initially; Auto-close issue and Item closed disabled (they could mark closed-unmerged PRs or canceled issues Done); Item reopened changed from Ready to Backlog; six enabled after corrections. The red Blocked status was added and verified then. Existing issue-only auto-add and merged PR status automation were retained at that time. On 2026-12-05, the API returned eight workflow records but denied each setting (`Resource not accessible by integration`), so current enabled states, filters and transitions remain unverified.
- Documentation scope: AGENTS.md, .github/PROJECTS.md, .github/PULL_REQUEST_TEMPLATE.md, .github/REVIEW_GUIDE.md, .github/POST-MERGE-SYNC.md, .ai/tasks/TEMPLATE.md and this brief.
- PR #6 squash-merged as `d27836d2b26fbaa3dd930221b1f8596273f568b5`; PR #5 then archived its delivery records and reconciled `.ai/current.md` in squash commit `eed55e68b55c6ebb8d3e320217dc0570edf303f5`. Preserve that archive, the pending device-validation follow-up and the active attribution guard pointer. PR #17 owns this separate governance slice and does not edit `.ai/current.md`. Both PR #6 and PR #17 changed `.ai/tasks/TEMPLATE.md`; the normal merge retained the current main content plus PR #17's Project fields without a textual conflict.
- No app, Expo/EAS configuration, dependencies, GitHub Actions workflow, credentials, branch protection, merge or deployment changes. No custom privileged Project publisher.

## Project reconciliation — 2026-12-05 07:55 UTC

- Project #3 is linked to `im-tnyx/TK-Money`, public and open. Twelve items remain: Issues #7–#15 are open/Backlog; canonical Issue #16 is open/In Progress with P1, Foundation and Documentation; merged PRs #5 and #6 are Done. No duplicate Issue #16 or separate PR #17 card was observed. No invented sprint, date or milestone was added.
- Issue #16 remains open and its post-merge acceptance is incomplete. Its In Progress status fits the authorized documentation work. PR #5's archive and task-pointer reconciliation remain on main; the guard activation and device-validation tasks remain open. No Project field update is indicated, so no `PENDING_SYNC` write is outstanding. Current workflow settings require a read-capable verification route before any claim about automation behavior.

## Validation and review

- Historical 2026-12-02 verification: the Project workflow UI and new Blocked column were inspected after changes. Issue #16's timeline showed github-project-automation adding the item and setting Backlog at that time. The agent moved the Project status to In Progress and verified the three metadata values then. Current workflow settings could not be reverified on 2026-12-05; the issue remains open and this PR remains draft.
- Initial seven-file candidate `e771261ab1b7b9ef4b79317c803f8908b57db33f`: remote compare showed seven Markdown paths only, 111 additions, zero deletions; 12 unique relative file targets, trailing whitespace/final newline and each file readback verified. This remains historical evidence for that revision.
- The 2026-12-05 local reconciliation merged `main` at `eed55e68b55c6ebb8d3e320217dc0570edf303f5` without textual conflicts. The diff against current main remains the same seven Markdown paths. Current relative links, anchors, whitespace and exact-head CI are to be recorded in the PR description after validation; earlier checks do not validate the new head.
- `AGENTS.md` and `.github/PULL_REQUEST_TEMPLATE.md` remain intentional protected changes. The attribution guard integrity check is expected to fail for those paths. Follow [the protected-file procedure](../../docs/commit-attribution-guard.md#changes-to-protected-files): independent review of the exact head, separate owner merge authorization, successful App-owned attribution check, verified runner reason, then owner-controlled PR-only integrity ruleset bypass at merge. No bypass is authorized by this reconciliation.
- Self-review only; independent assessment and owner merge permission remain pending. No physical device or app tests applicable to this docs-only change.

## Handoff

- On 2026-12-05, the previous implementation owner ChatGPT handed this documentation slice to Codex under the owner's focused reconciliation instruction. Previous implementation head: `4c0220e88e7b81c8b350cc53a7cfc45ab87d9ada`. Codex verified the live PR and main refs, seven allowed paths, open Issue #16, Project card, pending guard activation and device follow-up before writing. Open findings: stale public/private and PR states, ambiguous Project write authority, unverified workflow settings and intentional protected-path integrity failure. No unpublished work or conflicting writer was observed in the clean worktree.
- Draft PR #17 references #16 without a closing keyword. Record the new exact head and validation in the PR; obtain independent governance review of that head. After a separately authorized merge and any owner-controlled integrity exception, verify the merge SHA and task acceptance before marking #16 Done. No PR merge or Issue closure is authorized here.
