# Governance checker

A dependency-free, read-only consistency checker for TK-Money's governance records. It supplements, not replaces, [root instructions](../../AGENTS.md), [Project lifecycle policy](../../.github/PROJECTS.md), [review policy](../../.github/REVIEW_GUIDE.md) and the [attribution and integrity guard](../../docs/commit-attribution-guard.md).

The checker is deliberately not a second task registry, merge gate, Project synchronizer or authority source. The repository's approved task briefs and live evidence remain canonical. See the [implementation receipt](../../.ai/tasks/2026-12-12-ai-governance-checker.md).

## Run

Use the repository's pinned Node version and a Git checkout of the intended repository. The checker reads committed Git objects, not dirty worktree files. It does not fetch, checkout, reset, write Git refs, install dependencies, invoke a shell, call GitHub APIs, read credentials or mutate Project data. Disable lazy Git object fetching; missing objects or refs are not silently accepted.

```bash
node --test scripts/governance/check.test.mjs
node scripts/governance/check.mjs --docs-only --ref HEAD
node scripts/governance/check.mjs --docs-only --ref HEAD --path .ai/current.md
node scripts/governance/check.mjs --snapshot /path/to/local-snapshot.json --ref HEAD
```

Choose exactly one mode. `--ref` accepts HEAD or a full 40-character lowercase commit SHA. Repeat `--path` to replace the default documentation selection with explicit Markdown paths. By default, inspect tracked Markdown under .ai/ and .github/, root and nested AGENTS.md; root AGENTS.md and .ai/current.md must exist.

Docs-only mode checks supported single-line inline relative links and image targets against the exact Git tree, and simple Markdown heading/explicit HTML anchors. Relative path escape, missing regular files/directories and symlink targets are reported. Fenced and inline code examples and external URLs are excluded. This is a limited scanner, not a complete CommonMark/GitHub parser: reference-style links, nested or complex link syntax, setext headings and external/pinned URL destinations are not exhaustively checked. Inspect unsupported constructs manually. A docs-only PASS does not include ownership, lifecycle or validation coverage.

## Assignment snapshot (version 1)

The coordinator supplies a temporary, redacted JSON snapshot, collected from approved task briefs, exact Git refs, current rules/check evidence and canonical Project evidence. Do not commit secrets, credentials or private data. Verify repository identity and fetch/observe the appropriate origin refs separately before running. The checker compares against local refs/remotes/origin/main and refs/remotes/origin/<branch>; those refs are not proof of current remote state. Missing observations, conflicting evidence or incomplete inventory must remain explicit.

The following is a synthetic shape example only; replace placeholder hashes, labels, paths and evidence with verified values. It is not a task assignment, an approval or a claim about a real PR.

```json
{
  "version": 1,
  "main": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "source": "coordinator inventory receipt",
  "inventoryComplete": false,
  "assignments": [
    {
      "taskId": "example-task",
      "assignmentId": "example-session-1",
      "owner": "identified agent/session",
      "mode": "write",
      "state": "Active",
      "branch": "feat/example",
      "head": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
      "base": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "brief": ".ai/tasks/example.md",
      "briefBlob": "cccccccccccccccccccccccccccccccccccccccc",
      "approvalEvidence": "verified owner scope receipt",
      "allowedPaths": ["src/features/example/", ".ai/tasks/example.md"],
      "outcome": "REVIEW",
      "acceptanceVerified": false,
      "validationPolicyEvidence": "current required-check policy receipt",
      "requiredChecks": ["Example check"],
      "checks": [
        {
          "name": "Example check",
          "result": "PENDING",
          "head": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
          "base": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "evidence": "exact-revision check receipt"
        }
      ]
    }
  ],
  "transitions": []
}
```

- Each current task slice has one unique task ID, assignment ID and identified owner; include current blocked reservations and read-only assignments, but not superseded historical writers. Read-only assignments have empty allowedPaths; writer scopes must include their own brief, cannot target main and cannot overlap another writer's branch or literal path/component prefix. Scope strings are literal repository-relative file or directory paths, not glob expressions. List generated/shared paths explicitly. Case follows Git paths; this is not a cross-workspace lock.
- Each brief must be a regular Markdown file under .ai/tasks/ (not the template), present at the assignment head and matching its exact Git blob SHA. Branch/base/head and base ancestry are checked using local Git. The checker re-observes refs at the end; this is not an atomic snapshot.
- Outcomes follow the proposed governance workflow (PASS, REVIEW, PARTIAL, BLOCKED). Required-check names come from the actual applicable policy receipt; if none apply, supply a nonempty noRequiredChecksReason. Include current check rows only, with exact head/base and evidence; result values are PASS, FAIL, PENDING, UNAVAILABLE, NOT_RUN, SKIPPED or N/A. Historical results belong in historical evidence, not the current rows. Required FAIL, UNAVAILABLE, NOT_RUN, SKIPPED or N/A and blocked assignments require BLOCKED. PENDING is a known queued/running required check and may support REVIEW, not PASS or PARTIAL; the caller must verify the supplied check evidence. Missing required-check rows are findings, not assumed pending results. PARTIAL requires all required checks to pass, with only non-blocking evidence incomplete. Supplemental NOT_RUN remains explicit and does not automatically block required-check success. PASS requires accepted criteria, the observed main base and current required PASS rows. Task phase, handoff outcome, individual check result and Project status are separate; checker consistency PASS is not task acceptance.
- inventoryComplete is an explicit coordinator assertion; use false when any current assignment or evidence is missing. The checker cannot discover omitted assignments, prove that the supplied owner approval is authentic, authenticate App-owned check results, inspect other agents' unpublished work, or independently validate a live Project board. The caller must do those checks. A supplied assertion is not authorization.

## Lifecycle transition evidence

The transitions array contains at most one current proposed or observed transition per task. It may be empty when no transition is in scope. Each entry has taskId, from, to, projectSync (VERIFIED or PENDING_SYNC), applied (boolean), and evidence (object with source and disposition). The lifecycle values are Backlog, Ready, In Progress, In Review, Blocked and Done. Dispositions: open, reopened, closed-unmerged, canceled, deferred, completed.

| Target / case | Additional evidence fields |
| --- | --- |
| Ready | Current assignment; scopeApproved, prerequisitesChecked, acceptanceDefined true |
| In Progress | Ready evidence; current Active assignment, implementationStarted true |
| In Review | In Progress evidence; reviewableCandidate and reviewDispositionRecorded true, exact reviewedHead, current base and no BLOCKED outcome |
| Blocked | Nonempty blockerReason, responsibleOwner, nextAction |
| Done | acceptanceVerified true, outstandingAcceptance false, mergeRequired boolean; current assignment if present must support PASS |
| Done, merge-required | mergeAuthorized true, full mergedSha in observed main ancestry; actual PR/tree/authorization verified separately |
| Done, non-merge | Nonempty terminalEvidence |
| Reopened | Backlog |
| Closed-unmerged, canceled, deferred | Backlog or Blocked, never Done |
| Applied transition | VERIFIED Project sync read-back assertion; actual board read must be performed separately |

Use PENDING_SYNC when Project access or verification is unavailable. This checker validates the consistency of supplied fields; it does not make a transition, infer a canonical item or prove a real merge or acceptance.

## Results and trust boundary

JSON output identifies the mode, exact inspected commit, coverage, counts and stable finding codes. Exit 0 = PASS for the explicitly selected checks and supplied evidence; exit 1 = findings; exit 2 = incomplete inventory without findings or unusable input/Git evidence. A missing input mode is not a successful full audit. Snapshot PASS means internally consistent supplied evidence and local Git facts, not permission to act, a complete live security audit or a task-level PASS. Never use this output as an automatic merge, bypass, issue closure, Project write or production activation decision.

The [fixture workflow](../../.github/workflows/governance-fixtures.yml) runs candidate tests and a focused documentation smoke check with read-only repository permissions, no persisted checkout credentials and no privileged environment. It is a supplemental signal, not a trusted required check. No new Project automation, scheduler, App, secret, dependency or ruleset is introduced. Any future trusted enforcement, protection of this checker, automatic evidence collector or Project write integration needs separate owner approval and its own trust-boundary review.
