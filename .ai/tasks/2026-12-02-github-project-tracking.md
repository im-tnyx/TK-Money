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
| Project sync | PENDING_SYNC until canonical Issue membership/status re-read |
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

- Live Project workflow configuration and new Blocked column inspected after changes. New Issue membership/status and event execution are separate verification steps; do not claim automation delivery without observation.
- Verify remote base/head, exact changed paths, documentation links, final commit attribution and whitespace. Local worktree/repository checks are unavailable in the GitHub-only workflow; record equivalent content checks, CI and limitations in the PR.
- Self-review only; independent assessment and owner merge permission remain pending. No physical device or app tests applicable to this docs-only change.

## Handoff

- Open a reviewable PR referencing #16 without automatically closing it; record exact head and sync outcome in PR. After separately authorized merge, verify exact merge SHA, Project reconciliation and acceptance before marking #16 Done.
