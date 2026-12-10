# C8d.3b Dual-ABI storage diagnostic APK

| Field | Value |
| --- | --- |
| Status | Implementation candidate; CI/build and device validation pending |
| Objective | One isolated debug APK for ARM64 physical Android and x86_64 emulator |
| Implementation owner | ChatGPT, bounded owner-approved slice |
| Coordinating owner | Repository owner |
| Approval | Owner requested continuation after Android PASS and agreed to Dual-ABI + durable Account handoff |
| Branch / base | `feat/finance-domain-foundation` / `929d6799ac691cd0f459b142875932af26362616` (tracker/evidence-only checkpoint); last tested source `3deea22b7dbc7fc93ec37b2aa54239b149c0f78c` |
| PR / Issue | [Draft #31](https://github.com/im-tnyx/TK-Money/pull/31), [Issue #9](https://github.com/im-tnyx/TK-Money/issues/9), open |
| Project #3 | PENDING_SYNC; direct item unavailable; intended native activation status Blocked; preserve metadata |

## Required context and scope

- Read [Account agent tracker](../ACCOUNT-AGENT.md), root [AGENTS](../../AGENTS.md), [prior Android evidence](2026-12-10-account-diagnostic-reservation.md#c8d3a-hosted-and-physical-checkpoint-2026-12-10-ist), [guard guide](../../docs/commit-attribution-guard.md).
- Allowed write paths: `.github/workflows/storage-diagnostic-apk.yml`, `tests/preview/storage-diagnostic-prep.test.mjs`, tracker and this brief. Same existing draft branch only. Keep workflow actor/repository/PR/ref admission, read-only permissions, checkout provenance, isolated scratch project, dependency audits, SQLCipher flag, embedded dev bundle, identity, debug signing, checksum and owner-only label trigger intact. No app/provider/fixture logic, dependencies, production build, guard configuration, secrets, main or merge.
- Build `:app:assembleDebug` with `-PreactNativeArchitectures=arm64-v8a,x86_64`; output one universal debug APK. Require exactly those ABIs in both aapt native-code and ZIP entries, no duplicates, no nested native-library paths, nonempty React Native/Hermes/Expo SQLite libraries for each ABI and exact bundle digest. Expo SQLite library name verified in upstream `expo-sqlite@58.0.18` Android CMake `PACKAGE_NAME "expo-sqlite"`; React Native/Hermes names follow the repository's QA verifier. Preserve exact artifact name and metadata; record both ABIs in build-info. Packaging verification is not runtime or SQLCipher capability acceptance.

## Validation and review

- Source baseline: `3deea22` full locked CI 1943/1943, Android/iOS JS exports PASS, owner physical disposable safety + restart PASS. Documentation-only parent `929d679` verified on PR branch. Exact new head checks must be obtained; no inherited CI claim.
- Executed 16 synthetic ZIP/badging cases on local Python 3.13 for candidate verification block: both ABI orders accepted; missing, duplicate, wrong badging, missing each of six required libraries, unexpected ABI, nested path, zero-byte library, mismatched bundle and duplicate entry rejected. Verifier text SHA-256 `74dffc23a59954ece7afcfde6128aa9c532a97d9b4418223e560b46a5980975c` (synthetic verification script only, not APK). 20 added source regex assertions evaluated against candidate workflow and PASS. Two new preview tests await locked CI (expected 1945 total, subject to actual output). No full local checkout or native build available; `git diff --check` and independent review pending. Verify exact candidate changed paths and blob readback before normal expected-head update.
- Protected workflow diff is intentional, authorized for development only; Integrity Guard remains expected to fail. No bypass, protection edit or merge authorization. Review exact head and required App check identities; formal protected-change disposition is a separate owner action.
- Hosted build must compile both targets and verify artifact, exact SHA and new app ID, signature, bundle and checksum. Owner must initiate `storage-diagnostic-apk` label event; do not impersonate owner or claim build success from source checks.

## Handoff and device acceptance

1. Re-read [tracker](../ACCOUNT-AGENT.md), PR HEAD, checks, Issue and Project access. Verify fresh exact-head Mobile and Attribution CI; stop on a new executable failure. Then owner adds existing label (remove first only if already present and owner chooses to retrigger). Verify completed job and exact artifact/checksum.
2. Windows emulator: Android Studio x86_64 AVD with SDK-compatible API and virtualization; boot it, run `adb devices`, check `adb -s <emulator-serial> shell getprop ro.product.cpu.abilist`, install the verified new APK using `adb -s <emulator-serial> install <path-to-apk>`. Select correct emulator, no physical USB needed. Record AVD/API/ABI, exact SHA/app ID and hash. Open diagnostic, run fresh Account fixture once; only on PASS force-stop that diagnostic package, relaunch and inspect fourth button. Record both results; preserve failures. Same new APK can run on compatible physical ARM64 without replacing older SHA-specific sandboxes. Do not rerun existing fresh fixtures or clear/delete data.
3. Emulator evidence is development evidence only. Original Android owner evidence applies to exact prior source, not automatic acceptance of new binary or iPhone. C8d.3c fault testing, iPhone, V3 checklist, identity/advisories, integrity and separate approval remain before V10. No activation.
