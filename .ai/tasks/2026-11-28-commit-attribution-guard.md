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
| PR | [Implementation branch](https://github.com/im-tnyx/TK-Money/tree/ci/commit-attribution-guard) |

## Required context

The [repository policy](../../AGENTS.md#git-and-publication) keeps agent records in task notes and prohibits automated AI self-credit in Git and PRs. The source pattern is the [Tio-Workspace attribution guard](https://github.com/im-tnyx/Tio-Workspace/blob/f2e8b72d27faa10a4d6ca8af2e8c61d24ffcc950/docs/26-COMMIT-ATTRIBUTION-GUARD.md).

## Scope and decisions

- Add the scanner, freshness and integrity scripts, regression fixtures, and the trusted, advisory and post-merge GitHub Actions workflows.
- Document App installation, trusted environment, rollout, evidence and maintenance in the [activation guide](../../docs/commit-attribution-guard.md). Keep the App and ruleset as owner-controlled settings.
- Reuse App ID `5032971`. Allow exact PR and head approval for changes to guarded paths. Apply the attribution policy to every PR checked by the scanner.
- Acceptance requires passing fixtures, App-owned success and failure on disposable PRs, and a strict App-pinned check on the active `main` ruleset. Final merge messages need an owner review and a post-merge audit.

## Validation and review

- Local Linux Bash and Git against the verified GitHub main baseline. Attribution and freshness fixtures passed (138/138). Guard-integrity fixtures passed (15/15). Workflow YAML, shell syntax, simulated App check result handling and documentation links passed.
- The implementation PR records the tested published head. Live App check runs and requiredness remain pending activation.
- Independent review pending. Merge requires separate owner authorization.

## Handoff

Record the tested head and check evidence. Follow the activation guide after the reviewed workflow reaches `main`.
