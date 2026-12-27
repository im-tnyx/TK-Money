# Automated governance checker

## Shared-admin residual-risk disposition — local documentation checkpoint

At published PR #45 HEAD `f8346ba19cef1f408bca774377785acf261c68cd` (tree `e989d755cc6c9889fdc12d072773ab954506c05b`, main `fc057b00b7ee638b3457c45a22cb064e0805e111`), the authenticated shared GitHub connection is `im-tnyx` with observed repository `admin` permission. Agent and human-owner access are **not technically separated**. Ruleset `28285552` has no bypass actors; integrity ruleset `28328823` lists `RepositoryRole` actor ID `5` with `pull_request` bypass mode. Existing instruction-based governance still applies: administrative capability alone grants the Agent no execution authorization.

The owner explicitly accepted this scoped residual risk in [PR #45 comment 8118112352](https://github.com/im-tnyx/TK-Money/pull/45#issuecomment-8118112352), authored as `im-tnyx` (owner ID `271889561`) at `2026-12-27T10:30:16Z`. An authorized Agent connection recorded the owner-supplied statement; the Agent did not independently accept the risk. The decision covers only the published revision above and these eight conditions:

1. Existing attribution and integrity enforcement remain active.
2. Administrative permission grants no additional Agent execution authority.
3. The Agent does not execute an integrity bypass, ruleset change, permission change or merge.
4. Final integrity disposition and squash merge remain human-owner-only actions requiring separate authorization.
5. A change to HEAD, tree, main, applicable security policy or access boundaries requires revalidation.
6. A new blocking security finding requires reassessment before relying on this disposition.
7. The disposition ends when PR #45 is merged or abandoned.
8. It is not blanket approval for another PR or future revision.

This one-file local documentation correction is **not** part of the independently accepted `f8346ba1` revision and is not published. Any future published HEAD requires exact-revision revalidation and renewed owner disposition; no future SHA is presumed. Historical exact-HEAD receipts at `f8346ba1` include runner run `52092914428` / job `161075663754`, App `5032971` attribution check `161076071231` **SUCCESS**, and integrity check `161076078380` **FAILURE**. The owner-supplied independent review classified the protected `.ai/tasks/TEMPLATE.md` change (blob `e3e56e314d26714d1e4f2a2042c4823d50fdb688`) **SAFE_AND_SCOPED**; Codex could not read the newer runner log and does not independently verify its failure reason. Human-owner integrity disposition is **PENDING** and merge authorization is **NOT_GRANTED**. Project #3 remains Blocked; Phase 7.2, Phase 7.3 and Windows runtime acceptance are **NOT_RUN**; historical SSH_DEMUX root cause is **PARTIALLY_ESTABLISHED**.

## CB45-01–03 local correction — current uncommitted checkpoint

Owner-authorized local candidate starts from PR #45 HEAD `531e5d8c56b0196a9a8ed9fb4ea34aa3f4a93c90`, tree `56c6c0b788dc8b3e583bd3d1589cce609ad28144`, and main `fc057b00b7ee638b3457c45a22cb064e0805e111`. The three Codex Bot P2 comments at this HEAD identified rejection of evidenced direct Project lifecycle jumps, Project Done receipts inconsistent with assignment acceptance when no transition row exists, and comment delimiters inside supported quoted link titles hiding rendered links. Synthetic probes reproduced all three before correction. This local candidate allows forward jumps only with omitted-stage evidence, cross-checks Project Done against the matching assignment independently of transitions, and retains quoted link-title text in the shared Markdown scanner. Blocked/Done restrictions, Snapshot v2, prior F1–F5 and IR45-01–06 behavior remain within the regression scope. The active Live Preview direction in the PR #26 brief now states the TK-Money contract without depending on another repository; this brief retains the pinned historical Governance comparison below while describing the adopted behavior as repository-local.

Implementation/self-validation is not independent finding closure. The complete local Governance fixture suite passed **131/131** on Linux Node `v24.22.3` in the supported execution environment. The restricted subprocess sandbox separately produced `EPERM` for CLI child processes; that host limitation did not require a source or assertion change. The candidate is uncommitted and unpublished. Existing protected template, workflows, dependencies, attribution guards and application source remain unchanged. Hosted CI, independent exact-head review, integrity disposition, shared admin risk decision, PR description reconciliation, Phase 7.2/7.3 and merge remain separate gates.

## F2 P3 residual public-field validation — local candidate

Owner-authorized local-only correction starts from PR #45 `e52480a7acf53c0600fa8228bc4b1a692abb2e3d` (tree `4ca9af8d972a57e002c9f9cd5f271e2237d704fc`) against main `fc057b00b7ee638b3457c45a22cb064e0805e111`. Codex is the implementing agent; its checks are self-validation, not independent acceptance. The owner identified an Antigravity F2 P3 residual validation gap, but the underlying review artifact was not available in this workspace or PR comments at preflight. Source inspection confirmed that optional public narratives and identifiers could bypass the existing receipt grammar. Focused tests reproduced the gap before correction (2 negative test groups FAIL; legitimate positive group PASS). The local candidate constrains task/draft IDs, binds aliases and match keys to their canonical public resource, validates optional narrative/evidence/owner fields and typed lifecycle values, and preserves the Snapshot v2 interface. Linux Node `v24.22.3` focused F2/IR3-F2 cases 4/4 PASS; full Governance suite 127/127 PASS, including the prior 124 fixtures; `git diff --check` PASS. The focused docs checker on the committed baseline passed for two affected Markdown paths, but it does not validate these uncommitted bytes. No Project API write, SSH infrastructure change, commit or push is in scope. The prior SSH diagnostic receipt remains at `/workspace/pr45-ssh-demux-diagnostic/RESULT-HI.md`. Patch and checksum are recorded outside the repository; exact-head independent review remains pending.

## Stage 3 independent review remediation — current checkpoint

Owner authorized bounded remediation of the original independent Stage 3 report at `/workspace/outputs/PR45-Stage3-independent-review.md`. Implementer: Codex, the prior Stage 3 writer; this is implementation/self-review, not independent acceptance. Startup clean local and live PR #45 HEAD `fde479cdb1a13c2442b2f204b33791fca58340a1`, tree `87cd053ee402ad9bfa98cacc8f617055752d43d0`, unchanged main/base `ae0bb9f0a66c153737cf3e728445cc3ecb626e13`. Owner assigns exclusive remediation writer scope to checker, tests, README, Project policy and this brief. Other active PRs have no overlapping files; no cross-workspace technical lock is claimed. The accepted `9092cd026f756d17094d21d7b25a92c46f0c0e6d` baseline is preserved.

Before editing implementation, `/tmp/stage3-before.mjs` reproduced all five original findings at the reviewed head: F1 P1, contradictory/empty SYNCED read-back; F2 P2 security, encoded receipt, unsafe alias and nested extra fields; F3 P2, empty PENDING; F4 P2, Done → Blocked; F5 P2, nested observed Status. All nine named cases returned zero findings. Five new `IR3-F1`–`IR3-F5` regression fixtures were added first and failed 5/5 against the defective implementation. Inputs are synthetic and the checker only emits codes/locations, not receipt content.

Correction: require typed current Status for SYNCED and compare all present observed classifications to the asserted lifecycle/fields; reject missing/malformed read-back. PENDING requires unmatched fields or a typed schema/access/discovery/read-back/conflict reason, retaining valid partial and ambiguous recovery. Done cannot jump to Blocked; Done → Backlog requires explicit reopening and scope/ownership reassessment, while Blocked returns only to a prior nonterminal state or Backlog. Public receipt and item alias use constrained formats; unexpected nested/extra record fields and encoded forms fail closed. The supported character set and residual semantic privacy boundary are documented in the checker README. The optional Snapshot v2 interface, baseline scanner and trust boundaries remain intact. The existing idempotent-retry fixture now identifies `READBACK_UNAVAILABLE` after an ambiguous result; it no longer asserts that a complete field match alone is pending.

Current prepublication Linux Node 24.22.3/Git 2.56.1: governance fixtures **124/124 PASS**, including all 98 independently accepted baseline cases and 119 existing test names; new IR3 cases **5/5 PASS**. The nine original reproductions now return the corresponding finding codes. Original independent reviewer harness artifacts remain unavailable and NOT_RUN; the reconstructed 14-case harness is separate evidence. Committed documentation scans, guard fixtures, exact scope/whitespace, publication and hosted checks are recorded after their execution. Findings F1–F5 are **REMEDIATED_PENDING_INDEPENDENT_VERIFICATION**, not formally resolved by implementer evidence.

No live Project fields or workflow were changed. Project #3 item remains Blocked; protected template integrity and inherited Mobile CI are separate. Phase 7.2/7.3 operational acceptance stays NOT_RUN. Stage 4/5 implementation, merge, bypass, Project mutation and PR #47/#49 changes remain outside this assignment. Next action after scoped non-force publication is a fresh independent review of the exact new HEAD.

## Stage 3 advanced Project governance — current assignment

Owner authorized Stage 3 implementation in existing Draft PR #45 only. Exclusive current writer: Codex Stage 3 for `.github/PROJECTS.md`, this brief, and `scripts/governance/{check.mjs,check.test.mjs,README.md}`. Prior GOV45 reviewer remediation implementation is released; its independently accepted technical baseline is `9092cd026f756d17094d21d7b25a92c46f0c0e6d` on `ci/ai-governance-validation`, base/main `ae0bb9f0a66c153737cf3e728445cc3ecb626e13`. Clean branch and live PR refs matched at startup; other open PRs #31/#47/#48/#49 do not touch these five paths. This is an owner assignment and observed scope separation, not a cross-workspace lock. Do not overwrite unpublished competing work if later discovered.

The accepted 98 fixtures, original independent technical verdict and six review fixes apply to the baseline only. Stage 3 adds repository policy and optional redacted Snapshot v2 reconciliation assertions. It does not change prior snapshot records or provide Project authentication, a Project writer or an automatic Done decision. Project #3 is public and has 20 items, 19 fields, five views and one exact PR #45 item, currently Blocked. Risk/Approval/Evidence are absent from the live schema; their proposed values are documentation only. The API reports eight workflow records but denies settings with `Resource not accessible by integration`, so Blocked-overwrite risk is unverified and needs owner read-only UI inspection. No Project mutation is authorized. The prior Project receipt saying PR #45 was absent is historical.

Stage 3 acceptance requires all 98 existing fixtures plus focused new adversarial cases, applicable docs scans, independent harnesses where available, attribution/integrity fixture checks, exact-scope and whitespace checks, then non-force publication and fresh exact-head hosted check read-back. Record original independent harness availability accurately: the original reviewer files were absent from this workspace at the prior remediation checkpoint; `/workspace/outputs/ir45-reconstructed.mjs` is a reconstructed harness, not the original. Fresh independent review of the expanded head is required. Protected template integrity failure and inherited Mobile CI remain distinct blockers. Phase 7.2/7.3 actual operational acceptance stays NOT_RUN. Stage 2B is DEFERRED_PENDING_WRITER_COORDINATION; PRs #47/#49 remain unchanged. No Stage 4/5 implementation, Project write, bypass or merge is authorized.

Prepublication local validation on Linux Node 24.22.3/Git 2.56.1: governance fixtures 119/119 PASS, preserving all 98 baseline fixtures and adding 21 Stage 3 cases; reconstructed independent regression harness 14/14 PASS (original artifacts unavailable); attribution fixtures 501/501 PASS; integrity fixtures 48/48 PASS; `git diff --check` PASS. Full/focused committed documentation scans, exact published SHA, hosted results and independent re-review remain pending this commit and publication. No actual Project write, device test or Phase 7.2/7.3 operation is represented by these local tests.

Publication checkpoint: pending exact final commit SHA, hosted results and independent re-review. Do not mark the task or Project item Done from local checker PASS. Next action after a verified push is to hand the exact new revision and evidence to an independent reviewer, then await owner decisions on the Project schema, workflow safety and eventual merge route.

## IR45 final bounded correctness candidate

Owner supplied two remaining P2 independent review findings at initial HEAD `1bf0e9b98afb2605592ae56102a1a7e0dfe5a87d` and base `ae0bb9f0a66c153737cf3e728445cc3ecb626e13`. Local clean branch and matching live remote verified. Original independent report and sixteen-assertion harness were unavailable here. The fourteen-assertion reconstructed harness from the earlier session is available and passed; it is not the original review artifact. Current implementer Codex self-reviewed this slice. Formal independent re-review remains pending.

IR45-05 reproduced `links: 0` for a rendered broken link after a longer backtick run. Complete delimiter-run matching now masks only spans closed by an exactly equal run. IR45-06 reproduced `%29` becoming a raw closing parenthesis during template relocation. Path-segment encoding now preserves delimiter identity and valid Markdown syntax. Two new fixtures include direct examples and boundaries; 98/98 passed, preserving all prior 96. No Snapshot v2 change. The candidate changes only checker, fixtures, README and this brief. Cumulative six-file scope unchanged, protected template/SSH archive correction untouched. See the exact candidate commit after local publication preparation. No Windows acceptance claimed; historical symlink EPERM remains open.

Final committed docs, copy simulations, generated-copy checks, deterministic results, source preservation, scope and whitespace are recorded in the review package at `/workspace/outputs/IR45-final-correctness-candidate.md` after the local commit. Hosted results belong only to a published HEAD. The new owner specification explicitly requires applicable action-specific authorization before remote publication, so this candidate is prepared locally and awaits that decision. Draft PR45 remains at the prior published HEAD. Protected-template integrity and inherited mobile compatibility remain blockers. Phase7.2/7.3 actual acceptance NOT_RUN; Project sync PENDING_SYNC. Next action is owner authorization for the verified non-force publication and return of the published revision to the original independent reviewer.

## Prior independent review finding remediation checkpoint

Assignment GOV45-IR, owner-authorized bounded continuation from ce2569c1f09ccc8df30ce6dd9422d86eebea9474, base ae0bb9f0a66c153737cf3e728445cc3ecb626e13. Codex implementation/self-review, original independent findings supplied by owner, no formal approval inferred. Startup clean, single worktree, live refs match. Other open PR scopes remain separate, no competing writer observed. Historical unpublished workspace UNKNOWN. Prior Codex documentation reconciliation preserved.

Original outputs/PR45-independent-review.md, adversarial-results.json, adversarial-review.mjs and fixtures-linux.log were unavailable. Reconstructed fourteen owner-reported adversarial assertions independently in workspace outputs/ir45-reconstructed.mjs, baseline5 PASS/9 FAIL, corrected14 PASS. These are reconstructed assertions, not original reviewer artifact execution.

IR45-01 P2 corrected by original-offset destination edits after rendered-content extraction, preserving CRLF, literals, comments, escapes, unsupported constructs, labels and non-target bytes. IR45-02 P2 corrected by one shared extractor for validation and transformation, including angle targets/titles/images, encoded paths, queries/fragments, local references and directory semantics. Unsafe destinations remain unchanged for normal failure reporting. IR45-03 P2 corrected by recognizing valid opening fences before parsing info-strings as comments, with post-fence authority and broken-target tests for backticks and tildes, comments containing fences and invalid backtick info. IR45-04 P3 corrected by marking SSH/raw nested findings historical and documenting current commands, grammar and limitations. Fix commit SHA is recorded after publication in PR45 receipt.

Linux Node24.22.3/Git2.56.1:96/96 governance tests PASS, preserving81 and adding15. Reconstructed14/14 PASS. Full/focused committed scans, both simulations, actual generated copies and modern task checks, determinism, whitespace, exact paths and Snapshot v2 byte comparison recorded in the exact-revision PR receipt after commit. Windows not tested; historical symlink EPERM remains explicit. Only checker, tests, README and canonical brief changed in this slice. Protected template and SSH correction preserved unchanged, cumulative scope six files.

Project read-back19 items, PR45 absent, PENDING_SYNC, no mutations. Phase7.2/7.3 actual operational acceptance NOT_RUN. Independent re-review by original reviewer pending. App attribution and protected-template integrity results must remain separate, inherited mobile Expo compatibility remains outside scope. Keep Draft, no merge or bypass. Next action is return published revision and evidence package to original reviewer through owner handoff. No external reviewer message is sent without a destination/authorization.

## Prior documentation reconciliation checkpoint

Owner authorizes GOV45-DOCS, continuing existing Draft #45 from b45039445085e0c3753096896c6407d53a2db47d, base ae0bb9f0a66c153737cf3e728445cc3ecb626e13. Codex resumes its previous remediation, implementation/self-review only. Scope expands by the SSH login brief and protected template only. Startup clean, one local worktree, live refs match. Other open PRs31/47/48 show no edits to those paths. Owner assigns this bounded writer; no lock or cross-workspace certainty claimed. Historical unpublished workspace UNKNOWN.

Fixed two confirmed scanner state regressions, comment openers inside inline code and raw HTML blocks hiding later rendered prose, including indented example state. All78 prior tests preserved, three new tests give81. Corrected SSH line941 to committed canonical archive with no fragment. Added placement-aware copying via exported read-only placeTaskTemplate and explicit template marker. Both copy simulations transform supported relative links and validate resolved Git targets/anchors. Same-depth links unchanged, nested links rebased, raw-copy historical fixtures preserved. README includes exact copy command and unsupported syntax. Modern copied records checked in regression coverage. Snapshot v2 function unchanged.

Validation on Linux Node24.22.3/Git2.56.1:81/81 fixtures PASS; focused/full committed scans and both destination simulations verified in PR receipt after commit, with zero genuine broken links targeted. Actual copied records, not synthetic operational execution, validate modern structure. Whitespace/scope/determinism and attribution/integrity range scans recorded separately. Template is explicitly protected by integrity matcher. Expected App integrity FAIL must remain visible; no guard modification or bypass. Independent review, attribution success, runner evidence and all other prerequisites precede any eligible human-owner-only exception, no merge authorization.

Project3 contains19 items and no PR45 item. Issue16 is closed, Done and scoped to completed PR17 Project-policy delivery, so it is not this task's canonical tracker. Recommend standalone PR45 membership, status Blocked for protected integrity and inherited mobile failure pending independent review/owner disposition. No duplicate item or write. PENDING_SYNC. Phase7.2/7.3 actual operational acceptance NOT_RUN. Mobile Expo compatibility remains separately owned and unchanged. Next action is independent review of full published diff and disposition of security/mobile gates. Preserve Draft.

## Prior review remediation checkpoint

Owner-authorized continuation in existing Draft #45, assignment GOV45-REMEDIATE, Codex implementation and self-review. Initial HEAD 0fe7a1e08246e4bb96238491c8e497c5e80b4169, base ae0bb9f0a66c153737cf3e728445cc3ecb626e13, live refs unchanged at startup. Clean worktree, one local worktree, no competing open PR on the four paths observed. Historical unpublished workspace UNKNOWN. Previous Codex work delivered the 72-test hardening. Current contribution corrects hidden Markdown evidence and centralizes structural routes in the existing inventory, adds explicit modern task selection and documents full-scan rollout and scoped proposals. No Snapshot v2 function changes.

Confirmed defects were HTML comments supplying headings/links/fields, indented and raw HTML code supplying links, and escaped links supplying authority. Six regression cases extend 72 to 78. Modern --task checks are explicit and structural, require the existing template fields and sections and leave archived and historical layouts compatible. Placeholder/authenticity/operational evidence remains a human/live-evidence responsibility.

Minimal proposals are recorded in scripts/governance/README.md. SSH line 941 canonical destination is ../archive/2026/2026-12-06-codespaces-ssh-context.md. Seven nested placement failures comprise four workflow, two review and one completion link. Affected brief, protected template and shared policy were not edited. Full scan remains FAIL with the inherited link, focused smoke PASS. No workflow change. Full CI strategy is supplemental full JSON reporting followed by authorized writer corrections before adopting a clean-baseline criterion.

Inherited mobile compatibility failure on initial HEAD is https://github.com/im-tnyx/TK-Money/actions/runs/51251736506/job/158312538476 . Packages expo/linking/router/splash-screen/sqlite/updates remain unchanged at 58.1.4/58.0.17/58.1.1/58.0.15/58.0.19/58.0.24 with requested patch ranges recorded by CI. Responsible scope is mobile dependency maintenance, outside #45. Final hosted results and exact published SHA belong in the PR receipt after publication. Local tests use Node24.22.3/Git2.56.1, 78/78 PASS, focused and full scans separately recorded there, deterministic output and whitespace checked.

Only the canonical brief and the three scripts/governance files are authorized. Project read-back still 19 items with no exact #45 item, membership/status PENDING_SYNC, no write. Independent review pending, self-review only. Actual Phase7.2/7.3 operational acceptance NOT_RUN. Keep Draft, no merge. Next safe action is independent review of the published revision and owner coordination for the retained documentation findings.

## Prior hardening checkpoint for Draft PR #45

| Field | Evidence |
| --- | --- |
| Task / assignment | AI-GOV-CHECKER / GOV45-HARDEN, owner-coordinated, Codex implementation and self-review |
| Approval | Owner's PR #45 hardening request supersedes the earlier hold for this slice only. Existing Draft, sync, bounded implementation, non-force push and PR documentation only. |
| Previous work | ChatGPT GOV6-R3 delivered Snapshot v2 through #44, then ChatGPT synchronized #45 at `57de1c17a296125cec21df10b4ce49962d8873db`. Prior assignment inactive. Historical unpublished workspace UNKNOWN. |
| Initial refs | ci/ai-governance-validation at that HEAD. Live main `ae0bb9f0a66c153737cf3e728445cc3ecb626e13`. Initial PR metadata still showed older base `328586169dee2ea37a8a074dfae9861e7c614ba3`. Five ahead, one behind, empty three-dot diff against live main. |
| Sync / assignment baseline | `faf48295fe4cdded33a37ca4efec6646a9e9bf74` preserves both parents, exact main tree. Clean isolated checkout, no other local worktree or observed competing open PR on these paths. No cross-workspace lock. |
| Last implementation | Codex `947158540b92be65c6e6a2cf9bd4d9752483642e`. Only this canonical brief follows the implementation. Verify final SHA, current base, publication and hosted checks in [Draft #45](https://github.com/im-tnyx/TK-Money/pull/45) and live refs after push. |
| Project #3 | 2026-12-23 04:54 UTC, 19 items, exact standalone PR absent, status unknown. PENDING_SYNC for membership and In Progress to review reconciliation by owner. No Project write authorized. |
| Local / remote | Local main baseline fetched. Publication read-back PENDING_SYNC at preparation. Keep Draft, no merge, settings, workflow, guard, shared policy, mobile or backup changes. |

### Scope and acceptance

Codex extended only scripts/governance/check.mjs, check.test.mjs and README.md in that directory plus this brief. Verify mandatory committed documents, structural prompts, routing links, nested placement and deterministic findings without changing Snapshot v2, CLI exit codes or live authority. Existing scope, ancestry, reservations, stale evidence, transition and required-check checks remain supplemental. The workflow still runs unprivileged fixtures and a focused scan. No live sync, startup gate or automatic approval.

Historical read-only comparison: [Tnyx main](https://github.com/im-tnyx/Tnyx/tree/8d775806d392fbc4d098f3d41c0119fbed423940) supplied reference examples of inventory, virtual copy, engineering lifecycle and thin client instructions. TK-Money's adopted contracts are repository-local: its Node checker verifies its own committed documentation inventory, placement-aware copies, headings, tables, links, actual diffs and Project #3 lifecycle evidence. The external repository is neither a runtime dependency nor an authority for current TK-Money instructions. This wording preserves the comparison's provenance; no Python migration, duplicate registry or client adapter was adopted.

Live default-branch rules in both repositories require squash PRs, strict App 5032971 attribution and integrity, thread resolution and force/deletion protection. TK allows other methods at repo level, lacks ruleset signature enforcement and stale dismissal, and has admin-role PR-only integrity bypass. Tnyx restricts repo methods to squash, requires signatures and stale dismissal and lists no bypass. Both use trusted base code. Tnyx separates scanning from publication and disables checkout credential persistence. Assess signer support, bot compatibility, reviewer capacity, isolated credentials and protected-file maintenance before separately authorizing changes. Only the human owner may use TK's documented eligible integrity exception. Admin access does not establish technical separation.

### Validation and next action

Linux Node 24.22.3, Git 2.56.1. Original governance 60/60, expanded 72/72 on implementation source, unchanged attribution 501/501 and integrity 48/48. Full committed implementation scan 81 docs, 696 links, 98 anchors, FAIL solely on inherited .ai/tasks/2026-12-06-codespaces-ssh-login-context.md line 941 targeting an archived file. Nested raw template simulation exposes seven links needing rebasing. Owner coordination required for unrelated brief or protected template edits. [Main mobile job](https://github.com/im-tnyx/TK-Money/actions/runs/50634810893/job/156241526036) failed preparing Projects-card preview, publish skipped. No app or device acceptance inferred.

Handoff REVIEW pending exact published results, independent technical review and owner disposition of inherited findings. Required failures or unavailable required evidence block delivery. Phase 7.2 actual transfer acceptance and 7.3 parallel operation remain NOT_RUN. Access separation unverified. Verify expected remote HEAD, publish only by fast-forward, then reconcile exact checks and review on #45. No merge permission.

## Historical delivery record for PR #36

| Field | Value |
| --- | --- |
| Task / historical implementation assignment | AI-GOV-CHECKER / GOV6-R3 |
| Status | Original checker delivered via #44; future #45 automation on hold, live coordination acceptance NOT_RUN |
| Objective | Verify actual committed path scope, shared reservations and safe writer transfer evidence, retaining existing read-only checks |
| Historical implementation owner / coordinator | ChatGPT GOV6-R3 bounded checker correction / repository owner |
| Historical implementation approval evidence | Owner explicitly requested resolution of PC-01 through PC-03 after the Phase 7.3 audit. Existing checker scope only; no new PR/branch, other assignment takeover, close/delete, consolidation, merge, bypass, access or Project change. |
| Historical branch / base / prior head | `ci/ai-governance-validation` / `aabb7d4816c165476673d498b1aad77c4d67bd3d` / `712dff2555657a4fbeaae77b930b9734671fcd79` |
| Historical prior implementation | `712dff2555657a4fbeaae77b930b9734671fcd79` (GOV6-R2); verify published head by read-back |
| Checkpoint publication sync | Original implementation delivered in #44; #36 relocation receipt verified at `7fd1619ed7c032eae82ffca2e2160b12f0d8137e`; follow the current canonical #36 brief and live PR for this documentation correction |
| Project / local sync | PENDING_SYNC: direct Project read-back and full repo checkout unavailable; isolated Git fixtures only |

## Historical checkpoint — checker delivered; future automation on hold

The original five-path #45 checker scope (source, fixtures, README, read-only fixture workflow, existing task brief) was delivered through [PR #44](https://github.com/im-tnyx/TK-Money/pull/44) in signed main squash `ef9cc789bc49069760f47baac423a28107658209`; all five original source path contents were verified identical on that main revision before this documentation reconciliation. Main [60/60 checker fixtures](https://github.com/im-tnyx/TK-Money/actions/runs/49023219598/job/150789548481) PASS. No duplicate implementation is needed. Snapshot v2 remains supplemental, not a required merge gate, startup gate or proof of real concurrent ownership.

Actual Phase 7.3 coordination acceptance remains NOT_RUN until the first real applicable parallel assignments. Existing [Draft #45](https://github.com/im-tnyx/TK-Money/pull/45) is reserved unchanged for a separately authorized, evidence-based automation improvement; no new assignment or implementation is authorized now. Existing #36 records this delivery and checkpoint only. See the [canonical governance brief](2026-12-12-ai-governance-v2.md). No change to checker code, workflow, schema, required checks, access or protections. Local/Project synchronization PENDING_SYNC.

**Current next action:** Keep #45 on hold; no candidate publication, checker reimplementation, transfer or automation work under GOV6-R3. Continue only separately owner-authorized future improvements; collect actual Phase 7.3 evidence during applicable real work. For the current #36 documentation reconciliation, follow the canonical governance brief and verify its fresh exact-head checks and review. No merge or new assignment is implied.

## Historical checkpoint — Phase 7.3

> **HISTORICAL — not current instructions.** All implementation, assignment, scope, validation and next-action statements below describe the earlier checker candidate, including the retained Phase 7.2 and validation headings. They do not reactivate GOV6-R3 or authorize changes to #45. Original evidence remains available at the [exact #45 revision](https://github.com/im-tnyx/TK-Money/blob/ba7f11bf438ce2f5d74866805c49b52b3062fcc2/.ai/tasks/2026-12-12-ai-governance-checker.md).

PC-01: [checker](../../scripts/governance/check.mjs) now reads NUL-delimited committed Git diff paths, comparing cumulative delivery (base to head) and current assignment (assignmentBase to head) against their separately approved literal scopes. Checks deletion, rename endpoints, mode changes, component prefixes, invalid path bytes, baseline ancestry and unavailable evidence. Older approved changes can be outside a narrower current assignment; they still must be in the delivery scope. No net-tree check can prove absence of transient reverted edits or semantic authorization.

PC-02: version 2 temporary snapshot adds coordinator provenance and explicit exclusive shared-path reservations for the root router, package files and CI, plus other declared shared paths. Detect missing, overlapping or orphan reservations and conflicting claims; report cumulative candidate path/prefix collisions independently of current reservations. No new permanent task registry. Current overlapping branch-owned router evidence needs coordinator reconciliation; do not overwrite other branches, including the frozen Finance reference and active D1 work. This code does not claim actual live exclusive reservations are established.

PC-03: require revision-bound assignment baseline, current writer and workspace evidence, and prior release/owner replacement with distinct superseded assignment ID for transfer. Unknown/conflicting workspace evidence requires Blocked/BLOCKED. Preserve competing work, recheck expected head before non-force publication and verify read-back. Actual independent incoming transfer in AI-GOV-36 remains pending; released GOV36-R7 is not reclaimed here. No technical lock or permission separation is claimed.

Context continuity and publication acceptance are independent. An incoming agent may recover repository context and perform authorized isolated preparation/testing without representing unknown workspace evidence as CLEAR or activating a remote writer. Preserve Snapshot v2, PC-01/02/03 and all existing fixture and security gates. The prior independent transfer blocker applies to affected publication, not to context discovery or unrelated authorized development.

### Phase 7.2 — continuity documentation checkpoint

| Field | Value |
| --- | --- |
| Previous agent | ChatGPT GOV6-R3 |
| Previous agent work | PC-01/02/03 actual Git diff, shared reservations and writer-state validation |
| Last commit agent / SHA before correction | ChatGPT GOV6-R3 / `8b14c73f995a909f922e39c51428c19138e53a27` |
| Current agent | ChatGPT, current bounded documentation correction |
| Current agent work | Clarify checker boundary for routine Agent switching; no executable or schema changes |
| Next action | Verify published revision and fresh hosted checks; integrated acceptance remains open |
| Publication / security | Candidate preparation; prior unknown workspace and actual live coordination/security acceptance remain unresolved, not claimed PASS |

The 60-test evidence below belongs to the prior tested blobs. This documentation correction does not reactivate GOV36-R7 or GOV6-R3, waive a security gate, or claim fresh CI. The live branch HEAD and existing PR receipt must be read back after any authorized publication.

Snapshot contract version 2 intentionally rejects version 1; regenerate from verified evidence rather than only changing the version. See [usage and schema](../../scripts/governance/README.md#assignment-snapshot-version-2) and [coordination contract](../../scripts/governance/README.md#actual-committed-diff-and-coordination). No external dependency, workflow or new required check.

Allowed paths: [checker](../../scripts/governance/check.mjs), [fixtures](../../scripts/governance/check.test.mjs), [usage contract](../../scripts/governance/README.md), this brief. No root policy, application, dependency, fixture workflow, access, ruleset, other branch or Project mutation. Existing governance policy candidate at `5cc695b37489113eab71977406a969cb2cdc82c5` is design evidence only; do not write under its released assignment.

## Validation — current revision

> **HISTORICAL validation checkpoint.** Heading retained for existing links; the results and pending checks below refer only to the original candidate revision, not the current #36 or #45 state. Refer to the current checkpoint above for the delivered checker and follow-up disposition.

Exact local prior source blobs verified: checker `1ac7f52ec20ab3789206b90da1147acc5e29154e`, tests `ffd74be574bd71096a1b6648ec0a39a31b3e9dcc`. Baseline 45/45 PASS. Expanded Node v22.16.0 / Git 2.47.3 fixture suite 60/60 PASS (15 additional cases), using disposable repositories with actual Git operations. Exact tested candidate blobs: checker `3a3870c03ec1d31ff92e8655265bf528979c109e`, tests `0f6b0486b9ee82ca17a71bd5859abd99e119ae0f`. Tests include unauthorized additions, deletion/mode/rename, invalid and non-UTF8 paths, unavailable evidence, historical scope baseline, baseline hiding attempts, malformed writer evidence, required shared reservations, orphan/conflicting reservations, exact/prefix delivery collisions, unknown workspace, previous assignment presence and stale expected-old-ref rejection. Local synthetic fixture operations do not modify the real repository; no independent review, full live snapshot, live simultaneous Agent run or complete Project verification. Fresh hosted exact-head checks were pending at that historical observation.

Historical next action (superseded, not current authority): verify candidate publication and fresh hosted fixtures, then coordinator reconciles actual shared-file reservations/overlapping delivery evidence and owner-operated actual transfer. Do not mark PC-02/03 live acceptance PASS from fixtures. Human/agent technical separation remains open for Phase 7.4; no change to access controls. Full integrated validation remains Phase 7.5. Preserve all existing branches and PRs. Prior scope and tests are immutable historical evidence, not current authorization.

## Current checkpoint — Phase 7.1 GOV-06

Historical only: [immutable section](https://github.com/im-tnyx/TK-Money/blob/712dff2555657a4fbeaae77b930b9734671fcd79/.ai/tasks/2026-12-12-ai-governance-checker.md#current-checkpoint--phase-71-gov-06).

## Scope

Historical only: [immutable section](https://github.com/im-tnyx/TK-Money/blob/712dff2555657a4fbeaae77b930b9734671fcd79/.ai/tasks/2026-12-12-ai-governance-checker.md#scope).

## Validation and remaining limits

Historical only: [immutable section](https://github.com/im-tnyx/TK-Money/blob/712dff2555657a4fbeaae77b930b9734671fcd79/.ai/tasks/2026-12-12-ai-governance-checker.md#validation-and-remaining-limits).

## Handoff

Historical only: [immutable section](https://github.com/im-tnyx/TK-Money/blob/712dff2555657a4fbeaae77b930b9734671fcd79/.ai/tasks/2026-12-12-ai-governance-checker.md#handoff).
