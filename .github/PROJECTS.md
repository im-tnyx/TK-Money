# GitHub Project tracking

## Project identity and scope

- Repository: `im-tnyx/TK-Money`; owner: `im-tnyx`.
- Delivery Project: [TK Money · Development #3](https://github.com/users/im-tnyx/projects/3), linked to the repository. [Project workflows](https://github.com/users/im-tnyx/projects/3/workflows). Visibility was observed as public on 2026-12-05 at 07:55 UTC; recheck live visibility before relying on that observation.
- GitHub Projects is delivery metadata, not the Expo Go Projects card or an EAS publishing workflow. It does not authorize finance changes, implementation, merges, deployment, issue closure, credential access or protection bypass.
- Live GitHub Issues/PRs, exact refs/checks and approved decisions establish facts and authority. Project fields are a synchronized planning view; the task brief records durable evidence and handoff. Never infer permission from an assignee, label, status, check or review alone.

## Status mapping

| Project Status | Required evidence |
| --- | --- |
| Backlog | Proposed or reopened work; requirements, dependencies or authorization may still be unresolved. |
| Ready | Scope and required decisions recorded, prerequisites checked, acceptance defined; no unassigned ownership assumption. |
| In Progress | Assigned implementation has begun on the verified branch; validation or draft PR work is ongoing. |
| In Review | Reviewable candidate and exact head recorded; acceptance/check limitations and review disposition documented. |
| Blocked | Unresolved decision, dependency, material finding, failed required check or unavailable prerequisite. Record reason, responsible owner and next safe action. |
| Done | Canonical task acceptance verified; merge-required work has separately authorized merge and verified result SHA, with no outstanding applicable acceptance. Non-merge tasks need verified terminal evidence. |

Canceled, deferred, closed as not planned or closed-unmerged work is not Done; preserve its disposition in the Issue/brief. Keep Backlog or Blocked as appropriate until an authorized disposition is recorded. Backlog is the intended status after reopening; verify the actual status and recheck scope, dependencies and ownership before resuming. Do not create an artificial date, sprint or completion to fill an empty field.

## Tracking and checkpoints

1. Read [AGENTS.md](../AGENTS.md), the current pointer and assigned task. Verify repository, branch, issue/PR identity and exact HEAD; detect conflicting ownership.
2. Use the existing tracking Issue as the canonical card; search Project #3 for that exact URL before adding it. Link PRs to the Issue using non-closing references while acceptance is pending. If a standalone PR has no tracking Issue, track that PR rather than creating an unnecessary duplicate. PR item status is not necessarily task status. Read-only assignments stop at inspection and recommendations.
3. At assignment/start, blocker, review transition, handoff and verified completion, read live status and applicable fields. Write only with an authorized Project scope and available capability; update only fields within that scope. Preserve existing Priority, Module, Work Type, Sprint, milestone and assignee unless known evidence or owner direction supports a change. Use Issues and PRs for native labels, assignees and milestones; use Project fields for scheduling metadata.
4. Re-read immediately before a write to detect concurrent owner or agent changes; do not overwrite them. Read back after writing. Record canonical item URL (or Issue URL if item URL is unavailable), previous and confirmed status, UTC time, source evidence, intended/changed fields and sync outcome in the task brief. Reconcile late automation, reopened work and changed PR heads. If verification fails, record `PENDING_SYNC` rather than claiming success.
5. When a needed Project write is unauthorized or capability is unavailable, preserve the existing card, record the intended update and blocker as `PENDING_SYNC`, and communicate it at handoff. Retry only within an authorized write scope when access becomes available. Never request or expose broad tokens, private keys or secret values as a workaround.
6. Follow [post-merge sync](POST-MERGE-SYNC.md) for merged outcomes, or [non-merge completion](POST-MERGE-SYNC.md#non-merge-completion) for verified terminal tasks not requiring merge. Task/check and Project status are separate; use the [status mapping](../.ai/core/workflow.md#status-and-required-check-mapping). Track related device acceptance or security activation separately if still pending. Do not replace the primary current-task pointer to start a parallel documentation slice or overwrite another agent's brief.

## Built-in automation baseline

Observed during the 2026-12-02 IST Project verification; recheck live before relying on this snapshot.

On 2026-12-05, the Project API reported eight workflow records but denied their settings (`Resource not accessible by integration`). The enabled count, filters and transitions below could not be verified live; they remain historical observations, not confirmed current configuration.

| Workflow | Baseline |
| --- | --- |
| Auto-add to project | On; repository TK-Money, filter `is:issue is:open`. Existing unchanged issues are not guaranteed to backfill automatically. |
| Auto-add sub-issues | On |
| Item added to project | On; issues and PRs → Backlog |
| Item reopened | On; issues and PRs → Backlog (changed from Ready) |
| Pull request linked to issue | On; In Progress; agent rechecks actual work/blockers after this event |
| Pull request merged | On; Done for the merged PR item; not proof that a canonical tracking Issue has satisfied task acceptance |
| Auto-close issue | Off; board movement must not close Issues |
| Item closed | Off; closure is not evidence of successful delivery |
| Sync with issue status | Off; keep Project workflow independent of issue state |
| Auto-archive items | Off; preserve evidence and roadmap visibility |
| Code changes requested / Code review approved | Off; agent reconciles review findings and exact head, not approval alone |

The board has Development Board, Product Backlog, Release Roadmap, Current Sprint and Bug Tracker views. Status options include Backlog, Ready, In Progress, In Review, Blocked and Done. All views are projections, not separate task authorities. Issue-only auto-add was the recorded design to avoid duplicating every PR; verify its current setting before relying on it. Track standalone PRs explicitly when necessary and authorized.

## Advanced automation and trust boundary

Built-in automation covers event-driven membership and basic transitions without a repository secret. Agent updates supply semantic decisions and exceptions while work is active. This guide does not enable any new GitHub Actions workflow, scheduler, App or PAT. If deterministic background reconciliation beyond the built-in workflows is necessary, propose a separate scoped decision, verify user-owned Project API support and least-privilege permissions, and test stale/out-of-order events, duplicates, missing item/field, wrong repo, retries, concurrency, and closed-unmerged/canceled cases. A write-capable publisher must run only trusted code, verify exact repository/project/item IDs and event evidence, isolate credentials from untrusted PR content, use bounded idempotent updates and redact sensitive material. Never execute PR-controlled code with Project-write credentials or make Project state a merge gate.

References: [GitHub built-in automations](https://docs.github.com/en/issues/planning-and-tracking-with-projects/automating-your-project/using-the-built-in-automations), [auto-add](https://docs.github.com/en/issues/planning-and-tracking-with-projects/automating-your-project/adding-items-automatically), [Projects API](https://docs.github.com/en/issues/planning-and-tracking-with-projects/automating-your-project/using-the-api-to-manage-projects).
