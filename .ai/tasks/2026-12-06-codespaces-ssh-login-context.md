# Codespaces SSH login context recovery

| Field | Value |
| --- | --- |
| Status | In progress; production Live Preview blocked pending reviewed correction |
| Objective | Restore provider-established identity and local observer authentication for trusted SSH controller calls without weakening existing gates |
| Implementation owner | ChatGPT, GitHub-connected session, sole writer for this slice |
| Coordinating owner | Repository owner |
| Approval evidence | Owner request 2026-12-06: go ready to review follow agent.md, after the approved narrow login-context plan |
| Branch / base SHA | `fix/codespaces-ssh-login-context` / `acdfa77d974f0cf9126f1eb931db1072cb840eaf` |
| Last implementation commit | Task checkpoint first; exact implementation HEAD recorded on PR |
| PR | Separate PR, ready for review only after source and applicable CI evidence |
| Tracking Issue / Project item | [Issue #7](https://github.com/im-tnyx/TK-Money/issues/7), existing canonical item |
| Project status / metadata | Last owner-side verified Blocked, P0 Foundation Task v0.1.0; Issue #21 In Progress |
| Project sync | PENDING_SYNC for direct live board read, 2026-12-06; keep Blocked and preserve all other fields, no duplicate or Project write |

## Required context

- [AGENTS.md](../../AGENTS.md), [Project guide](../../.github/PROJECTS.md), [review guide](../../.github/REVIEW_GUIDE.md), [attribution guard](../../docs/commit-attribution-guard.md), [preview runbook](../../docs/EXPO-PREVIEW.md).
- [Prior diagnostic task](2026-12-06-codespaces-ssh-context.md) and [Issue #7](https://github.com/im-tnyx/TK-Money/issues/7) actual diagnostic and owner terminal evidence. Main pointer remains historical; do not overwrite shared pointer.
- Trusted main `acdfa77d974f0cf9126f1eb931db1072cb840eaf`, owner-squashed PR #25: 744/744 main tests/fixtures, both platform exports and main Projects-card publication PASS. Preserve Currency Draft PR #22 at `c6e23bcdeed677726f89651e37f433050d63cbe4` (788/788 exact-head tests, both genuine App guards PASS).

## Verified production and owner-side evidence

- [Actual Actions diagnostic](https://github.com/im-tnyx/TK-Money/actions/runs/47633266620/job/146030470932) on exact trusted main: Linux and CODESPACES true, name and provider-local token absent, canonical workspace true. API identity and availability gates passed before/after the probe. Earlier run 47633166895 failed closed with SSH_DIAGNOSTIC_NOT_AVAILABLE.
- Owner's Windows direct remote Node stdin command reproduced name mismatch and missing token. External interactive SSH confirmed SSH_CONNECTION, name and token present. The owner then used bash --login -s with a fixed boolean-only shell program and observed Linux, exact name, token presence and ghu_ format all true. This demonstrates a viable login context, not token authorization or trusted startup provenance.
- Prior stat-only report found non-root-owned group/other-writable provider metadata. Owner reference flags show system and user startup files exist and provider-related references, but no complete initialization chain or reviewed file contents. Ordinary login startup runs profile code; the existing same-UID remote execution trust limitation is not an isolation boundary. Do not blindly trust metadata, inject expected name or copy credentials.

## Scope and decisions

- Allowed writes: this brief; .github/scripts/codespaces/run-active-preview-login.mjs; .github/workflows/expo-pr-preview.yml; tests/preview/active-preview-session.test.mjs; tests/preview/ssh-login-context.test.mjs; docs/EXPO-PREVIEW.md. All other paths read-only, including diagnostic runner/probe, existing active controller, Metro scripts, EAS workflow, devcontainer, dependencies, product and Currency files.
- Candidate design: only two trusted active-controller SSH call sites use a fixed login-shell command. Preserve Node stdin program bytes, operation argument tuple, independent API dedicated-name/ID/owner/repository/label/Available verification, existing controller checks, worker token IPC and stripped child env. Validate the exact owner/repository/main/dispatch/first attempt and argument shape on the runner. Reuse bounded diagnostic transport and report parser. Use a read-only login context probe before each control call and require actual Linux/context/name match, provider-local token presence/format and workspace match. No manual identity/token fallback or credential forwarding. Redirect login stdin away from program stream; only fixed safe arguments. Do not emit raw profile/SSH output. Keep other Live steps, Stop, EAS, lifecycle and wake/queue policy unchanged.
- **Blocking review prerequisite:** owner-side login-shell success does not establish trusted startup provenance. Before merge/production use, review the actual transitive system/user login initialization and provider data provenance, including the writable metadata concern; explicitly disposition residual same-UID trust and profile side effects. The candidate is for review, not approval to execute arbitrary unreviewed startup code on production. A failed probe or transport must stop before further source sync; no retry/fallback to a broader token. Do not claim atomic remote state or protection from malicious same-UID code. Existing login may execute code before the streamed probe; redaction cannot make that a trusted provenance check.
- No new PAT, secret, Environment, permission change, direct profile sourcing, credential-file contents, environment dumps, rebuild, editing Codespace changes, shared pointer changes, branch rewrite, PR #22 merge or production dispatch. Owner authorization covers implementation/review only. Protected workflow change is expected to fail integrity; no exception authorized.

## Validation and review

- [ ] Exact-head tree and allowed path comparison; unchanged controller and other workflow steps.
- [ ] Regression tests: exact command and safe arguments, login stdin delivery, positive/negative report and credential isolation, bounded/noisy transport, identity and availability denial, fixed success/error reporting, workflow placement and unchanged Stop/EAS.
- [ ] Executable GitHub mobile and fixture CI plus exact-head genuine App 5032971 checks. Expected integrity denial solely for protected workflow. GitHub-only; local working tree, git diff --check and direct authenticated provider shell unavailable.
- [ ] Independent security review and actual startup provenance disposition; no fabricated approval. Owner separately authorizes merge and any integrity-only PR exception, then verifies post-merge CI before separate production dispatch.
- [ ] Actual Live, automatic refresh, Stop/no wake, Ready OTA and Android/iOS acceptance remain pending in Issue #7. Diagnostic or CI success is not production recovery.

## Handoff

Publish task checkpoint before source. Keep Issue #7 open/Blocked; no duplicate Project card. Preserve PR #22 Draft and PR #25 source. Next: implement narrowly scoped candidate, verify exact-head CI and present blocking startup provenance and protected delivery findings for review.

## Candidate implementation checkpoint

- Implemented bounded runner and two live controller call-site replacements, reusing the unchanged diagnostic bounded transport/parser and existing active controller. A per-call completion nonce is appended to the original trusted stdin bytes to reject ordinary premature successful exits; it is not a security attestation. Additional direct Linux fixture and mocked transport/authorization/failure tests; no provider runtime claimed. Expected fresh CI and exact candidate SHA recorded on PR.
- Startup provenance is a blocking review finding, not resolved by this code or test fixtures. No merge or production dispatch; source candidate for independent review. Local repository and direct Project access unavailable.

## P2-01 review remediation (2026-12-06)

- Owner authorized the next remediation following the exact-head review of `e957c4000d2eb89e6d659c1fa93c2119fc7ea8f3`. Within existing allowed paths, replace semicolon-only unset with builtin unset and explicit failure exit; deterministic real Bash fixture marks restricted synthetic variables readonly, runs the actual generated command body and proves no Node execution or completion on failure. Prior positive login fixture remains.
- P1-01 startup provenance and P1-02 protected workflow gate remain open. Inherited nested executable config (P1-03) and oversized refresh checkpoint (P2-02) are separate approved hardening slice from trusted main, with disjoint source paths and its own brief/PR; do not claim they are fixed by this commit. No merge or production dispatch. Prior 753 tests remain historical; expected 754 at new head, pending fresh CI. Project direct verification PENDING_SYNC.

## Latest main integration (2026-12-06)

- Owner explicitly requested integration of latest main into PR #26 only. Previous PR HEAD `ced4295bbe3c781449cae85ba8aa002706df4dfb`; previous common base `acdfa77d974f0cf9126f1eb931db1072cb840eaf`; current trusted main `9a34d336fbf59c0288818b547cdae9ff22de3bc7`, the verified normal squash of [PR #27](https://github.com/im-tnyx/TK-Money/pull/27). Main post-merge [mobile and Projects-card CI](https://github.com/im-tnyx/TK-Money/actions/runs/47642885748), [fixture CI](https://github.com/im-tnyx/TK-Money/actions/runs/47642885698) and [attribution audit](https://github.com/im-tnyx/TK-Money/actions/runs/47642885714) completed successfully; 754/754 tests/fixtures on that exact main.
- The six existing PR paths and seven incoming main paths are disjoint. Preserve the published branch history via a two-parent merge commit, first parent previous PR head and second parent current main. Import all seven main file entries byte-for-byte; preserve every existing PR entry except this evidence checkpoint and the planned runbook reconciliation in docs/EXPO-PREVIEW.md. No additional functional source change, force-push, branch deletion, or protection edit.
- Integrated shared semantic source policy and verified pre-import size-denial recovery come from main, not new PR #26 implementation. P2-01 fail-closed sanitization stays unchanged; P2-02 specific checkpoint defect and P1-03 specific nested configuration admission are delivered by PR #27. The broader same-UID credential and Expo session boundary, actual transitive startup provenance (P1-01), and protected workflow delivery (P1-02) remain blocking. The post-fetch 128 MiB check is not a network or disk quota.
- Fresh integrated CI expected 764 tests/fixtures (58 theme, 187 preview, 501 attribution, 18 integrity); exact integrated result must be verified separately. App 5032971 integrity denial is expected solely for .github/workflows/expo-pr-preview.yml; no exception or merge authorization. Technical integration is not independent security approval or production readiness.
- Keep [Issue #7](https://github.com/im-tnyx/TK-Money/issues/7) open/Blocked. Issue records a verified owner-side post-merge board observation (Issue #7 Blocked, Issue #21 In Progress); direct live board access for this integration is unavailable, PENDING_SYNC, no Project write. Local main/branch and git diff --check unavailable in connector-only session. Preserve shared current pointer, PR #22 source HEAD `c6e23bcdeed677726f89651e37f433050d63cbe4` (currently Ready for review by independent owner-side action), PR #27 source and merged main. Next: exact-head integrated security re-review and resolve startup/credential isolation before separate merge and runtime authorization.
