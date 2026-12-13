# AI governance integrity expansion

## Current checkpoint — integrity expansion delivered

[PR #44](https://github.com/im-tnyx/TK-Money/pull/44) delivered the reviewed governance and integrity expansion through the signed squash `ef9cc789bc49069760f47baac423a28107658209` (reviewed head `75f3d44490e2b16db116e282664d808293eda61a`; identical tree). Main's 501/501 attribution and 48/48 integrity fixtures and attribution audit PASS. The pre-merge integrity failure on six protected paths remains historical FAIL evidence, not a rewritten PASS. The human owner performed the merge; no Agent bypass or protection/permission change. Shared Admin access remains OWNER_ACCEPTED_LIMITATION, technical separation NOT ESTABLISHED. The expanded matcher is now present on main; verify trusted enforcement on fresh actual PR checks before claiming live post-activation acceptance. See the [canonical governance brief](2026-12-12-ai-governance-v2.md). Existing #36 is post-merge documentation reconciliation only; no changes to protected contracts or executable guard, no new PR, no merge authorization.

## Historical checkpoint — owner-accepted access limitation

The Owner elected instruction-based governance with the existing repository, GitHub account and Agent connection. Technical access separation remains NOT ESTABLISHED: authenticated principal im-tnyx has Admin access and PR-only integrity bypass capability. The residual risk is OWNER_ACCEPTED_LIMITATION for the current TK-Money setup; no mandatory new identity, repository or account. Instructions do not technically restrict credential privileges. See the [guard contract](../../docs/commit-attribution-guard.md#agent-and-human-owner-access-separation) and [canonical governance brief](2026-12-12-ai-governance-v2.md). Do not treat this as a technical PASS or permission to bypass, change access or merge. Both App required checks, independent exact-head review and all other security conditions remain. Prior `c3f3feadf6188888d369187485de1dbb0b0c42b0` review and CI are historical after this docs-only correction; verify the new revision. No Agent bypass, no ruleset or credential changes, no merge.

## Historical checkpoint — security review before delivery

The Owner directed merge-ready preparation only, no merge. Real Phase 7.2 Agent switching and Phase 7.3 parallel coordination are post-merge operational follow-ups (NOT_RUN); see the [canonical governance brief](2026-12-12-ai-governance-v2.md). They are not pre-merge blockers for this delivery. This does not defer or waive the independent exact-head security review, required App checks, access-separation blocker or human-only exception prerequisites. Prior integrated head `535cb1be6cac2a38ae927d326210621d1ced1e9c`: candidate integrity 48/48 and attribution 501/501 PASS; trusted integrity FAIL on six protected paths. Implementer self-review observed no weakening of the existing path matcher; independent review and fresh current-head evidence remain required. No change to code, protection or access; do not merge.

## Historical checkpoint — primary AI Governance v2 delivery

[PR #44](https://github.com/im-tnyx/TK-Money/pull/44) is now the sole delivery PR for the complete governance implementation. The current task router and [canonical governance brief](2026-12-12-ai-governance-v2.md) govern the owner-directed transfer and outstanding acceptance. Source #36 `6a9dab79db18d054dc69dc6c8478a21e08578af9` stays on hold; #45 `ba7f11bf438ce2f5d74866805c49b52b3062fcc2` stays open for future separately authorized work. Prior #44 head `8fd51ca9dafb7101e03f93ff4760e4fae17085db` and all integrity implementation and fixture blobs are preserved. Current Agent: ChatGPT, transfer only; previous Agent work: GOV5-R2 guard expansion and consolidated #36 implementation. Verify new HEAD and fresh CI before review. One squash commit to main is planned through #44 only, subject to separate Owner approval and applicable security gates. No new PR, source branch mutation, closure, deletion, force push or bypass. The original security task checkpoint below is historical evidence and does not supersede this allocation.

## Historical integrity implementation record

| Field | Value |
| --- | --- |
| Task / assignment | AI-GOV-INTEGRITY / GOV5-R2 |
| Status | Phase 7.1 authorization-policy correction; fresh exact-head validation, independent review and access separation open |
| Objective | Extend the existing trusted path-integrity matcher without weakening current protections or blocking routine handoffs |
| Implementation owner / coordinator | ChatGPT GOV5-R2 / repository owner |
| Approval evidence | Owner said `Sahi kr` after the Phase 7.1 seven-finding audit: correct the existing guard guide's pre-PR confirmation and preservation rules only. Prior implementation approval did not confirm creating a new PR. No new PR/branch, close/delete, consolidation, merge, bypass, access or ruleset changes. |
| Branch / observed base | `security/ai-governance-integrity` / `aabb7d4816c165476673d498b1aad77c4d67bd3d` |
| Related governance | [Draft PR #36](https://github.com/im-tnyx/TK-Money/pull/36), observed head `daac87e33a8b9e4df56a349c740ca2f3a6cb0d00`; documentation-only branch is not modified here |
| Project / local sync | PENDING_SYNC: no direct Project #3 field access and no repository checkout; synthetic local fixture repositories only. No inferred Done or new duplicate tracker. |

## Historical checkpoint — Phase 7.1 GOV-02

Prior implementation HEAD `e2317a691a790c257039ae31032a3b35f1cf1025`, observed base `aabb7d4816c165476673d498b1aad77c4d67bd3d`. Existing protection candidate only; no new delivery scope. This correction changes only the guard guide and this brief. Preserve all prior scripts and tests byte-for-byte. Live acceptance using distinct PRs requires prior explicit owner approval of each creation plan; use existing authorized evidence where possible, otherwise NOT_RUN/BLOCKED. No new test PR or branch was requested; no existing PR/branch may be closed/deleted. Old Phase 5 scope and evidence below remain historical and do not authorize new actions. [Immutable prior brief](https://github.com/im-tnyx/TK-Money/blob/e2317a691a790c257039ae31032a3b35f1cf1025/.ai/tasks/2026-12-12-ai-governance-integrity.md).

## Scope and decision

Allowed paths: [integrity matcher](../../scripts/attribution-guard/check_guard_integrity.sh), [fixtures](../../scripts/attribution-guard/check_guard_integrity_test.sh), [guard contract](../../docs/commit-attribution-guard.md), and this task brief. The permanent governance rules, existing checks, workflow, attribution scanner, App credentials, signing, branch protections and PR #36 remain unchanged. Do not modify application code, dependencies, another branch, rulesets or access settings. No merge, bypass, release, issue closure or Phase 6 checker.

Protect the canonical case-sensitive AGENTS.md basename at any directory depth and the four exact paths .ai/core/workflow.md, .ai/tasks/TEMPLATE.md, .github/REVIEW_GUIDE.md and .github/POST-MERGE-SYNC.md, retaining every previously protected path. Protect creation, modification, deletion, both sides of renames and file mode changes. Keep .ai/current.md, ordinary tasks/handoffs, evidence and archive records outside the new blanket protection so routine coordination can continue. Other canonical contracts are outside this explicit slice; do not silently broaden the matcher. This is path integrity, not semantic or runtime agent enforcement.

## Verified preflight and access blocker

Live ruleset 28285552 (Main protect) requires signed commits, squash-only PR delivery and strict App 5032971 attribution; no bypass actors. Ruleset 28328823 requires strict App 5032971 integrity with repository admin-role ID 5, PR-only bypass. Current connector reports authenticated principal im-tnyx, repository admin permission, and current_user_can_bypass=pull_requests_only for integrity. **Technical human/agent access separation is NOT established.** The connected agent must never use that capability. No attempt was made to bypass or change any role, credential, workflow, protection or installation. Complete membership and other connectors were not verified. Owner must separately decide and establish least-privilege agent access without bypass/administration, preserve human-only exception control and verify actual principal/permissions/ruleset evidence. Fixed independent reviewer identity is not required. No secrets are read or recorded.

The current trusted workflow executes main/base code, fetches PR head as data and publishes exact-head checks. Its existing read-only PR fixture workflow tests the candidate scripts. Passing candidate fixtures does not activate new protection or authorize a merge. Current main retains its original matcher until an independently reviewed security PR is separately authorized and landed. On the observed PR #36 comparison, the expanded matcher would classify eight existing changed paths (root and three nested AGENTS files and the four stable contracts); this is a path-list prediction, not an App result on a future base.

## Validation

Local source copies were verified against main Git blob SHAs before editing; candidate scripts were tested in disposable Git repositories (Bash 5.2.37, Git 2.47.3). No real repository reset or cleanup occurred. Direct GitHub clone was unavailable due to DNS; local full-repository diff/test/checkout was not run.

| Check | Result | Evidence |
| --- | --- | --- |
| Original integrity fixtures on original matcher | PASS 18/18 | Verified base scripts |
| Expanded fixtures on proposed matcher | PASS 48/48 | 30 additional cases; includes old-path protection, exact governance additions, ordinary mutable records, special paths, renames, deletes, mode changes, exact diagnostic counts |
| Negative control: expanded fixtures on original matcher | 30 passed, 18 expected failures | Confirms new tests discriminate old behavior |
| Bash syntax, two scripts | PASS | bash -n |
| Published blob identity | Verified candidate SHA | matcher `736f92587a37a23bdcbfaa0b1f9020047366f6dc`; fixtures `5142bfe6c2142f8da4b4857206959cd8a87aba90` |
| Attribution fixtures / trusted App / mobile on candidate | PENDING | Fresh exact-head hosted results required |
| Review | Self-review only | Independent exact-head technical review pending |
| Access separation | BLOCKED | Admin connection has PR-only bypass capability |

The existing guard must still report integrity failure for this protected-path proposal; verify actual trusted runner evidence and App attribution, integrity and all applicable gates, not an assumed result. Proposed matcher code must not run in a privileged trusted-base workflow before separately authorized delivery.

## Handoff and activation

The earlier publication is historical; do not create another PR. Verify the current documentation-only correction in the existing branch, with exact read-back and no force push. Prior four-path implementation evidence remains pinned to its original revision. Keep Draft, no merge or bypass authorization. Recommended delivery order is to review the security PR first, resolve access-separation evidence and obtain separate owner decision; if delivered, verify signed squash parent/tree and main checks, then separately synchronize PR #36 to the new trusted base and verify the expanded integrity classification. If the owner instead delivers PR #36 first, re-evaluate security PR base and scope before review. Post-activation App checks on fresh PRs remain required. No automated checker or changes to actual access controls are implied by this candidate. Preserve all outstanding finance/native/device/security gates on PR #36 and its related tasks.

Next: check exact-head hosted fixtures, actual protected-path failure and independent review; obtain explicit owner decision about access separation. Follow the [guard contract](../../docs/commit-attribution-guard.md#changes-to-protected-files) and [review guide](../../.github/REVIEW_GUIDE.md). No action on main or protected-rule exceptions from this brief.
