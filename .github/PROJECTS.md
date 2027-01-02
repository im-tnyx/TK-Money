# GitHub Project tracking

## Project identity and scope

- Repository `im-tnyx/TK-Money` belongs to `im-tnyx`. For a future rename, verify the [same repository and owner](../docs/REPOSITORY-IDENTITY.md) and reconcile existing active and archived items before any write. Check the live auto-add filter separately.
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

## Stage 3 lifecycle and completion contract

Keep these six live Status options. The ordinary route is Backlog → Ready → In Progress → In Review → Done, but Done is a verified completion outcome, not an automatic merge result. Backlog → Ready requires a scoped owner decision, identified owner, dependencies checked and acceptance criteria. Ready → In Progress requires actual authorized implementation start. In Progress → In Review requires an exact reviewable head and stated validation limits. Review findings can return In Review → In Progress. Reopening returns to Backlog with scope and ownership reassessed. A direct status jump needs the same evidence as each omitted prerequisite; do not use it to skip acceptance.

Blocked can interrupt any nonterminal state. Record the prior state, blocker, responsible owner and next action in the canonical task/Issue/PR. A merge, linked PR, reopening, passing check or workflow event cannot clear a legitimate Blocked state. On verified blocker resolution, return to the recorded prior nonterminal state or Backlog for fresh triage; recheck the current item immediately before a write. Done can remain Done or reopen to Backlog with scope and ownership reassessed; it cannot jump directly to Blocked. A merged PR with pending device, security, owner or operational evidence remains Blocked, even if a built-in workflow sets its PR card to Done. Reconcile the PR card and canonical Issue independently. Do not treat Project Status, GitHub Issue state, task phase and check result as the same fact.

Completion has separate gates: (1) implementation and exact-head local validation, (2) independent technical review, (3) applicable security acceptance including attribution and integrity disposition, (4) scope-specific owner approval, (5) separately authorized and verified merge when required, (6) post-merge checks and Project read-back, and (7) applicable operational/device acceptance. The Project item reaches Done only when every applicable gate is evidenced and no required synchronization or acceptance is pending. Phase 7.2/7.3 remain NOT_RUN until genuine applicable post-merge operations. A documentation, checker or Project-consistency PASS is not evidence that those phases ran. For a non-merge task, record verified terminal evidence and why merge/post-merge gates do not apply.

## Risk, Approval and Evidence classifications

The owner approved this **repository contract**, not a live Project schema change. The read-only 2026-12-23 field inventory has 19 fields and no Risk, Approval or Evidence field. Before any field write, the owner must separately approve the actual Project schema/option changes and the writer must read it back. Do not reuse Priority, Module, Work Type or Sprint as a substitute or create duplicates. Until then, record classifications and their supporting sources in the existing task brief; Project field synchronization remains pending where required.

| Proposed field | Allowed classification | Authoritative source and invalid combination |
| --- | --- | --- |
| Risk | Unassessed, Low, Medium, High, Critical | Owner/security assessment scoped to the actual work. High/Critical cannot be silently lowered; a specific owner risk decision is required. Priority is scheduling, not risk. |
| Approval | Not required, Pending, Approved, Rejected | A scope-specific owner decision, and for exact-head review the applicable SHA and decision link. An agent or field selection cannot grant approval. Rejected work cannot be Ready, In Progress, In Review or Done. |
| Evidence | Not run, Local verified, Hosted verified, Operational verified, Incomplete | The actual environment and source-specific receipt. Local checks cannot become hosted or operational evidence. Operational verified requires real applicable operations. Not run/Incomplete cannot support Done. |

These are classifications, not additional lifecycle states or free-text proof. Record independent technical review and security acceptance separately from owner approval. A new PR head invalidates head-specific review and approval. An unsupported or unavailable field remains pending; do not guess option IDs or silently weaken a classification. The task brief retains links, scope, source, exact revision, limitations and approval provenance. The checker can only test consistency of **reported** classifications, never authenticate their source.

## Complete discovery and deterministic reconciliation

1. Verify repository, owner, branch and exact head, current writer scope and available Project capability. Enumerate every page of both active and archived items and current field definitions/options. If either inventory is incomplete or unavailable, stop creation and mark reconciliation pending. Do not mistake an issue-only auto-add filter for a complete inventory.
2. Match an Issue or PR by its canonical GitHub content identity/URL; match a draft by stable task ID plus title and approved scope. Search both active and archived records. Reuse a unique match, including an archived match; do not recreate it. Keep related PR and parent Issue items distinct. For zero matches, create only under a separately authorized Project write scope after complete discovery. Ambiguous or duplicate matches require owner disposition; do not delete, merge or archive them automatically.
3. Read the canonical item and current fields. Compare each desired value with the current value; omit no-op writes. Preserve unrelated planning fields and another writer's changes. Re-read immediately before each authorized update and stop on a conflict or changed head. Treat requests as potentially partial: an API success, timeout or error is not a transaction receipt.
4. Read back **each** intended field and compare exact values. Record successful fields and remaining fields separately. On timeout, partial response or failed read-back, retain pending status. On retry, rediscover the item and schema, re-read current values, recompute the minimal remaining delta and never replay a creation merely because its response was ambiguous. Use bounded retries only within the original authorization; permission/schema conflicts need owner resolution.
5. Keep `last successful sync` (the last complete field read-back time) separate from `latest attempt` (time/result). `SYNCED` requires a current, typed Status read-back matching the asserted lifecycle and all intended field values; a verified no-op reconciliation can also succeed when that current Status was read. Risk, Approval and Evidence read-back is required for each field included in the authorized update, and remains optional when the live field is not deployed. `PROJECT_SYNC_PENDING` covers unattempted/ambiguous/partial reconciliation with outstanding fields or a recorded schema, access, discovery, read-back or writer-conflict blocker. `FAILED` records a definite failed attempt with pending fields, and `NOT_APPLICABLE_READ_ONLY` means no Project write was requested. The existing `PENDING_SYNC` shorthand remains compatible. A read-only observation does not advance last success. No required pending synchronization can support overall Done.

For public receipts use a sanitized Project alias, permitted public Issue/PR URL, UTC times, reviewed SHA, actor, classifications, limitations and next authorized action. Raw Project/item/field/view/workflow IDs, deep item or view URLs, credentials, private draft content, evidence locations/digests, sensitive financial/backup metadata and operational paths do not belong in public task files, PR text, logs or artifacts. A hash of a private identifier is still an identifier and does not prove approval. Keep raw API data transient; scan proposed public output and review all matches semantically. If safe disclosure is impossible, retain a sanitized pending receipt. A reported field value or read-back assertion is not independent authentication.

The current Project API exposes five views and eight workflow records but returns `Resource not accessible by integration` for every workflow setting. The historical table below is **not** current configuration evidence. The owner should inspect the Project #3 Workflows UI read-only: record each enabled rule, trigger, filter and status effect; check item added, reopened, PR linked and PR merged against an existing Blocked item; identify whether the UI offers a blocker condition; verify auto-close, issue-status sync and auto-archive; compare with the historical table and report discrepancies. Do not perform a synthetic merge or change settings under this Stage 3 assignment. Any unconditional transition that can overwrite Blocked needs a separate owner decision before configuration change. A read-only policy statement cannot prevent GitHub's built-in automation from firing.

## Tracking and checkpoints

1. Read [AGENTS.md](../AGENTS.md), the current pointer and assigned task. Verify repository, branch, issue/PR identity and exact HEAD; detect conflicting ownership.
2. Use the existing tracking Issue as the canonical card; search Project #3 for that exact URL before adding it. Link PRs to the Issue using non-closing references while acceptance is pending. If a standalone PR has no tracking Issue, track that PR rather than creating an unnecessary duplicate. PR item status is not necessarily task status. Read-only assignments stop at inspection and recommendations.
3. At assignment/start, blocker, review transition, handoff and verified completion, read live status and applicable fields. Write only with an authorized Project scope and available capability; update only fields within that scope. Preserve existing Priority, Module, Work Type, Sprint, milestone and assignee unless known evidence or owner direction supports a change. Use Issues and PRs for native labels, assignees and milestones; use Project fields for scheduling metadata.
4. Re-read immediately before a write to detect concurrent owner or agent changes; do not overwrite them. Read back after writing. Record a sanitized item alias and permitted Issue/PR URL, previous and confirmed status, UTC time, source evidence, intended/changed fields and sync outcome in the task brief. Do not publish a raw/deep Project item URL. Reconcile late automation, reopened work and changed PR heads. If verification fails, record `PENDING_SYNC` rather than claiming success.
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
