# GitHub Project tracking and agent synchronization

| Field | Value |
| --- | --- |
| Status | In progress; documentation branch, review and merge pending |
| Objective | Reverify and correct delivery board gaps; document evidence-driven agent updates |
| Implementation owner | ChatGPT (model not independently verified) |
| Approval evidence | Owner requested Project re-verification, gap correction and a separate documentation branch for TK-Money |
| Branch / base SHA | `docs/github-project-tracking-20261202` / `bf83ecf55fde0a587d4a1e7a6895db08d4203d2b` |
| Tracking Issue | [#16](https://github.com/im-tnyx/TK-Money/issues/16) |
| Project | [TK Money · Development #3](https://github.com/users/im-tnyx/projects/3) |
| Project sync | VERIFIED: [canonical card](https://github.com/users/im-tnyx/projects/3/views/1?filterQuery=Govern+GitHub+Project+tracking&pane=issue&itemId=325142734&issue=im-tnyx%7CTK-Money%7C16); Backlog → In Progress; Priority P1 (proposed), Module Foundation, Work Type Documentation; no invented sprint/date/estimate |
| PR | [Draft PR #17](https://github.com/im-tnyx/TK-Money/pull/17) |
| Merge authorization | Not granted |

## Required context

- [Agent instructions](../../AGENTS.md), [Project guide](../../.github/PROJECTS.md), [Post-merge sync](../../.github/POST-MERGE-SYNC.md).

## Scope and decisions

- Verify the private linked Project, preserve its existing nine roadmap Issues and views, and correct unsafe automation and missing Blocked status.
- Live workflow UI showed eight enabled initially; disabled Auto-close issue and Item closed (would mark even closed-unmerged PRs or canceled issues Done); changed Item reopened from Ready to Backlog; six enabled after corrections. Added the red Blocked status, verified in board UI. Existing issue-only auto-add and merged PR status automation retained.
- Documentation scope: AGENTS.md, .github/PROJECTS.md, .github/PULL_REQUEST_TEMPLATE.md, .github/REVIEW_GUIDE.md, .github/POST-MERGE-SYNC.md, .ai/tasks/TEMPLATE.md and this brief.
- Open PR #5 owns archive work and .ai/README.md; draft PR #6 owns app/UI and README.md; both touch .ai/current.md. Preserve those files and PRs, leaving the primary pointer with the coordinator. This independent Issue and brief identify the documentation slice.
- No app, Expo/EAS configuration, dependencies, GitHub Actions workflow, credentials, branch protection, merge or deployment changes. No custom privileged Project publisher.

## Validation and review

- Live Project workflow configuration and new Blocked column inspected after changes. Issue #16 timeline showed github-project-automation adding the item and setting Backlog, confirming actual auto-add/default-status delivery. The agent moved the Project status to In Progress and verified the three metadata values in the card and Project column. The issue remains open; the PR is draft.
- Initial seven-file candidate e771261ab1b7b9ef4b79317c803f8908b57db33f: remote compare showed seven Markdown paths only, 111 additions, zero deletions; 12 unique relative file targets, trailing whitespace/final newline and each file readback verified. Recheck changed paths and evidence on the final head in PR #17. Local worktree/repository checks are unavailable in the GitHub-only workflow; record equivalent content checks, CI and limitations in the PR.
- Self-review only; independent assessment and owner merge permission remain pending. No physical device or app tests applicable to this docs-only change.

## Handoff

- Draft PR #17 references #16 without a closing keyword. Record exact head and sync outcome in PR; verify CI and request review when ready. After separately authorized merge, verify exact merge SHA, Project reconciliation and acceptance before marking #16 Done.
