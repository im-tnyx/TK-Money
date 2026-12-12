# D04.6c.0 — Trusted native baseline compatibility preflight

> **HISTORICAL EVIDENCE — 2026-12-13 IST classification.** D04.6c.0 local trusted native-baseline preflight evidence. The canonical delivery receipt records PR #41 at `1aa38a3973aeec83cc4290544ed85317ea568288` for trusted QA baseline/Expo compatibility/locked CI policy. No new infrastructure PR or repeated preflight is authorized by the old handoff. Native-device and release gates remain separate. Start with the [compact Account handoff](active/account-persistence.md) and [canonical delivery acceptance](2026-12-12-finance-account-delivery-acceptance.md). See also the [Mobile QA handoff](active/mobile-qa-build.md) for outstanding QA/platform gates. All original status rows, assignments, instructions, headings and test results below are retained as evidence at their recorded revisions, not current authority or acceptance. [Immutable original](https://github.com/im-tnyx/TK-Money/blob/ef9cc789bc49069760f47baac423a28107658209/.ai/tasks/2026-12-12-native-baseline-preflight.md).

| Field | Value |
| --- | --- |
| Status | Locally validated correction; separate infrastructure publication review required |
| Objective | Trusted native QA admits exact reviewed Expo 58.1.2 and 58.1.3 tuples without weakening native gates |
| Implementation owner | Codex; self-review plus automated fixtures/preparation evidence |
| Coordinating owner | Repository owner |
| Approval evidence | Owner D04.6c.0: local preflight only; no commit, push, merge or APK dispatch |
| Checkout / base | Detached isolated /workspace/TK-Money-native-preflight; main 933575c8d042f4158f301c0ae948f58e2ea8d7cc |
| Selected app source | Existing Draft PR40 bc648bb6f1f5cd2c95ebe4b8b13b123b22dc50f3; unchanged |
| Failure | Run48943811745/job150534845442: Unsupported locked native baseline: expo |
| Proposed PR | Separate infrastructure PR only after owner review; none created |
| Tracking / Project sync | Historical native QA brief retained; no canonical new infrastructure item assigned. Project3 PENDING_SYNC, 2026-12-12 UTC: live canonical item/status unavailable; no duplicate/Done claim |

## Context and scope

Read root AGENTS, current pointer, finance, review/Project/guard guidance and existing native QA brief. Existing main and PR40 refs verified; original Account checkout remains clean and unchanged. Failure occurs in trusted-main workspace admission (58.1.2-only), before native generation. Native preparation independently hard-codes the same version, so changing only workspace admission would leave another failure.

Central trusted mobile-qa-native-baseline policy contains two immutable exact tuples: four existing common native packages and all28 changed packages in reviewed SDK correction, with version, registry tarball and SRI pins. Direct Expo/Router/SQLite/RN ranges are coupled to their tuple. Unknown versions and combinations of reviewed releases fail closed. Runtime/toolchain pins stay in TOOLCHAIN. No floating compatibility range or suppression.

Workspace uses the policy alongside its unchanged tree/manifest/registry integrity guards. Trusted native preparation rechecks installed package versions and exact ExpoReactHostFactory bytes before evaluating reviewed config, then checks exact template bytes before prebuild. Compiler and final verifier recheck the same installed baseline. Existing exact LocalNetworkPermission source/patch, wrapper/Gradle pins, host patch, permissions/backup/OTA, ABI/ELF, signing/certificate, source/manifest/lock digests and bounded artifact schema remain. Existing provenance already binds manifest/lock digests; no artifact schema expansion.

Allowed changes: one trusted native policy, workspace/native/compiler/final-verifier call sites, associated focused regression fixtures, task/current pointer. No workflows, source selector/admission semantics, signing controls, artifact staging/intake/finalization, App guards, dependency/lock changes, finance/storage, PR40 edits or app activation. PR-controlled prep scripts are never used as trusted orchestration. Only installed integrity-locked tooling and reviewed config execute in credential-free disposable preparation. No Expo Go stop/restart or APK compilation/signing/dispatch.

## Validation / review

Exact package tarballs fetched without lifecycle scripts; locked SHA512 verified independently. Both Kotlin files byte-identical across releases; templates individually pinned. Test both tuples plus mixed/unknown versions, missing packages, SRI/URL/installed drift, modified native host/template and existing signing/provenance negative fixtures. Actual trusted-candidate native preparation on both immutable source revisions is separate from a hosted APK build and device acceptance. Final validation: native-focused163/163 (subset), full Preview460/460, attribution501/501, integrity18/18; 979 unique guard-inclusive cases, zero failures/skips/cancellations/todos. TypeScript and locked npm ci --ignore-scripts PASS. Both actual trusted preparations and independent workspace/native/compiler digest-contract remeasurement PASS; manifest/lock unchanged, apkBuilt/deviceAccepted false. Package availability/locked SRI and both original Kotlin sources verified. Logs, exact tree/patch/path manifest, receipt and proposed separate PR scope are external in /workspace/d046c0-review/. Existing Expo offline-check warning is retained; exact allowlist/SRI/native source/template checks independently enforce admission. Initial credential-free installation lacked Cloud network routing and failed DNS; only the task-owned stalled npm process was stopped, then fresh scratch used infrastructure proxy routing without app/signing credentials. No shared Expo process was touched.

Self-review only; independent security/native review deferred to owner publication review. Existing security findings, native font/device acceptance and historical native QA gates stay open. No production/security clearance. Next action: return bounded local candidate and proposed separate infrastructure PR scope; await owner review/publication authorization.
