# Task routing and multi-agent handoff

This is the operational guide for the existing [root instructions](../../AGENTS.md). It does not relax authorization, security, privacy, Git, publication or review policy. Roles are responsibilities, not fixed tools or agent brands.

## Context and authority

1. Verify repository, assigned branch, exact HEAD, base, and working-tree state where available. For connector-only work, verify remote refs and explicitly mark local inspection unavailable.
2. Read root and applicable nested AGENTS, [current router](../current.md), the assigned task brief, and only the relevant source/configuration, canonical contract/ADR, tests and domain rules.
3. Current source/config establishes executable behavior; approved product decisions and accepted ADRs define intended behavior. Live Issue/PR/checks establish delivery and review state; Project #3 provides planning metadata. A task brief records execution context. Historical evidence is not current truth. Surface conflicts and verify before acting; do not silently choose stale instructions.
4. Owner instruction authorizes the bounded scope. New features, unapproved product-visible UI/UX changes, finance contracts, persistence migrations, identity, cloud/data transfer and other scope expansions require a recorded owner decision. Routine implementation, tests and corrections within an approved boundary do not require repeated permission. A tracker, proposed design, old receipt or green check alone grants no write/merge/release authorization.

## Routing and coordination

- Use one coordinating owner for shared integration, and one implementation owner per independently reviewable slice. The coordinator records assignments and dependencies, and is the sole writer of shared routing files, lockfiles or common contracts unless a specific transfer is recorded.
- Each parallel slice has its own brief, verified base SHA, branch and non-overlapping allowed write paths. Use isolated local worktrees where applicable. Check overlapping paths (including parent-directory scope, generated files, shared tests, lockfiles and docs). Sequence dependent slices or assign one writer for shared paths.
- Branch-specific assignments stay with their existing owner. Never overwrite another branch's current checkpoint merely to synchronize main. Re-read the branch/PR and changed paths immediately before writing; if refs or scope moved, reconcile first. Preserve unrelated local and remote work. No force push, branch deletion or cross-branch publication without separate authorization.
- Reviewers may inspect and record findings; source changes require recorded implementation ownership. A reviewer who implements the change is not independent for that change. Record reviewer relationship, reviewed exact SHA and findings. Formal GitHub approval is a separate recorded event; owner merge authorization remains separate.
- On handoff, record outgoing/incoming owner, last implementation SHA and agent, latest observed HEAD, allowed paths, remaining acceptance, unresolved findings, validation provenance, Project sync and one concrete next action. Incoming agent independently verifies live refs and ownership before writing. If ownership/unpublished work cannot be verified, stay read-only.

## Compact checkpoints and evidence

Use [the task template](../tasks/TEMPLATE.md). Maintain one current checkpoint per slice, with a concise router, stable brief links, and historical detail in evidence/archive or immutable Git revisions. Suggested (not enforced) targets: router 2–5 KB, current brief 5–15 KB. Larger evidence is allowed; never truncate material evidence for size. Do not append a transcript or turn historical next actions into active instructions. Mark copied records HISTORICAL, pin links to exact revisions where useful, retain source SHA and provenance, and preserve unresolved acceptance in a live brief. Retain stable existing paths/anchors or update and verify dependent links before relocation. Archive only after verified delivery/completion and retained follow-up reconciliation; merged delivery and task acceptance are distinct.

## Validation and review

Use the smallest meaningful validation for the affected change; no blanket new gates. Follow [review guide](../../.github/REVIEW_GUIDE.md), [PR template](../../.github/PULL_REQUEST_TEMPLATE.md) and applicable current branch rules. Documentation: verify paths, links, scope, whitespace and Issue Forms if touched; run git diff --check when available. UI/navigation: regression, shared tokens, same-state visual comparison, Android/iOS and accessibility as applicable. Financial contracts: exact arithmetic, determinism, atomicity, rounding and failure/retry/recovery. Persistence/identity/data boundaries: compatibility, privacy/access, migration/rollback, failure and recovery; distinguish synthetic from real/native acceptance. Dependencies/native/CI: affected build/config/security, platform compatibility, artifact provenance and trusted runner evidence. Use source-specific documented tests; no unsupported tooling or new native activation implied.

Record actual tested SHA/environment, required-vs-supplemental status from live policy, PASS/failure/not-run and whether a failed security check found a concrete issue or failed before analysis. Prior evidence is scoped to the revision tested. When HEAD moves, revalidate affected areas and check current required gates. Use these handoff outcomes (separate from tracker lifecycle and formal review):

| Outcome | Meaning |
| --- | --- |
| PASS | All applicable acceptance and required gates verified; blocking findings resolved or validly dispositioned. No false independent review or authorization claim. |
| REVIEW | Candidate awaits review or a pending required check/decision without a failed gate. Not merge-ready. |
| PARTIAL | A documented subset is verified; applicable non-blocking evidence remains incomplete. |
| BLOCKED | Failed/unavailable required gate, unresolved blocker, ownership ambiguity or missing required authorization prevents safe progress or merge. |

Use the most restrictive applicable result: BLOCKED > PARTIAL > REVIEW > PASS. Never use PARTIAL to conceal a failed required gate. Reconcile the existing canonical Project item using [PROJECTS.md](../../.github/PROJECTS.md); record PENDING_SYNC if capability, authorization or verification is missing. Follow [post-merge sync](../../.github/POST-MERGE-SYNC.md). No automatic merge, issue closure, release, signing activation or protection bypass.

## Merge authorization

Follow [root Git and publication rules](../../AGENTS.md#git-and-publication) and [pre-merge confirmation](../../.github/REVIEW_GUIDE.md#pre-merge-owner-confirmation). Present the exact PR/revision, scope, validation, review, remaining gates and merge route, then obtain separate owner permission. Only an authorized normal non-bypass merge with all gates satisfied may be executed by an agent. Material changes invalidate confirmation. Eligible integrity-only bypass is performed personally by the human owner in GitHub's UI under existing guard policy; agents never perform or automate any bypass, even using owner credentials. No auto-merge or alternative route to evade checks.
