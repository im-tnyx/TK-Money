# AI governance v2 — context routing and task lifecycle

| Field | Value |
| --- | --- |
| Task phase | Phase 7.6 final documentation correction; owner accepts instruction-based access model; required integrity gate remains BLOCKED |
| Objective | Deliver complete AI Governance v2 through existing PR #44 as exactly one main squash commit. Preserve #36 on hold and #45 open for separately authorized future automation. |
| Task / assignment ID | AI-GOV-36 (retained task identity) / ChatGPT current #44 owner-directed access-policy documentation correction, no merge |
| Current implementation agent / coordinator | ChatGPT, access-policy and checkpoint documentation correction on #44 / repository owner |
| Previous agent / handoff state | ChatGPT prior integration and review session; historical workspace UNKNOWN; GOV36-R7 remains released |
| Previous agent work | Synchronized #44 to main, verified publication, exact-head 609/609 candidate tests and independent Codex code/security review on `c3f3feadf6188888d369187485de1dbb0b0c42b0`. |
| Current agent work | Record the owner's instruction-based governance decision and residual shared-Admin risk; align only the guard guide and existing checkpoints; preserve all executable guards, rulesets and access settings. |
| Pending work / next action | Verify new exact-head CI and independent review of the documentation correction. Existing shared Admin risk is owner-accepted for this setup, not technical separation PASS. Required integrity-only exception eligibility and separate human owner merge decision remain; no merge requested. |
| Last commit agent / SHA | ChatGPT / `c3f3feadf6188888d369187485de1dbb0b0c42b0` (verified previous synchronized HEAD); verify actual correction HEAD after publication. |
| Context / Development / Publication / Security | Prior exact-head tests and Codex review verified; current documentation candidate pending publication/read-back and fresh validation. Technical access separation NOT ESTABLISHED, OWNER_ACCEPTED_LIMITATION; required integrity gate remains BLOCKED, no bypass authorized. |
| Approval evidence | Owner explicitly rejected separate repository/account/Agent identity, directed instruction-based governance with existing connection, and instructed Sahi kare after the proposed documentation correction. Scope: document that residual risk is accepted for the existing setup; retain existing technical controls and human-only bypass. No merge, permissions, credentials, rulesets, new PR/branch or source PR changes authorized. |
| Branch / base / prior observed HEAD | `security/ai-governance-integrity` / `ffa15b0a213920bb1d1ffdf58f14f40ea7912b81` / `c3f3feadf6188888d369187485de1dbb0b0c42b0` |
| Historical prior implementation commit | `30b8c794ecbb81fb5b97eb42314fd7cd943bc653` (GOV36-R6) |
| PR / canonical tracker | [Primary delivery PR #44](https://github.com/im-tnyx/TK-Money/pull/44); this brief at its live head |
| PR creation decision | Existing #44 only; #36 on hold and #45 preserved for future authorized scope. No new PR, branch, close/delete, retarget, ruleset or access mutation. |
| Checkpoint publication sync | PENDING_SYNC until exact branch/PR read-back; earlier receipts are historical. |
| Project / local sync | PENDING_SYNC: direct Project and full repository worktree unavailable |

## Current checkpoint — owner-directed instruction-based access model

The owner elected to retain the existing TK-Money repository, GitHub identity and Agent connections instead of requiring a separate repository or account. The owner directed this documentation correction after the residual risk and distinction between instructions and technical permissions were explained. This disposition applies to the existing TK-Money shared-Admin setup; it does not authorize new or expanded permissions, bypass, or merge.

| Security item | Verified state / disposition |
| --- | --- |
| Authenticated principal | `im-tnyx`; repository admin and push permission observed |
| Main protection | Ruleset 28285552 active; no bypass |
| Integrity protection | Ruleset 28328823 active; repository admin role PR-only bypass; connection reports `pull_requests_only` |
| Technical access separation | NOT ESTABLISHED; OWNER_ACCEPTED_LIMITATION, not a technical PASS. A separate identity is not mandatory for this recorded setup. |
| Residual risk | Shared Admin credentials technically permit privileged actions beyond the Agent's authorized scope; instructions and audit evidence are procedural controls, not permission isolation. |
| Agent authorization | Owner-approved bounded tasks only; never perform/automate a bypass or alter permissions/protections without separate applicable authority. Human Owner personally performs any eligible integrity exception. |
| Required integrity check | Prior exact-head FAIL on six protected paths, as intended. Retain both App 5032971 required checks and existing exception prerequisites. |
| Review / validation | Prior HEAD `c3f3feadf6188888d369187485de1dbb0b0c42b0`: 609/609 candidate fixtures, mobile CI and attribution PASS; [independent Codex review](https://github.com/im-tnyx/TK-Money/pull/44#issuecomment-7659072685) completed with no reported corrections. Fresh current-head evidence required after documentation changes. |

No executable code, workflow, attribution matcher, ruleset, credential or access configuration is changed. The owner-accepted lack of technical access separation alone is not a pre-merge blocker for this scope. All other applicable security gates, independent exact-head review, and separate owner merge authorization remain. Do not treat this decision as approval to merge or bypass. Phase 7.2/7.3 live operational acceptance remains POST_MERGE / NOT_RUN. One planned squash commit through #44; no change to #36/#45.

## Historical checkpoint — pre-merge review and deferred operational acceptance

Owner directed live use of the governance system on main after delivery as the appropriate test environment for actual cross-Agent handoff and parallel implementation. This changes only the timing of the two operational tests for this delivery, not the runtime rules for any actual task, checker behavior, security policy, or required check.

| Phase | Pre-merge evidence | Remaining acceptance |
| --- | --- | --- |
| 7.2 Agent Continuity | Context reconstruction by implementer, prior scoped publication, template and contribution history verified | POST_MERGE / NOT_RUN: at the first actual switch, a different Agent reads repository instructions and the active task, recovers previous work and pending action, resumes authorized work and records its contribution and applicable publication evidence. No artificial handoff or new test PR. |
| 7.3 Parallel Coordination | Snapshot v2 and 60 deterministic fixtures verified on prior integrated head | POST_MERGE / NOT_RUN: at the first actual concurrent assignments, verify distinct scopes, shared-path coordination, preservation of work and safe publication. No fabricated live snapshot or synthetic exclusive lock. |
| 7.4 Security | App attribution success; integrity matcher/fixtures self-reviewed; live trusted integrity failure identifies six protected paths | PRE_MERGE / BLOCKED: independent exact-head review, access-separation evidence and all applicable required security gates/eligible human-only exception prerequisites. |
| 7.5 Automated validation | 60 checker + 48 candidate integrity + 501 attribution = 609/609 PASS; mobile CI PASS on `535cb1be6cac2a38ae927d326210621d1ced1e9c` | Fresh exact-head CI after this documentation correction. |
| 7.6 Final review | Implementer self-review of six protected changes; 59 patch files, 411 added relative links and 73 added heading links inspected; no missing file targets or added trailing whitespace; one stale heading target identified | Correct that single archive anchor in this checkpoint; independent technical review remains pending. |
| 7.7 Delivery | One squash commit planned via #44; #36 and #45 remain open and unchanged | NOT_RUN; separate Owner approval, no merge requested in this session. |

The post-merge tasks are non-blocking operational follow-ups for this delivery, not a PASS or a waiver of actual per-task writer/ownership controls. Preserve the historical UNKNOWN workspace evidence; do not claim live multi-writer acceptance. Keep this brief active after merge until applicable post-merge acceptance is recorded; no automatic archive or Done status.

Security review of protected changes: root and PR template strengthen owner authority and preservation rules; fixture workflow is read-only (contents: read, persist-credentials: false), no trusted required-check substitution; expanded matcher retains existing protected patterns and adds governance contracts, preserves NUL-delimited paths, rename endpoint coverage and failure semantics; fixture additions exercise positive/negative, deletion/rename and mode cases; guard contract preserves the two App checks and Human Owner-only exception route. No security protection changed by this checkpoint correction. This is implementer self-review, not independent approval or a complete security certification.

Exact prior-head evidence: [checker fixtures](https://github.com/im-tnyx/TK-Money/actions/runs/49017604205), [attribution/integrity fixtures](https://github.com/im-tnyx/TK-Money/actions/runs/49017604211), [mobile checks](https://github.com/im-tnyx/TK-Money/actions/runs/49017604203), [trusted guard log](https://github.com/im-tnyx/TK-Money/actions/runs/49018042110). Current connection still has repository admin and integrity PR-only bypass capability, so technical access separation is not established. No agent bypass, credential or ruleset mutation. The required integrity failure is not PASS.

Next action: verify new revision and checks, then obtain independent exact-head review and resolve outstanding pre-merge security conditions. Preserve all older checkpoints as history. No merge, new PR, branch deletion or source PR change.

## Historical checkpoint — primary delivery transfer to PR #44

The latest Owner decision supersedes the prior #36 delivery allocation. #44 is the sole delivery PR for complete AI Governance v2, with one squash commit to main after applicable acceptance and separate Owner merge authorization. #36 stays open and on hold without modification; #45 stays open and unchanged for separately authorized future automation. No PR is closed or deleted.

| Source / target | Exact observed revision | Role |
| --- | --- | --- |
| [PR #36](https://github.com/im-tnyx/TK-Money/pull/36) | `6a9dab79db18d054dc69dc6c8478a21e08578af9` | Complete consolidated implementation; read-only source |
| [PR #44](https://github.com/im-tnyx/TK-Money/pull/44) | `8fd51ca9dafb7101e03f93ff4760e4fae17085db` | Existing destination and integrity baseline |
| [PR #45](https://github.com/im-tnyx/TK-Money/pull/45) | `ba7f11bf438ce2f5d74866805c49b52b3062fcc2` | Existing checker source; already included in consolidated tree |

Preflight: common base `aabb7d4816c165476673d498b1aad77c4d67bd3d`; all 4 existing #44 changed paths and all 5 #45 changed paths match the consolidated source blobs and modes. Preserve the complete consolidated tree except .ai/current.md and these two existing governance task briefs. Preserve historical evidence below; its delivery allocation is no longer current. The checker task brief remains historical implementation evidence, not an active separate assignment for this delivery. No new implementation, dependencies, schema, or protection changes.

| Agent / session | Actual work | Evidence |
| --- | --- | --- |
| ChatGPT previous consolidation | Integrated security and checker into governance | `6a9dab79db18d054dc69dc6c8478a21e08578af9` |
| ChatGPT current transfer | Verified exact source trees and prepared transfer to #44 | Candidate; live publication requires read-back |

Next: verify transfer and fresh #44 CI, then complete outstanding acceptance and final independent review. No Agent bypass; historical workspace UNKNOWN and technical access separation remain open. Do not mark independent Agent resumption or live coordination PASS based on this transfer. No merge authorized here.

## Historical checkpoint — consolidation in PR #36

The Human Owner directed #36 as the sole delivery to main, with exactly one squash commit for AI Governance v2. #44 and #45 remain intact source PRs; their implementation is included in #36, not separately delivered. Do not resume or mutate source branches for this integrated task. Source task briefs below are historical implementation checkpoints in this delivery; their original assignment statements do not establish new active writers or authority.

| Source | Verified source revision | Included work |
| --- | --- | --- |
| [PR #36](https://github.com/im-tnyx/TK-Money/pull/36) | `b7f6de339a47615af23ff2a5d4b3f7489c53e7a7` | Governance docs, routing, task lifecycle, Agent continuity |
| [PR #44](https://github.com/im-tnyx/TK-Money/pull/44) | `8fd51ca9dafb7101e03f93ff4760e4fae17085db` | [Integrity implementation checkpoint](2026-12-12-ai-governance-integrity.md), matcher, fixtures and guard contract; four original paths |
| [PR #45](https://github.com/im-tnyx/TK-Money/pull/45) | `ba7f11bf438ce2f5d74866805c49b52b3062fcc2` | [Checker implementation checkpoint](2026-12-12-ai-governance-checker.md), Snapshot v2, tests and fixture workflow; five original paths |

Preflight verified all three common base revisions and disjoint changed path sets. All nine imported path blobs and modes match their source heads; each corresponding #36 pre-integration entry matched the base, including absent paths. Preserve the other #36 tree entries except this brief and .ai/current.md. No new dependency, schema, task registry or protection bypass. The existing checker workflow is imported as already implemented, not a new trusted required check.

| Agent / session | Actual contribution | State / evidence |
| --- | --- | --- |
| ChatGPT GOV36-R7 | Startup discovery and handoff | Historical, released; `5cc695b37489113eab71977406a969cb2cdc82c5` |
| ChatGPT prior Phase 7.2 | Agent work tracking, continuity corrections | Published; `b7f6de339a47615af23ff2a5d4b3f7489c53e7a7`, `ba7f11bf438ce2f5d74866805c49b52b3062fcc2` |
| ChatGPT GOV5-R2 | Guard expansion and fixture evidence | Source #44, `8fd51ca9dafb7101e03f93ff4760e4fae17085db` |
| ChatGPT GOV6-R3 | Diff/scope and coordination checker | Source #45, `8b14c73f995a909f922e39c51428c19138e53a27` |
| ChatGPT current session | Three-PR validation and single-delivery consolidation | Candidate preparation; verify actual publication and fresh checks separately |

Validation at source heads: mobile checks, attribution fixtures and App 5032971 commit attribution passed on all three; governance checker fixtures passed on #45. App 5032971 integrity failed on all three; runner logs identify #36 AGENTS.md and .github/PULL_REQUEST_TEMPLATE.md; #44 docs/commit-attribution-guard.md and the two integrity scripts; #45 .github/workflows/governance-fixtures.yml. This is not a clean required-check result. These are source-head observations, not integrated-head results. Fresh integrated checks and review required; no Agent bypass, no weakening protections. Technical human/agent access separation remains open. Independent Agent resumption and actual live multi-writer acceptance not independently demonstrated; retain historical UNKNOWN and do not mark those gates PASS. The imported snapshot checker is not a prerequisite for routine context reading or isolated preparation.

Next: verify exact integrated tree, candidate publication and fresh CI, independently validate task resumption and applicable coordination/security, review all integrated changes. Only after separate owner merge authorization and applicable gates may #36 deliver one squash commit to main. Human-only exception route, if applicable, remains separate. Preserve #44/#45 without separate merge, closure or deletion. No change to other PRs or tasks.

## Historical checkpoint — context continuity correction

| Agent / session | Actual contribution | State | Evidence |
| --- | --- | --- | --- |
| ChatGPT GOV36-R6 | Previous governance checkpoint | Published (historical) | `30b8c794ecbb81fb5b97eb42314fd7cd943bc653` |
| ChatGPT GOV36-R7 | Startup discovery, receipt sync, bounded handoff | Published / released | `5cc695b37489113eab71977406a969cb2cdc82c5` |
| Independent incoming Agent (owner-provided report) | Reconstructed repository/task without prior chat; historical workspace unknown | Context verified in report; publication BLOCKED | Owner-supplied Phase 7.2 reports; identity/runtime not independently authenticated |
| ChatGPT (current session) | Tio-World comparison; focused continuity and contribution-history documentation preparation | Prepared; branch publication NOT_RUN | Exact observed PR #36/#45 refs; full Git clone unavailable in preparation environment |

Current work: keep the existing task structure and Snapshot v2; distinguish context, development, publication and security. Historical UNKNOWN is retained. Pending: safely deliver this candidate within the existing scope, independently demonstrate meaningful development resumption, verify applicable publication gates and exact-head CI; keep Phase 7.3–7.6 acceptance separate. No new registry, PR, remote branch, credential change, security bypass or released-writer reactivation. The entire R7 checkpoint below is historical, not a current development instruction. Preserve its original evidence.

## GOV36-R7 current checkpoint

Read [root](../../AGENTS.md), [startup discovery](../core/workflow.md#startup-discovery-and-checkpoint-sync), [transfer acceptance](../core/workflow.md#transfer-acceptance-evidence), [template](TEMPLATE.md), [review](../../.github/REVIEW_GUIDE.md) and [completion](../../.github/POST-MERGE-SYNC.md). Preserve all existing PRs and branches. Prior unconfirmed PR creation grants no authority. Technical human/agent access separation remains open.

MA-01: default-branch router at `aabb7d4816c165476673d498b1aad77c4d67bd3d` still points to historical D04.10 delivery via PR #42. Main actually contains signed one-parent PR #43 squash, reviewed tree c322da3cdf830c53f007e5a1114aca57228f6131; D04.10 must not be repeated. Live discovery must match explicit task ID and existing branch/brief, never newest PR or default pointer alone. Startup policy is corrected in the candidate, not yet active on main. Current root already requires remote-ref reconciliation. No main write or activation here.

MA-02: previous receipt headers lagged actual branch commits. Reconcile existing governance receipts with verified live task IDs, exact revisions, brief links, CI results and next action; preserve old bodies as historical and correct the earlier implied PR creation permission. No other branch content or lifecycle change. Fresh earlier R6/R2 exact-head mobile and attribution fixtures PASS, App attribution PASS, integrity FAIL; checker hosted fixtures PASS. These are prior-revision evidence only. New R7 head needs fresh checks. No independent approval inferred.

MA-03: owner supplied another Agent's repository-only report with 12/16 criteria verified, 3 unavailable/not-run and 1 blocked; successful reconstruction is owner-provided evidence, not an independently authenticated session or write transfer. This session verified live refs, prior head, stale main router, task records and previous exact-head checks. Five synthetic Git mechanics tests passed in disposable local repositories: committed context recovery in a second checkout, stale default router distinction, unpublished outgoing work detection/preservation, one-brief transfer commit and stale expected-head rejection. These are local Git tests, not real separate AI Agent execution. No full repository checkout or other workspace inspection. No known unpublished changes from this connector-only R7 session; no claim about other workspaces.

### Bounded incoming Agent acceptance packet

Historical R7 transfer proposal; retain as evidence of the prior test, not a current development instruction. Apply the revised operation-specific continuation rule above.

After R7 publication/read-back, outgoing R7 stops writes under its assignment. Owner must identify and explicitly authorize the incoming Agent for the same task/branch. The incoming Agent first discovers and verifies the live brief/head/base, prior assignment/release, exact allowed path, completed work, current checks and open gates without previous chat. If ownership or unpublished competing work cannot be reconciled, stop and report. If the owner confirms the transfer, allow only this existing brief as the write path for one non-force acceptance commit; record actual incoming agent/session label, verified owner instruction, outgoing assignment, observed prior head/base, last implementation commit, unpublished-work evidence/limits, recovered next action and transfer outcome. Verify parent, diff and live head after publication. Metadata receipt may be reconciled only if owner authorizes it; no new task registry, branch, PR, unrelated file, application implementation or merge. The incoming Agent must not mark Phase 7.2 complete from reconstruction alone; the coordinator verifies the real transfer receipt. Any subsequent roadmap action needs its applicable owner-approved scope.

Allowed R7 branch writes: AGENTS.md, .ai/core/workflow.md, .ai/tasks/TEMPLATE.md, .ai/README.md, .ai/current.md and this brief; existing governance metadata receipts only. Preserve all historical evidence, application/finance/QA gates, code, CI, access settings and protections. Account/native/security/physical acceptance remains in [Account handoff](active/account-persistence.md), [delivery acceptance](2026-12-12-finance-account-delivery-acceptance.md) and [QA handoff](active/mobile-qa-build.md). D1 separately authorized only. No claims of atomic ownership lock, real concurrency, independent review or delivery activation. Next: actual incoming Agent bounded transfer acceptance, then Phase 7.3 when appropriate.

## GOV36-R6 current checkpoint

Historical only: [immutable section](https://github.com/im-tnyx/TK-Money/blob/30b8c794ecbb81fb5b97eb42314fd7cd943bc653/.ai/tasks/2026-12-12-ai-governance-v2.md#gov36-r6-current-checkpoint).

## GOV36-R5 current checkpoint

Historical only: [immutable section](https://github.com/im-tnyx/TK-Money/blob/30b8c794ecbb81fb5b97eb42314fd7cd943bc653/.ai/tasks/2026-12-12-ai-governance-v2.md#gov36-r5-current-checkpoint).

## GOV36-R4 current checkpoint

Historical only: [immutable section](https://github.com/im-tnyx/TK-Money/blob/30b8c794ecbb81fb5b97eb42314fd7cd943bc653/.ai/tasks/2026-12-12-ai-governance-v2.md#gov36-r4-current-checkpoint).

## Scenario review — documentation self-review

Historical only: [immutable section](https://github.com/im-tnyx/TK-Money/blob/30b8c794ecbb81fb5b97eb42314fd7cd943bc653/.ai/tasks/2026-12-12-ai-governance-v2.md#scenario-review--documentation-self-review).

## Validation and handoff

Historical only: [immutable section](https://github.com/im-tnyx/TK-Money/blob/30b8c794ecbb81fb5b97eb42314fd7cd943bc653/.ai/tasks/2026-12-12-ai-governance-v2.md#validation-and-handoff).

## GOV36-R3 current checkpoint

Historical only: [immutable section](https://github.com/im-tnyx/TK-Money/blob/30b8c794ecbb81fb5b97eb42314fd7cd943bc653/.ai/tasks/2026-12-12-ai-governance-v2.md#gov36-r3-current-checkpoint).

## GOV36-R2 current checkpoint

Historical only: [immutable section](https://github.com/im-tnyx/TK-Money/blob/30b8c794ecbb81fb5b97eb42314fd7cd943bc653/.ai/tasks/2026-12-12-ai-governance-v2.md#gov36-r2-current-checkpoint).

## Historical implementation checkpoints (not current authority)

Historical only: [immutable section](https://github.com/im-tnyx/TK-Money/blob/30b8c794ecbb81fb5b97eb42314fd7cd943bc653/.ai/tasks/2026-12-12-ai-governance-v2.md#historical-implementation-checkpoints-not-current-authority).

## Context and approved scope

Historical only: [immutable section](https://github.com/im-tnyx/TK-Money/blob/30b8c794ecbb81fb5b97eb42314fd7cd943bc653/.ai/tasks/2026-12-12-ai-governance-v2.md#context-and-approved-scope).

## Acceptance

Historical only: [immutable section](https://github.com/im-tnyx/TK-Money/blob/30b8c794ecbb81fb5b97eb42314fd7cd943bc653/.ai/tasks/2026-12-12-ai-governance-v2.md#acceptance).

## Handoff

Historical only: [immutable section](https://github.com/im-tnyx/TK-Money/blob/30b8c794ecbb81fb5b97eb42314fd7cd943bc653/.ai/tasks/2026-12-12-ai-governance-v2.md#handoff).

## Owner-directed AGENTS.md alignment and merge policy (2026-12-12 IST)

Historical only: [immutable section](https://github.com/im-tnyx/TK-Money/blob/30b8c794ecbb81fb5b97eb42314fd7cd943bc653/.ai/tasks/2026-12-12-ai-governance-v2.md#owner-directed-agentsmd-alignment-and-merge-policy-2026-12-12-ist).

## Compact follow-up and evidence separation (2026-12-12 IST)

Historical only: [immutable section](https://github.com/im-tnyx/TK-Money/blob/30b8c794ecbb81fb5b97eb42314fd7cd943bc653/.ai/tasks/2026-12-12-ai-governance-v2.md#compact-follow-up-and-evidence-separation-2026-12-12-ist).

## Scoped module guidance (2026-12-12 IST)

Historical only: [immutable section](https://github.com/im-tnyx/TK-Money/blob/30b8c794ecbb81fb5b97eb42314fd7cd943bc653/.ai/tasks/2026-12-12-ai-governance-v2.md#scoped-module-guidance-2026-12-12-ist).
