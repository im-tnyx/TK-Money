# Commit attribution guard

| Field | Value |
| --- | --- |
| Status | Ready for review |
| Objective | Enforce the TK Money commit attribution policy on pull requests to `main` with the existing Tio Attribution Guard App |
| Implementation owner | Codex, guard implementation |
| Coordinating owner | Repository owner |
| Approval evidence | Owner requested the TK Money guard and confirmed reuse of the existing GitHub App on 2026-11-28 |
| Branch / base SHA | `ci/commit-attribution-guard` / `efced0c33215f11a6f67915740dd7f12f3fcde41` |
| Last implementation commit | Tracked by the head of the implementation PR |
| PR | [TK-Money #2](https://github.com/im-tnyx/TK-Money/pull/2) |

## Required context

The [repository policy](../../AGENTS.md#git-and-publication) keeps agent records in task notes and prohibits automated AI self-credit in Git and PRs. The source pattern is the [Tio-Workspace attribution guard](https://github.com/im-tnyx/Tio-Workspace/blob/f2e8b72d27faa10a4d6ca8af2e8c61d24ffcc950/docs/26-COMMIT-ATTRIBUTION-GUARD.md).

## Scope and decisions

- Add the scanner, freshness and integrity scripts, regression fixtures, and the trusted, advisory and post-merge GitHub Actions workflows.
- Document App installation, trusted environment, rollout, evidence and maintenance in the [activation guide](../../docs/commit-attribution-guard.md). Keep the App and ruleset as owner-controlled settings.
- Reuse App ID `5032971`. Publish separate attribution and integrity checks. Use an owner-only GitHub bypass on the reviewed PR merge for guarded path changes. The attribution check remains required under its separate ruleset.
- Acceptance requires passing fixtures, App-owned success and failure on disposable PRs, and two App-pinned required checks in active `main` rulesets. Verify the PR-only bypass when two PRs share a head. Final merge messages need an owner review and a post-merge audit.

## Validation and review

- [Review of `08bea91`](https://github.com/im-tnyx/TK-Money/pull/2#issuecomment-7240164992) found that a successful integrity check could be shared by another PR on the same head and that punctuation after a structured credit escaped the scanner. The follow-up separates the App checks, moves exceptions to GitHub's PR merge control and extends structured credit parsing.
- Local Linux Bash and Git passed 142 attribution and freshness fixtures and 13 integrity fixtures. The two new punctuation cases failed with the previous scanner and passed after the fix. Mocked check publication verified separate conclusions, a shared guarded head staying red, and failure on a stale base. The PR records the published head and GitHub workflow evidence.
- Follow-up review and live activation are pending. Merge requires separate owner authorization.

## Handoff

Record the tested head and check evidence. Follow the activation guide after the reviewed workflow reaches `main`.
