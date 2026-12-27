# PR #49 — Expo preview, SDK patches and repository references

| Field | Verified checkpoint |
| --- | --- |
| Repository / delivery | `im-tnyx/TK-Money`, [PR #49](https://github.com/im-tnyx/TK-Money/pull/49), `fix/main-expo-card-source-cleanliness` → `main` |
| State at this correction | Ready for Review, open, unmerged; reviewed predecessor HEAD `e165239ce520a8a279cbd843f31ba91069e1ff46`, tree `bf69c1122272ca261aa8f7a618900df1306d90e7`, base `ae0bb9f0a66c153737cf3e728445cc3ecb626e13` |
| Attribution | Three published predecessor commits (`6639ed3`, `d210f40`, `e165239`) have Author and Committer `TnyX <271889561+im-tnyx@users.noreply.github.com>`. GitHub reports them unsigned; do not call them Verified. |
| Current authorization | Correct this brief's cumulative file count, assess inherited advisories from existing JSON, make one focused documentation commit and normal push, and observe automatic CI. No merge, Project mutation, dependency edit, APK build or Expo publication. |
| Tracker | [Issue #7](https://github.com/im-tnyx/TK-Money/issues/7) open; Project #3 item `PVTI_lAHOEDS0mc4BuGYZzhNcJc0` Blocked. Main Projects-card publication and owner device verification remain open. |

Follow [repository instructions](../../AGENTS.md), [task workflow](../core/workflow.md), [review guide](../../.github/REVIEW_GUIDE.md), [Expo preview architecture](../../docs/EXPO-PREVIEW.md), and the [main mobile workflow](../../.github/workflows/mobile.yml). This brief records current delivery and historical scope changes. Live refs, checks and reviews remain authoritative.

## Historical authorization and delivered scope

The original **Stage 2A** authorization was limited to this brief and `tests/preview/restricted-preview.test.mjs`. A preview security test generated `signal-owned-metro.*.pyc` in the source checkout, causing the clean-source guard to reject Expo Go Projects-card preparation after successful exports. Commit `6639ed3` added `-B` to **both** Python subprocesses importing `signal-owned-metro.py`; existing `-I -S` isolation, process checks and clean-source guard were retained. At that stage Expo patch alignment was deferred and the PR was Draft. Those limits describe that historical phase, not the later delivery scope.

The owner subsequently authorized **Stage 2B** patch alignment in this existing PR. Commit `d210f40` updated six direct declarations: `expo ~58.1.5`, `expo-linking ~58.0.18`, `expo-router ~58.1.2`, `expo-splash-screen ~58.0.16`, `expo-sqlite ~58.0.20`, `expo-updates ~58.0.25`. The reviewed lockfile delta was 34 added, 19 removed and 34 modified package records (87 affected records, not unique packages). The same commit aligned the native QA version baseline and its direct tests. The trusted Expo Updates public certificate bytes and SHA-256 `901e7b0da287ca154fc09d982d37769b09ee291255b239265b5b0a8b75165baa` were preserved. An APK built against an older graph is not evidence for this graph.

The owner then authorized repository-specific reference cleanup in the same PR. Commit `e165239` corrected ten tracked documentation, script and test files. It removed obsolete unrelated project names from current instructions while retaining legitimate external dependencies, mandatory licensing and attribution, factual historical provenance, negative security fixtures and active infrastructure references. It did not change package resolution, Expo identity, application identifiers, OAuth or signing identity.

The preceding owner instruction authorized **this brief only** as the fourth focused commit, plus an accurate PR title and description. Live readback after that commit confirmed four commits and **20** cumulative changed files because this brief was already in the Stage 2A diff. The current owner instruction authorizes only this count correction as a fifth focused documentation commit. It does not authorize a source, test, dependency or workflow change. The resulting commit SHA belongs in PR metadata and external evidence after creation; it cannot be embedded in its own committed brief. If this correction succeeds, the PR will contain five commits and 20 cumulative changed files.

## Verification and open gates

| Area | Evidence at predecessor `e165239` | Remaining gate |
| --- | --- | --- |
| Hosted mobile and Preview | [Mobile run](https://github.com/im-tnyx/TK-Money/actions/runs/51987451893/job/160737701402) passed TypeScript, Expo compatibility, tests and Android/iOS exports | Recheck automatic checks on final HEAD. Main-only Projects-card publication was not run. |
| Governance and attribution | [Governance](https://github.com/im-tnyx/TK-Money/actions/runs/51987451906/job/160737701778), [attribution fixtures](https://github.com/im-tnyx/TK-Money/actions/runs/51987451907/job/160737702298), [App attribution](https://github.com/im-tnyx/TK-Money/runs/160738041064), [App integrity](https://github.com/im-tnyx/TK-Money/runs/160738048190) passed | Recheck final HEAD, App identity and live rulesets; no bypass. |
| Review | Prior independent Code and Security reviews addressed the preceding cleanup; owner reported Antigravity F-01/SEC-01 documentation findings | Independent Antigravity finding-level re-review on final HEAD is pending. Implementer verification is self-review. |
| npm advisories | Fresh base/PR lockfile comparison is recorded in separate SEC-02 evidence; no dependency edit is authorized | Inherited advisories need separate security disposition; no audit fix or unsupported downgrade. |
| Cross-UID test | The second helper retains `-B -I -S`; normal preview tests do not prove the opt-in case | Execute only in an existing authorized isolated environment or report NOT_RUN. |
| Native compatibility | Version-pinned QA verifier rejects older `expo-updates` graph; certificate trust remains fixed | Retained APK is historical evidence. Updated-graph binary/device acceptance is NOT_RUN. |
| Operational Issue #7 | Issue open and Project #3 item Blocked | Main Projects-card publication and owner Android/iOS device verification remain separate gates. Do not change Issue or Project status. |

## Handoff

Verify final PR HEAD/tree, commit attribution, lockfile byte identity, hosted checks and formal review rules after the documentation push. Update PR metadata with the actual five-commit/20-file scope and remaining gates. Prepare the independent Antigravity re-review handoff. Keep PR #49 open and unmerged; seek separate exact-head owner merge authorization only after mandatory technical, security and governance gates are satisfied.
