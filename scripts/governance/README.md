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

Choose one mode. Use `--help` for usage. The default inventory includes all tracked Markdown under .ai/ and .github/, every AGENTS.md and 17 mandatory paths listed in CONTRACTS in check.mjs. These cover root policy, product and security documents, the three scoped instruction files, AI context/router/core/template, review, Project, completion, PR template, guard and checker guides. Deletion of a mandatory path fails even when no link references it. Selected documents must be nonempty regular Git blobs. The scanner checks key ATX headings by level and normalized title and checks canonical relative links between entry points. These structural checks cannot resolve conflicting policy prose.

Repeat `--path` for a focused selection. Applicable contracts still run on selected files. `--ref` accepts HEAD or a full lowercase commit SHA. A focused PASS leaves unselected documentation unverified.

### Task placement and continuity

The template check requires its 18 metadata rows, nonempty values, a Blocked phase, an acceptance criteria bullet under scope, and the contribution and validation tables in their respective sections. Use pipe tables with outer pipes, at least three separator dashes and escaped literal pipes. The check verifies the prompts. Verify actual IDs, approval, exact revisions, contributions and test results from the assignment and live evidence. Historical briefs retain their own layout.

The checker resolves a virtual copy at .ai/tasks/example.md by default. Test the intended destination before copying, including a deeper location when applicable.

```bash
node scripts/governance/check.mjs --docs-only --path .ai/tasks/TEMPLATE.md --template-at .ai/tasks/new.md
node scripts/governance/check.mjs --docs-only --path .ai/tasks/TEMPLATE.md --template-at .ai/tasks/active/new.md
```

Both commands are expected to PASS for the current placement-aware template. The nested simulation rebases destinations before checking them. The simulation writes nothing. Existing and archived documents are scanned at their actual paths. The scanner handles single-line inline relative links and images, angle destinations, quoted link titles, percent decoding, query removal, Git directories, Markdown heading fragments and simple HTML anchors. It rejects root escapes, absolute paths, invalid encoding, symlink and gitlink targets. Fences, inline code examples and external URLs are excluded. Review reference links, nested Markdown, setext headings, non-Markdown fragments and external destinations manually. Actual HTML comments are excluded from rendered-link extraction; a comment opener inside a supported quoted link title remains literal title text and cannot hide following links.

- Ready requires verified owner scope, prerequisites, assigned paths and testable criteria. Start from [root instructions](../../AGENTS.md), [workflow](../../.ai/core/workflow.md), live refs and one canonical brief. Record previous and current contributions, expected HEAD, next action and unknown workspace evidence.
- Test the affected boundaries. For checker changes run fixtures and committed documentation checks. Review net paths and evidence before publication. Record implementer self-review separately from independent review and GitHub approval.
- For a blocker record the affected operation, reason, responsible owner and next safe step. Done requires verified acceptance, applicable delivery or terminal evidence and authorized reconciliation under the [completion guide](../../.github/POST-MERGE-SYNC.md). No automatic transitions.

## Assignment snapshot (version 2)

Snapshot v2 is for assignment/publication coordination, not routine agent startup or repository context discovery. An authorized incoming agent may reconstruct context and prepare/test a candidate in an isolated workspace without claiming active remote writer ownership. Keep historical UNKNOWN evidence explicit; the existing Blocked/BLOCKED writer-state checks and required-check mapping are unchanged. Record previous/current agent work and contribution history in the existing task brief, not in a new registry. The optional Stage 3 receipt below does not replace those fields.

The coordinator supplies a temporary, redacted version 2 JSON snapshot, collected from approved task briefs, exact Git refs, current rules/check evidence, writer assignments, shared-file reservations and canonical Project evidence. Version 1 is deliberately rejected with INVALID_SNAPSHOT: it lacks the approved baseline, delivery scope and ownership evidence needed for actual diff validation. Reconstruct those fields from verified evidence; do not just change the version number. No persisted second registry or package dependency is introduced. Do not commit secrets, credentials or private data. Verify repository identity and fetch/observe the appropriate origin refs separately before running. The checker compares against local refs/remotes/origin/main and refs/remotes/origin/<branch>; those refs are not proof of current remote state. Missing observations, conflicting evidence or incomplete inventory must remain explicit.

The following is a synthetic shape example only; replace placeholder hashes, labels, paths and evidence with verified values. It is not a task assignment, an approval or a claim about a real PR.

```json
{
  "version": 2,
  "main": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "source": "coordinator inventory receipt",
  "inventoryComplete": false,
  "coordination": {
    "coordinator": "identified coordinating owner",
    "evidence": "verified coordinator assignment inventory",
    "shared": []
  },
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
      "deliveryPaths": ["src/features/example/", ".ai/tasks/example.md"],
      "assignmentBase": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "assignmentBaseEvidence": "verified assignment-start head and scope receipt",
      "ownership": {
        "kind": "initial",
        "evidence": "verified current writer assignment",
        "workspace": "clear",
        "workspaceEvidence": "verified workspace/competing-writer observations"
      },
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

## Actual committed diff and coordination

For every write assignment, supply both scopes and their verified Git baselines:

| Field | Meaning |
| --- | --- |
| base | Approved delivery base (ancestor of candidate and observed main) |
| deliveryPaths | Cumulative approved delivery scope, including previous approved slices on this candidate |
| assignmentBase | Actual verified head at the beginning of the current writer assignment, after any separately approved base reconciliation |
| assignmentBaseEvidence | Receipt tying that head to the approved assignment and scope; never reset it to hide later changes |
| allowedPaths | Current writer's narrower literal paths, including its brief; must be contained within deliveryPaths |

The checker verifies base -> assignmentBase -> head ancestry, then compares base-to-head net committed changes to deliveryPaths and assignmentBase-to-head net committed changes to allowedPaths. Earlier approved changes can remain outside a later narrower assignment; they must still be inside deliveryPaths. NUL-delimited Git diff, rename detection disabled, checks additions, deletions, modifications, mode-only changes and both rename endpoints. Spaces and literal brackets are supported; control characters, invalid UTF-8 and unavailable diff evidence fail closed. The check is a net-tree comparison, not a per-commit audit of transient/reverted edits, semantic/hunk authorization, uncommitted changes or history provenance. A synchronized base or scope change requires explicit evidence and a new verified checkpoint, not a silently moved baseline.

The ephemeral coordination object names the coordinator and provenance. Every current writer or blocked reservation touching .ai/current.md, package.json, package-lock.json or .github/workflows needs a matching exact shared-path reservation in coordination.shared: each row has path, assignmentId and nonempty evidence of the coordinator's decision. Add other common files/directories (generated paths, shared contracts, lockfiles, tests) as reservations when applicable. No overlapping reservations, orphan reservations or conflicting writer claims. The coordinator assigns one writer at a time; another writer may investigate read-only. Before publication/integration, re-observe the exact heads and reconcile shared changes without overwriting branch-owned checkpoints. Sequence overlapping deliveries; never silently copy a stale shared router or lockfile from a frozen source. The checker reports net delivery path/prefix collisions among current write assignments separately from current allowed-path overlap; these are conservative integration findings, not proof of actual simultaneous edits. Read-only frozen references do not reserve paths or participate as writers. Do not disguise an active writer as a reference to clear a finding.

Every writer supplies ownership.kind (initial or transfer), ownership.evidence (verified assignment), ownership.workspace (clear, preserved, unknown, conflict) and ownership.workspaceEvidence. Clear means verified no competing unpublished changes; preserved means the preserved work has been reconciled and safe takeover established, not merely saved somewhere. Unknown/conflict requires Blocked/BLOCKED. A transfer also needs ownership.previous containing assignmentId, owner, disposition (Released or Replaced by owner), and evidence. The previous assignment ID must be distinct and absent from the current assignment inventory. The coordinator verifies real release/replacement, authority, current worktree, prior unpublished changes and exact refs outside this checker. A transfer receipt or matching expected head is not an atomic cross-workspace lock. Recheck the assignment and expected head immediately before a non-force compare-and-swap publication and read back the result; if they move or ownership becomes uncertain, stop writes and preserve both workspaces. No force push, cleanup, new PR or branch creation follows from this protocol.

Important finding codes: OUTSIDE_DELIVERY_SCOPE, OUTSIDE_ASSIGNMENT_SCOPE, INVALID_ASSIGNMENT_BASE, DIFF_EVIDENCE_UNAVAILABLE, INVALID_CHANGED_PATH, DELIVERY_PATH_OVERLAP, DELIVERY_PREFIX_CONFLICT, MISSING_SHARED_RESERVATION, SHARED_WRITER_CONFLICT, OVERLAPPING_SHARED_RESERVATION, ORPHAN_SHARED_RESERVATION, INVALID_WRITER_EVIDENCE, INVALID_TRANSFER, PREVIOUS_ASSIGNMENT_STILL_PRESENT and UNRESOLVED_WRITER_STATE. All findings require evidence-based reconciliation; none can be waived by changing the snapshot to omit a writer. An internally consistent blocked assignment is not permission to write or a task PASS. Actual ownership, completeness and authority remain externally verified assertions.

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

## Optional Stage 3 Project reconciliation receipt

Snapshot **version 2 remains version 2**. Existing snapshots and transition checks are unchanged. A coordinator may add `projectReconciliations`, an optional array of **temporary, redacted assertions** for current tasks in `assignments`. It is not a task registry, live Project client, write plan executor or historical migration requirement. Omitting it does not claim that Project #3 was audited. Each row must use an existing `taskId`; duplicate tasks or canonical resources are findings. The checker compares its supplied fields only and labels external verification `REPORTED` because it cannot authenticate the source.

```json
{
  "taskId": "example-task",
  "resource": { "kind": "pr", "key": "https://github.com/im-tnyx/TK-Money/pull/45" },
  "discovery": { "activeComplete": true, "archivedComplete": true, "creationPlanned": false,
    "matches": [{ "resourceKey": "https://github.com/im-tnyx/TK-Money/pull/45", "itemAlias": "PR 45 tracking item", "archived": false }] },
  "lifecycle": { "from": "In Review", "to": "Blocked", "blockerReason": "required evidence pending",
    "responsibleOwner": "scope owner", "nextAction": "review exact check receipt" },
  "fields": { "risk": "Medium", "approval": "Pending", "evidence": "Local verified" },
  "sync": { "state": "PENDING", "desired": { "Status": "Blocked" }, "observed": { "Status": "In Review" },
    "pendingFields": ["Status"], "lastSuccessfulAt": null, "latestAttemptAt": "2026-12-23T10:00:00Z",
    "latestAttemptResult": "UNKNOWN", "readBackAt": null },
  "externalVerification": "REPORTED",
  "publicReceipt": "PR 45 tracking item; latest attempt unverified, Status pending"
}
```

This example is synthetic and must not be pasted as an actual Project receipt. `resource.kind` is issue, pr or draft; Issue/PR keys are canonical public `im-tnyx/TK-Money` or, after the [verified rename](../../docs/REPOSITORY-IDENTITY.md), `im-tnyx/tnik` GitHub URLs of the matching type, while a draft key is a stable non-path task ID. Enumerate all active and archived pages externally before setting both discovery flags true. Matches are redacted aliases, never raw private node IDs. An archived match prevents creation. Zero matches permits a separately authorized creation only after complete discovery; this checker never creates anything. Ambiguous matches fail. Actual inventory completeness and canonical identity must be verified through authenticated read-only access.

The six `lifecycle` statuses match [Project policy](../../.github/PROJECTS.md#stage-3-lifecycle-and-completion-contract). Forward jumps may omit intermediate statuses only when each omitted prerequisite is evidenced: Backlog requires the Ready scope fields before later states, Backlog or Ready requires implementation evidence before In Review or Done, and a direct jump to Done from an earlier state requires review evidence as well as all Done gates. A Blocked exit needs `blockerResolved: true`, a nonterminal `previousStatus` and a return to that status or Backlog. Done cannot transition directly to Blocked; reopening Done to Backlog requires `reopened`, `scopeReassessed` and `ownershipReassessed` true. Ready requires `scopeApproved`, `prerequisitesChecked`, `acceptanceDefined`; In Progress requires `scopeApproved`, `implementationStarted`; In Review requires `reviewableCandidate` and full `reviewHead` matching the assignment head. Blocked requires blocker reason, responsible owner and next action. For Approved, supply `ownerDecision` and full `approvedHead` equal to `reviewHead`; this remains an unauthenticated assertion. `previousRisk` High/Critical can be lowered only with a nonempty `ownerRiskDecision` assertion. Hosted/Operational verified require corresponding `hostedVerified`/`operationalVerified` assertions. Rejected approval cannot accompany a progressing state.

Done additionally requires `implementationComplete`, `technicalAccepted`, `securityAccepted`, `acceptanceComplete`, `outstandingAcceptance: false`, and completed applicable post-merge/operational gates. For merge-required work add `mergeRequired: true`, `merged: true`, `ownerMergeAuthorized: true`, `postMergeVerified: true`; for non-merge work set `mergeRequired: false` and verify terminal evidence externally. Approved or Not required approval and evidence beyond Not run/Incomplete are necessary classifications, never sufficient proof. Within a Snapshot v2, a Done receipt must also agree with the matching assignment's Active state, PASS outcome, verified acceptance, current base and successful required checks even when `transitions` is empty. The prior `transitions` checks continue to apply independently; do not put contradictory statements in the two arrays.

`sync.desired`/`observed` contain only Status, Risk, Approval or Evidence classifications. Every present value must have that field's allowed scalar classification; a missing observed key differs from a valid value. `pendingFields` must equal the field names whose observed values differ from desired; recompute from a fresh read before retry so a partially applied write is not replayed. `SYNCED` needs a SUCCESS attempt, no pending fields, complete discovery, a typed observed Status matching `lifecycle.to`, and a read-back at or after the attempt, with `lastSuccessfulAt` equal to that read-back time. Risk/Approval/Evidence read-back is required when in `desired`; otherwise those fields may be omitted until deployed. A no-op reconciliation may be SYNCED after actual current Status read-back. FAILED requires a FAILED attempt and outstanding fields. PENDING may have a SUCCESS or UNKNOWN attempt awaiting verification, or null attempt time/result if no write was authorized or attempted; it must name outstanding fields or a supported `pendingReason`: `SCHEMA_UNAVAILABLE`, `ACCESS_UNAVAILABLE`, `DISCOVERY_INCOMPLETE`, `READBACK_UNAVAILABLE`, or `CONFLICT`. A claimed read-back contradicts `READBACK_UNAVAILABLE`; complete discovery contradicts `DISCOVERY_INCOMPLETE`. Retain any earlier last success. READ_ONLY requires no attempted write or desired fields; it does not certify sync. UTC timestamps use ISO 8601 `Z`. The checker checks chronology and consistency, not the actual API response or read-back. No status may be claimed Done while its required sync is pending.

Public fields use field-specific validation. `taskId` is a bounded letter-led identifier with alphanumeric segments separated by `.` or `-`; a draft key must be that task ID. A matched alias must name the exact public PR/Issue number in its canonical URL (`PR 45` and `PR #45` are supported), or the exact draft task ID. A match's `resourceKey` must equal the canonical resource key. `publicReceipt` is a short ASCII summary; `blockerReason` and `nextAction` have shorter summary limits; `responsibleOwner` is a short public label or GitHub login. Decision, technical-review, terminal and risk-decision fields accept a short public summary or a canonical public TK-Money Issue/PR link with an optional comment/discussion fragment. Optional lifecycle status, SHA and boolean fields are typed even when their transition does not require them. Unsupported encodings, secret-like tokens, nested or unrecognized record keys are rejected without echoing values. These grammars cannot recognize every private fact or unpadded encoding. Inspect the entire receipt and surrounding PR/task content semantically before publication. Never put raw API output, credential values, private draft bodies, sensitive metadata or operational evidence locations into the temporary snapshot or public files. A SHA or hash does not substitute for approval or evidence authenticity. A local PASS does not attest actual Project state, full external discovery, owner approval, field-level read-back, writer exclusivity or operational acceptance. An authenticated reader and the owner must verify those boundaries separately. Finding diagnostics include only code and record location, not receipt contents.

## Results and trust boundary

The selection field distinguishes inventory and focused scans. Zero-based blockedAssignments and unavailableChecks identify supplied BLOCKED outcomes and UNAVAILABLE check rows even on a consistent audit. An INCOMPLETE report cannot establish coverage. For MISSING_DOC inspect the path and Git mode. For MISSING_HEADING, MISSING_AUTHORITY_LINK or INVALID_TEMPLATE_FIELD inspect the expected section, target or row. For BROKEN_LINK and BROKEN_ANCHOR check the source line and resolved target, including the simulated destination when source is the template.

JSON output identifies the mode, exact inspected commit, coverage, counts and stable finding codes. Exit 0 = PASS for the explicitly selected checks and supplied evidence; exit 1 = findings; exit 2 = incomplete inventory without findings or unusable input/Git evidence. A missing input mode is not a successful full audit. Snapshot PASS means internally consistent supplied evidence and local Git facts, not permission to act, a complete live security audit or a task-level PASS. Never use this output as an automatic merge, bypass, issue closure, Project write or production activation decision.

The [fixture workflow](../../.github/workflows/governance-fixtures.yml) runs candidate tests and a focused documentation smoke check with read-only repository permissions, no persisted checkout credentials and no privileged environment. It is a supplemental signal, not a trusted required check. No new Project automation, scheduler, App, secret, dependency or ruleset is introduced. Any future trusted enforcement, protection of this checker, automatic evidence collector or Project write integration needs separate owner approval and its own trust-boundary review.

## Review remediation and coverage

Structural checks ignore HTML comments across lines, fenced and indented examples and raw pre/script/style/textarea blocks. Finding line numbers retain original source positions. This limited scanner supports top-level ATX headings, pipe tables and inline links. It does not implement CommonMark container parsing, reference links, arbitrary HTML visibility/CSS, multiline inline-code spans or general escaped Markdown punctuation beyond detecting escaped link openers. Keep governance contracts in supported top-level prose. Unsupported constructs require manual review and must not be relied on as evidence.

CONTRACTS is the single code-owned inventory for required paths, headings and authority destinations. Deliberate restructuring requires a reviewed update to the inventory, inbound destinations and fixtures in the same change. Do not derive mandatory paths from files that happen to exist, which would conceal deletions. Template prompts remain code-owned alongside that inventory.

Use repeatable --task paths to inspect actual modern task records explicitly, for example --docs-only --task .ai/tasks/new.md. This checks the existing template metadata labels, populated values and scope/checkpoint/validation/handoff sections. It does not prove the values are current, non-placeholder, authentic or operationally accepted. Select records from the verified current assignment. Historical and archived records continue receiving link validation without a template retrofit. Snapshot v2 remains the mechanism for revision, scope, lifecycle and coordination assertions.

The current workflow runs fixtures and a focused two-document smoke scan. A focused PASS leaves the full inventory unverified. Recommended future CI rollout, requiring separate workflow authorization, is to publish the full scan JSON and exit result as a supplemental read-only signal first, retain all inherited findings, obtain scoped corrections from each writer, then make full-inventory success an acceptance criterion only after a clean baseline is verified. Never hide findings with exclusions or translate findings into success.

### Historical documentation findings

Earlier scans found the SSH login-context brief pointing at a relocated diagnostic task. The owner-authorized correction now targets ../archive/2026/2026-12-06-codespaces-ssh-context.md. Its archive retains delivered-work evidence and open runtime acceptance.

Earlier raw nested template copies produced seven policy link failures, four workflow, two review and one completion. Placement-aware copying now rebases those destinations and the usage link. Raw nested copying remains unsupported. The current commands below pass at both supported depths.

## Placement-aware task copies

The template now opts into placement-aware copying with an explicit marker. Use placeTaskTemplate from check.mjs to create a copy, passing its intended repository-relative destination. The function adjusts supported inline relative destinations from the template directory to the destination directory and preserves fragments. It does not write files. The --template-at simulation uses exactly this transformation before validating every resolved link and anchor against committed objects. Unmarked historical templates still simulate raw copying.

For example, run this from the repository root and redirect the output to the approved new brief path. Fill in the prompts, then commit and validate the actual task record with --task.

```bash
node --input-type=module -e 'import {readFileSync} from "node:fs"; import {placeTaskTemplate} from "./scripts/governance/check.mjs"; process.stdout.write(placeTaskTemplate(readFileSync(".ai/tasks/TEMPLATE.md","utf8"), ".ai/tasks/active/example.md"));'
node scripts/governance/check.mjs --docs-only --template-at .ai/tasks/new.md
node scripts/governance/check.mjs --docs-only --template-at .ai/tasks/active/new.md
```

Same-depth output retains original links. Nested output rebases the four workflow, two review and one completion destination plus the usage link. Raw nested copying is unsupported. No external-link substitution or link-validation exemption is used. The previously proposed SSH archive correction is now applied under owner authorization. The template is a protected path and requires the existing independent review and human-owner integrity exception procedure if applicable. This does not authorize merge or bypass.

## Supported inline links and source preservation

Validation and transformation share one extractor. It recognizes single-line inline links and images with simple labels, ordinary non-whitespace destinations or angle destinations, optional single-quoted or double-quoted titles, and whitespace around the destination/title. Nested labels, balanced parentheses in destinations, reference links, multiline constructs and arbitrary HTML remain unsupported and unchanged by the transformer.

The extractor exposes original destination offsets and syntax metadata. Targeted replacements preserve every byte outside transformed destinations, including CRLF, labels, angle delimiters, titles and surrounding whitespace. Fenced/indented examples, single-line code spans, HTML comments, pre/script/style/textarea blocks and escaped link openers are excluded. Relative path changes preserve query and fragment suffixes and trailing directory semantics. Encoded paths are decoded for safety and encoded for the resulting relative destination. Fragment-only and query-only local references remain unchanged, as do external URLs and unsafe destinations. Unsafe supported targets still fail validation.

Fence recognition follows the supported top-level portion of [CommonMark 0.31.2 fenced code](https://spec.commonmark.org/0.31.2/#fenced-code-blocks). Up to three leading spaces, at least three matching backticks or tildes, and a closing run at least as long are supported. Backtick info-strings cannot contain backticks. Fence info-strings and contents cannot enter comment state. Fences inside comments remain comment content. Container/list nesting and tab-expanded indentation require manual review.

Independent reviewer artifacts were unavailable in this workspace. The implementation agent reconstructed fourteen assertions from the reported defects, reproducing five PASS and nine FAIL before correction and fourteen PASS afterward. These are reconstructed reproductions, not a claim to have executed the original unavailable harness. Linux evidence does not establish Windows compatibility. The historical Windows symlink EPERM limitation remains separate.

The supported single-line code-span masker compares complete backtick runs and closes a span only with an equal-length run, as described by [CommonMark code spans](https://spec.commonmark.org/0.31.2/#code-spans). A longer run cannot consume a later rendered link. During placement, path segments encode Markdown delimiters such as parentheses, so a decoded `%29` stays a destination character after relocation. Query, fragment, angle and title syntax is preserved. This correction was verified on Linux; Windows behavior remains untested.

### Project records across a rename

Use one GitHub repository name in each public record. Include the numeric fields `resource.repositoryId` (1475367706) and `resource.ownerId` (271889561) whenever the new name appears, including evidence links. A receipt using the old name alone can still be read without those fields. A PR or issue cannot be entered twice using both URLs. Preserve the original bytes of historical records. The offline syntax check gives no authority to write to GitHub. Verify live provider results separately.
