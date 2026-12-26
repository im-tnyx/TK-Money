# Stage 2A — Main Expo card source cleanliness

| Field | Value |
| --- | --- |
| Task phase | Ready for review locally; Draft PR and hosted checks pending |
| Objective | Prevent the preview security test from making a clean main checkout dirty before Expo Go Projects-card preparation |
| Task / assignment ID | Stage 2A main Expo card recovery |
| Planning / review agent | Codex root, self-review only; independent review pending |
| Current implementation agent / coordinator | Codex root writes the two authorized paths; repository owner coordinates delivery |
| Previous agent / handoff state | Codex root in the prior Stage 2A session prepared the uncommitted one-file candidate; owner directed continuation and bounded publication |
| Previous agent work | Reproduced Python bytecode contamination and validated the two `-B` additions in the supported isolated environment |
| Current agent work | Preserve that candidate, add this brief, validate and publish one Draft maintenance PR |
| Pending work / next action | Run exact-scope checks, publish the verified candidate, then inspect exact-head hosted checks |
| Context / Development / Publication / Security | Context verified; development local; publication NOT_RUN; no protected path changed |
| Approval evidence | Owner's Stage 2A decoupling decision in this conversation authorizes these two paths, one new maintenance branch and one Draft PR; no merge or EAS deployment |
| Branch / base SHA / observed HEAD | `fix/main-expo-card-source-cleanliness` from main `ae0bb9f0a66c153737cf3e728445cc3ecb626e13`; expected prior remote branch absent |
| Last commit agent / SHA | No Stage 2A commit yet; main base `ae0bb9f0a66c153737cf3e728445cc3ecb626e13` |
| PR / canonical tracker | New Draft PR pending; [Issue #7](https://github.com/im-tnyx/TK-Money/issues/7) remains open; Project #3 item `PVTI_lAHOEDS0mc4BuGYZzhNcJc0` |
| Checkpoint publication sync | PENDING_SYNC until published head/base and PR body are read back |
| PR creation decision | Owner expressly approved one focused Stage 2A Draft PR from this branch to `main`; existing #45 governance and #47 backup PRs have separate scope |
| Project status / metadata | Issue #7 observed Blocked; other fields not changed or inferred |
| Project sync | PENDING_SYNC for this handoff; Project writes are outside this authorization, intended status remains Blocked |

## Required context

Follow [repository instructions](../../AGENTS.md), [task workflow](../core/workflow.md), [review guide](../../.github/REVIEW_GUIDE.md), [Expo preview architecture](../../docs/EXPO-PREVIEW.md), and the existing [main mobile workflow](../../.github/workflows/mobile.yml). Main `ae0bb9f` is the source baseline. [Last successful main card run](https://github.com/im-tnyx/TK-Money/actions/runs/49027286002) preceded [the failing main run](https://github.com/im-tnyx/TK-Money/actions/runs/50634810893); the latter passed exports, then failed the clean-source guard before its publisher could run.

## Scope and decisions

- Authorized changed paths: `tests/preview/restricted-preview.test.mjs` and this brief only. The test imports `signal-owned-metro.py` through Python; both importing subprocesses use `-B` to prevent writes to `scripts/codespaces/__pycache__`. Existing assertions, `-I -S`, subprocess environment and [prepared-card source validation](../../scripts/expo-go/main-source.mjs) remain intact.
- Stage 2B is **DEFERRED_PENDING_WRITER_COORDINATION** because PR #47's writer is unavailable. Do not change `package.json`, `package-lock.json`, PR #47, Expo dependencies, workflows, app code or EAS settings. The six-package Expo compatibility failure remains separately owned and visible.
- PR #45 remains open/Draft at accepted governance HEAD `9092cd026f756d17094d21d7b25a92c46f0c0e6d`; its Stages 3–5 await separate authorization. No PR #45 change, merge, bypass, additional PR or Project mutation is in scope.
- The current Stage 2A owner instruction approves this single Draft PR. Neither Issue #7 nor Project Blocked status authorizes delivery or merge. Main card restoration requires later successful main publication and device verification.

## Current checkpoint

Before the fix, the start-ticks test created untracked `signal-owned-metro.*.pyc`, and `recordPreparedCard` rejected the otherwise matching main SHA and SDK `58.0.0`. The clean isolated source passed the guard. Two repeated focused runs after the fix created no bytecode. The full restricted-preview file passed twice in the repository's isolated `node` Docker environment: 5 PASS, 0 FAIL, 9 existing synthetic opt-in SKIP. Main-card guard tests passed 4/4. A direct card check against an uncommitted worktree must still reject its dirty source; source cleanliness is preserved.

| Agent / session | Contribution | State | Evidence |
| --- | --- | --- | --- |
| Codex root, prior Stage 2A session | Reproduction, two-line candidate and isolated validation | Prepared | Local candidate at base `ae0bb9f`; no commit or hosted result |
| Codex root, current session | Branch, brief, scope verification and publication | In progress | This task brief; exact published SHA pending |

## Validation and review

| Criterion / check | Outcome | Revision / environment | Evidence or gap |
| --- | --- | --- | --- |
| Original bytecode/guard failure | PASS reproduction | Main `ae0bb9f`, isolated checkout | Untracked Python bytecode caused `main-source.mjs:52` rejection |
| Repeated corrected start-ticks test | PASS twice | One-file candidate, Cloud host | No new `.pyc` |
| Full restricted-preview file | PASS twice, 9 existing opt-in SKIP each | One-file candidate, canonical Docker image as UID 1000 `node` | 5 executed PASS, 0 FAIL; opt-in cross-UID suite not claimed |
| Main-card guard tests | PASS 4/4 | One-file candidate, Cloud host | Exact SHA, clean checkout, current remote and artifact checks retained |
| TypeScript | PASS | Two-file candidate, Cloud host | `npm run typecheck`; installed locked dependencies reused for this unchanged app source |
| Expo compatibility | FAIL inherited | [PR #45 hosted check](https://github.com/im-tnyx/TK-Money/actions/runs/51303079435/job/158482796440) | Six dependency patches remain Stage 2B |
| Exact two-file scope, whitespace and new brief links | PASS | Current candidate, Cloud host | Only this brief and the test changed; `git diff --check` and relative-link resolution passed |
| Attribution/integrity fixtures | PASS | Current candidate, Cloud host | Attribution fixtures 501/501 PASS; integrity fixtures 48/48 PASS |
| New PR hosted checks, App attribution/integrity | NOT_RUN | Published head pending | Reverify exact head and App `5032971` |
| Expo Go card main publication and device launch | NOT_RUN | Post-merge main/device | No operational acceptance claimed |

Technical review is self-review only. Independent review, formal GitHub approval and owner merge authorization are pending and distinct. A Draft PR is a review handoff, not delivery acceptance.

## Handoff

Expected publication is a normal non-force push of one bounded Stage 2A commit from main `ae0bb9f` followed by one Draft PR referencing Issue #7 without closing it. Recheck live refs, exact cumulative diff, PR head/base and hosted checks after publication. Keep Issue #7 Blocked; Project synchronization is PENDING_SYNC because no Project write is authorized. The next action is exact-scope local validation, then Draft PR publication if it passes.
