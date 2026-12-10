# TANIK MOBILE BUILD

Status: QA4c executable CI PASS; QA4d-A signing design proposed, not wired; actual native build/upload NOT_RUN. No verified APK is available yet. See the [task roadmap](../.ai/tasks/2026-12-09-mobile-qa-build.md). This is not an EAS build or production release.

## Manual workflow

Once separately reviewed and delivered to the default branch, open Actions > TANIK MOBILE BUILD > Run workflow. Use the workflow from main. Only a fresh dispatch by the repository owner is admitted; reruns, other actors and non-main workflow refs are rejected by the reviewed workflow. Dispatch again when the selected source moves.

| Input | Main build | PR build |
| --- | --- | --- |
| platform | android | android |
| mode | build | build |
| source | main | pr |
| pr_number | empty | open owner PR number, for example 31 |
| expected_sha | empty or exact current main SHA | exact full lowercase 40-character PR head SHA |

Dropdowns expose platform `android | ios | all`, mode `build | release`, and source `main | pr`. Defaults: android/build/main. A selected branch must be represented by an open same-repository owner PR and its exact head SHA; arbitrary branch names are not admitted. Only Android testing build is currently implemented. iOS/all are explicitly rejected until QA6/QA7; release is main-only and explicitly rejected until QA8. No downgrade, skipped-build success or release artifacts are possible in this slice. Mode is checked at admission, both source revalidations, final verifier and staging; public build-info schema v2 binds platform and buildMode. The workflow file stays `mobile-qa-build.yml` to avoid unnecessary path churn.

Main selection resolves the immutable dispatch commit, verifies it is still current main, and rejects conflicting inputs. PR selection checks numeric PR identity, owner account ID, both repository IDs and names, open state, base branch main, exact expected head and base SHA, and merge-base equality with current main. The PR must be ahead of and not behind main. The selector checks the PR and main again after the comparison. Explicitly admitted owner drafts are permitted for synthetic QA; this is not independent review or production approval. Forks and arbitrary refs are not admitted. If any check fails, reconcile or dispatch again.

## Trust boundaries

- The workflow runs admission logic from the trusted main dispatch SHA, not from the selected PR. Actions are pinned, checkout does not retain credentials, and only contents/pull-requests read permissions are granted. The ephemeral GitHub token is scoped to the metadata step; no EAS token, protected Environment, release credentials, build secrets or artifact publishing are involved in QA1c.
- The runner receives user inputs via environment variables, not shell interpolation. The selector validates before constructing API paths, uses fixed repository and GitHub host, bounded read-only metadata requests, validates response fields and writes only validated numeric/SHA/enum outputs. The admission job does not check out or execute selected source. The preparation job uses a separate scratch checkout.
- The checks in a reviewed workflow are not an authorization boundary against a separately modified workflow run on another ref. Repository permissions and secret/environment protections must remain enforced independently. The QA build lane must never have privileged secrets or write tokens.
- QA1c revalidates live admission, compares all six immutable outputs including mode and verifies exact checked-out SHA, manifest and lock digests in a disposable workspace. It performs npm ci with lifecycle scripts disabled, not app execution. Later native-generation steps must revalidate again before executing selected app code and must never receive privileged credentials. Admission success is neither compile success nor proof of device acceptance.
- Expo Go, its Projects card, existing EAS build/OTA and Codespaces Live are unchanged. Future QA identity/signing and encrypted financial storage remain separately gated; use synthetic data only, never release credentials or real financial records.

## Android native preparation (QA1c)

| Tool | Selected baseline |
| --- | --- |
| Runner | ubuntu-24.04, image revision recorded |
| Node / npm | 24.22.3 / 11.19.1, verified |
| Java | hosted JDK 17, actual patch recorded |
| Android SDK | android-37.0 |
| Build tools | 37.0.0, 36.0.0 |
| NDK / CMake | 27.1.12297006 / 3.22.1 |
| Gradle | expected 9.4.1; exact generated wrapper and checksum gate at QA2b |
| Expo / React Native | locked 58.1.2 / 0.88.2 |

The Android package set follows the inspected PR #31 diagnostic setup and Expo SDK 58 defaults. The current full-app lock pins @react-native/gradle-plugin 0.88.2, @expo/config-plugins 58.0.14 and @expo/prebuild-config 58.0.21. New native baseline versions require deliberate toolchain reconciliation rather than silently installing an arbitrary SDK. JDK patch, runner image and SDK command-line tools are hosted-runner inputs, not bit-for-bit frozen. Do not silently accept new SDK licenses.

The preparation job checks out only reviewed orchestration from the dispatch SHA, installs the SDK packages, then revalidates source metadata. It fetches the immutable commit from the fixed public repository into a fresh runner-temp Git repository with no inherited system/global Git configuration, credential helper or submodule/LFS checkout. Only regular tracked files are admitted; generated native trees, symlinks, gitlinks, Git attributes, local npm/env configuration and unmaterialized LFS pointers are rejected. It requires the tracked manifest, lock, Expo config and assets. Registry lock entries must contain integrity and use npmjs.org tarballs; no file/git/workspace dependency imports. The checkout and both manifest/lock SHA-256 values are reverified before and after locked dependency installation. npm lifecycle scripts are disabled and the npm cache is private to the run. The job does not execute app configuration, prebuild, sign, compile or publish.

Owner accepted the QA2a isolated identity/signing policy with Go on 2026-12-10 IST. QA2b implements scratch native generation; QA2c implements ephemeral signing; actual execution remains pending. QA2b must inspect the actual SDK template, verify and pin the generated Gradle wrapper/distribution checksum and decide any required dependency lifecycle scripts. The expected wrapper version is from the SDK 58 bare-minimum template, not a verified generated full-app wrapper. No Android build acceptance is claimed at QA1c.

## QA4b canonical standalone identity (current candidate)

The owner-directed target for new standalone Tanik builds is `com.tanik`, display name Tanik, slug/scheme `tanik`, and no .qa package suffix. QA4b implements this in the Android scratch projection, generated namespace/application ID checks, APK badging, merged manifest/resource verification and public build-info. Owner now approved `com.tanik` for shared Expo/EAS Android and iOS config as well. Project ID, preview workflow, channel and Expo Go runtime policies are unchanged. Old-ID installs cannot upgrade in place. iOS bundle ID is configured; standalone IPA build remains QA6. Native signing, store availability and device acceptance remain unverified.

The shorter package prefix includes the legacy `com.tanik.tio` namespace. Reject both that namespace and its former QA descendants in source/merged provider authorities, including placeholders that would resolve to them, and require the exact new package, scheme, custom permission and resource identity. Shared source identity is approved; Play/App Store identifier availability, credentials and device migration remain gated. Same-ID EAS and standalone apps cannot coexist as separate native installs; never install synthetic builds over real data. Actual Expo Prebuild, Gradle, manifest, provider/deep-link behavior on device and existing EAS device behavior remain NOT_RUN. Keep synthetic-only, backup exclusions, embedded development JS, disabled QA OTA, no EAS metadata and run-local signing unchanged; never install over real-data storage. Persistent signing is QA4d. QA4c now defines the manual interface and testing artifact names; actual native run remains unverified.

## QA4d-A persistent Android signing design (proposed; not wired)

**Decision gate:** source package com.tanik is approved for Android/iOS; key custody and signing/distribution policy are not yet approved. A prior EAS cloud keystore is documented for com.tanik.tio, not verified for com.tanik. Inspect the actual com.tanik EAS Android preview credential (and Play App Signing status if applicable) privately before any generation/import. An APK certificate SHA-256 is public, not a signing key. Existing EAS account/project, preview profile, channel and workflows are not to be replaced. Do not run credentials:configure-build or download credentials during this design checkpoint.

### Recommended lane policy

| Request | Proposed signing policy | Update boundary |
| --- | --- | --- |
| Android/build/pr | Existing per-run ephemeral debug key; synthetic fresh-install-only across distinct certificates | Owner branch remains exact open PR SHA; no persistent or production secrets |
| Android/build/main | Dedicated persistent test key, only after owner custody decision, protected signing implementation and review | Stable test-to-test updates on synthetic-only test device/profile; compatible version code required |
| Existing EAS preview | Keep current credential custody and workflow; verify its new-ID certificate privately | If certificate differs, cannot update the standalone installation; no forced uninstall or data clear |
| Android/release/main | Separately reviewed release/app-signing and Play upload-key policy, no debug/test key reuse | QA8; disabled until production distribution and data-policy approval |
| iOS/build or release | Apple certificate/provisioning and device/export-method policy | QA6/QA8; separate custody and platform gates |

Do not sign debuggable/synthetic APKs with the production app-signing certificate: on the same package, a compatible signature can permit an update into an existing app sandbox. Never install a synthetic build over real financial storage even if signatures match. The public repository's downloadable test artifacts are synthetic-only. A stable test key is a different signing identity, not a different package ID; it does not make EAS, Play or production upgrades compatible. Prefer a dedicated synthetic test Android profile/device. If repeated owner-PR upgrades become essential, separately authorize a narrow test-only signing admission contract bound to reviewed source SHA and measured artifact digest, not unrestricted signing of arbitrary PR bytes. Until then PR builds stay ephemeral. Do not reuse any existing key until its purpose, ownership, fingerprint and future distribution compatibility are established.

### Owner-side Windows setup (conditional, not executed)

1. Privately inspect existing com.tanik credentials with the pinned EAS CLI's interactive credential menu; do not select generate, replace, delete, import or download without explicit disposition. Record only approved public certificate fingerprints, key purpose and custody/backup confirmation; never paste secret values in the task/PR/chat. If a verified existing dedicated test key already meets this policy, prefer reuse over generation. A Play upload certificate is not necessarily the certificate on installed Play APKs.
2. Only if no suitable test key exists and owner approves new custody, use Windows JDK 17 keytool in a private directory outside every repository, with encrypted storage and backups. Example PowerShell commands; passwords entered interactively, not included in commands:

```powershell
keytool -genkeypair -storetype JKS -keystore tanik-test.jks -alias tanik-test -keyalg RSA -keysize 2048 -validity 10000
keytool -list -v -storetype JKS -keystore tanik-test.jks -alias tanik-test
```

Record the certificate SHA-256 normalized to 64 lowercase hex characters (remove colons). Retain encrypted offline backups of the keystore, and store passwords separately in a password manager; test restore and fingerprint equality without sharing key material. Loss or compromise freezes persistent builds; do not auto-generate a replacement or promise an update path after a certificate change. Owner must approve rotation/recovery and distribution impact.
3. Proposed GitHub Environment **android-qa-signing** for the stable test key only; **android-release-signing** reserved for QA8 and **ios-signing** for QA6/QA8. This intentionally refines the earlier generic android-signing name to prevent mixing QA and release custody. Create only after explicit owner approval and verified repository access controls. Restrict deployment branches to main, require independent trusted reviewer, prevent self-review and disallow admin bypass where supported. Repository is public; actual Environment policies and active branch rules cannot be read through this connector. If an independent reviewer cannot be configured, keep cloud persistent signing disabled; separately reviewed local signing on the owner's Windows PC or ephemeral QA remains possible. GitHub's workflow ref protection is necessary but insufficient for selected source; explicitly enforce selected source main as well. Never place production or QA signing material in repository-wide secrets accessible to arbitrary workflows.

| Kind | Name in android-qa-signing | Purpose |
| --- | --- | --- |
| Secret | ANDROID_KEYSTORE_BASE64 | Encoded test JKS |
| Secret | ANDROID_KEYSTORE_PASSWORD | Store password |
| Secret | ANDROID_KEY_ALIAS | Alias |
| Secret | ANDROID_KEY_PASSWORD | Private key password |
| Variable | ANDROID_CERT_SHA256 | Expected public test certificate digest |

Base64 is encoding, not encryption. Verify encoded size against GitHub's secret limit; do not create a plaintext Base64 file or echo encoded bytes. Use the authenticated GitHub Settings UI or a reviewed stdin-only secret upload procedure after approval. No key, password, secret, environment or protection rule is created in QA4d-A.

### Future implementation boundary (QA4d-B)

- Current compile helper generates and removes a run-local QA JKS. Retain that working candidate for PR/fresh-install tests; do not inject persistent credentials into Gradle, npm, Expo Prebuild, selected source, caches, shared home or the existing build runner. Persistent signing must be a separate reviewed job on a fresh GitHub-hosted runner, using only trusted main orchestration and pinned tools. Require exact admitted main SHA, current workflow/ref and immutable run/attempt and source/manifest/lock provenance; revalidate after approval and before signing. No selected-source scripts or build-provided executables/configuration run in that job.
- Proposed transport: an immutable, narrowly allowlisted intermediate unsigned or ephemeral-signed APK plus bounded measured evidence, bound to the exact build run, source SHA, artifact ID and archive/payload SHA-256. Validate archive size, paths, file count, duplicate entries, symlinks, checksums and all metadata before handling it; do not use broad extraction or a cache as a trust boundary. An ephemeral-signed intermediate is acceptable only after actual SDK tests prove replacement of the old signature with exactly one expected signer; prefer an unsigned/zipaligned intermediate if it preserves the existing verification contract. Artifact digests do not prove reviewed source or content by themselves. Reviewers must see exact source/run/digest, and admission must bind signing to the accepted immutable bytes. Never accept arbitrary artifact IDs or cross-run uploads as a signing oracle.
- Credential-free pre-sign validation verifies canonical package/variant, embedded synthetic development bundle, disabled OTA/backup, reviewed manifest/permissions and ABI/ELF/ZIP gates. Then protected signer verifies the test keystore and public certificate against the pinned fingerprint before signing. Decode only into private runner-temp files with restrictive permissions; pass passwords via supported environment/file mechanisms rather than command-line values. Fail closed on missing or malformed key/cert, unexpected signer, unapproved ref/mode, wrong source/artifact digest or failed checks; do not fall back silently to ephemeral signing. No secret-bearing logs, outputs, artifacts or caches; cleanup on success/failure and disposable runner on cancellation.
- Align before signing; verify final APK signature and exactly one expected certificate, ZIP integrity and 16 KiB alignment, manifest, bundle and native libraries after signing. Recompute final APK bytes and SHA-256; bind pre-sign and final provenance and compare all non-signature payload content. Update schema/fixtures to distinguish ephemeral-debug from persistent-test; never rewrite old measured evidence as if it described the final APK. Preserve the public three-file contract Tanik-debug.apk, SHA256SUMS, build-info.json; no persistent intermediate artifact in final bundle. Keep deviceAccepted=false until measured device tests. Future AAB/IPA signing needs separate handling; do not treat Play upload key as direct APK app-signing key.
- Version policy: before stable upgrades, measure installed package, signing certificate and versionCode; enforce same expected certificate, increasing versionCode for upgrade acceptance, and no auto-uninstall/reset on mismatch/downgrade. Check reproducible versioning and monotonicity across approved main builds. Test two consecutively signed APKs with synthetic data, restart/offline, rejected wrong certificate/digest, wrong source/ref and mode, missing/malformed secrets, no key leakage, independent static verification, no unexpected uploads, and final SHA256SUMS verification. Exact-head full CI and independent trust-boundary review precede delivery. No credential material in test fixtures; disposable synthetic test certificates only.

Official references: [Android app signing and Play keys](https://developer.android.com/studio/publish/app-signing), [apksigner](https://developer.android.com/tools/apksigner), [zipalign](https://developer.android.com/tools/zipalign), [Expo credentials](https://docs.expo.dev/app-signing/app-credentials/), [GitHub Environment protections](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments), [GitHub binary secrets](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets).

**Next:** owner privately verifies com.tanik credential state and chooses reuse of a verified dedicated test key or new test key; approve the recommended main-only persistent lane and Environment/reviewer custody plan before QA4d-B. If unavailable, record the blocker and obtain an explicit decision to proceed with ephemeral-only first Android delivery. No native dispatch, release or data activation is approved here.

## QA2a isolated Android identity and signing (historical; identity superseded by QA4b)

Owner acceptance: Go on 2026-12-10 IST in the PR #33 project conversation following the explicit QA2a identity/ephemeral signing proposal. Approval covers isolated synthetic QA and fresh-install policy, not production identity or stable key custody.

| Field | Existing Expo/EAS/native identity | GitHub Android QA |
| --- | --- | --- |
| Application ID | com.tanik.tio | com.tanik.tio.qa |
| Display name | Tanik | Tanik QA |
| Slug | tanik | tanik-qa |
| Deep-link scheme | Existing Expo configuration | tanik-qa, no production intent filters |
| Expo owner / EAS project | tnyx-23 / existing project ID | omitted; never publish or register a second EAS project |
| Updates | existing native fingerprint / Expo Go SDK policy | disabled, embedded bundle only, no update URL or channel headers |
| Data | existing gated finance runtime | synthetic only; Android package-private app storage, allowBackup false |
| Signing | existing EAS/production credentials unchanged | ephemeral debug key per run; fresh-install testing only across distinct keys |

The pure [identity helper](../scripts/native/mobile-qa-identity.mjs) produces a QA configuration projection from the verified resolved production configuration, checks the existing project identity, strips production EAS/OTA metadata and conflicting deep links/service config, preserves UI/config plugins, and refuses unreviewed extra service metadata. It does not write or replace app.config.js, app.json, config/expo-project.json or eas.json. QA2b must apply the projection only in the prepared scratch source after live admission revalidation, without calling selected source with credentials; preserve selected plugins and verify final resolved Expo config, generated Android package/label/schemes, manifest, update metadata and build variant after plugins. QA2b wires this helper into the manual scratch preparation job. Actual native generation and JS bundling have not been executed in this session.

The historical separate package normally creates separate Android app sandboxes; this no longer applies to the canonical shared ID; it does not by itself guarantee encryption or prevent device-to-device transfer. Require native manifest allowBackup=false and reviewed data-extraction/backup exclusions (cloud and device transfer), no production provider authorities, app links or shared UID, and device evidence at QA5. A QA config marker is descriptive, not an application security boundary: the existing finance runtime stays synthetic-only with real-data admission blocked. Do not change finance source, enable production storage or bypass existing development gates to make a test pass. If release-like JS disables synthetic testing, QA2b must design and test a separately reviewed embedded QA runtime; no assumption that ordinary release bundles preserve __DEV__.

### Signing and install policy

For the first synthetic APK, use a fresh run-local debug/test key generated later in a private temporary directory using the approved JDK, not the runner's pre-existing key and never a production/EAS key. Do not commit, cache, log or upload key material or passwords. The later Gradle configuration must explicitly select that temporary key, verify certificate SHA-256 and record only public certificate fingerprint with provenance. The QA package and label remain stable, but distinct per-run certificates do not allow in-place updates. An actual installed certificate and candidate certificate must be measured; the pure signingDecision helper only classifies fresh installation, matching-certificate upgrade candidate or mismatch. Matching certificates alone do not prove install/upgrade compatibility (version code and APK validity also matter). Never auto-uninstall, reset or clear data to bypass an Android signing mismatch. Preserve existing QA data if an update is refused.

Restart/recovery tests on the same installed binary do not require another key. Cross-build upgrade acceptance requires a stable QA-only certificate and separately approved custody, revocation and loss policy. If required later, prefer a separate trusted signer with no selected PR execution or access to a production signing key; do not expose signing secrets to source build jobs or weaken repository protections. Until then cross-build upgrade acceptance is NOT_RUN / blocked when certificates differ. No actual key generation, secret/environment creation, release signing, EAS publishing, device install or production data approval in QA2a/QA2b.

## QA2b native generation and embedded development bundle

Revalidate owner admission after locked install in a metadata-only step. Native preparation uses env -i and a new private HOME/TMPDIR, no inherited GitHub/Expo token or Actions output paths. This is environment isolation, not a sandbox against deliberately malicious source. No privileged signing secrets or upload capability in this lane.

Require the reviewed source Expo config and existing Router/splash plugin shape; drift or dev-client host overrides stops for review. Convert scratch app.json to QA config, remove only scratch app.config.js, verify resolved config before/after plugins (allow only SDK 58 and default Router web async-route metadata). Use bundled expo/template.tgz from the locked Expo package explicitly, never a floating SDK tag. Run Expo compatibility and prebuild --no-install; reject manifest/lock changes and unexpected tracked edits.

Verify generated applicationId/namespace, label, QA schemes, provider authorities, no shared UID and disabled update metadata in the source manifest. Add explicit legacy/cloud/device-transfer exclusion resources with allowBackup=false. Actual merged manifest, additional OS transfer modes and physical behavior remain QA3/QA5 gates; no claim of encrypted storage.

Pin Gradle 9.4.1 binary ZIP SHA-256 2ab2958f2a1e51120c326cad6f385153bb11ee93b3c216c5fccebfdfbb7ec6cb and wrapper JAR SHA-256 55243ef57851f12b070ad14f7f5bb8302daceeebc5bce5ece5fa6edb23e1145c from [official Gradle release checksums](https://gradle.org/release-checksums/). Validate actual generated JAR/properties and write distributionSha256Sum in scratch; recheck before Gradle execution using a fresh Gradle home at QA2c. Fail closed on template drift.

Use SDK 58 ExpoReactHostFactory useDevSupport=false only in scratch MainApplication, explicitly select debug as Gradle variant that skips automatic bundling, and export:embed the real Expo Router entry with dev=true, minify=false, skip-server and native assets. Existing __DEV__ synthetic gates remain unchanged; no real-data activation. Require development marker in bundle prelude; record SHA-256 of bundle, template, wrapper, manifest and host in scratch evidence JSON. Remove any bundled template debug keystore; QA2c implements fresh ephemeral signing and compilation. QA2b itself does not sign, compile or upload. Device acceptance remains separate.

## QA2c ARM64 debug APK compilation

After the prepared native project and embedded bundle exist in the same disposable workspace, the compilation helper independently checks the admitted HEAD, original manifest/lock digests, expected tracked scratch modifications, QA static config, and all recorded preparation hashes (config, native manifest, backup XMLs, host, Gradle files, template and bundle). It refuses stale native output, template signing keys and unexpected changes. Actual prebuild and wrapper validation must succeed first; regression CI does not prove this.

Use the verified Gradle 9.4.1 wrapper JAR directly, a new private build HOME and Gradle home, and only the debug task :app:assembleDebug with -PreactNativeArchitectures=arm64-v8a. The job is bounded to 105 minutes with a 55-minute compilation step and 45-minute Gradle subprocess. No release build, shared Gradle cache, EAS or persistent credentials. Initial scope is physical ARM64 Android, not x86 emulator, 32-bit or iOS.

The helper creates a fresh JKS key with JDK 17 keytool in a private signing directory (RSA 2048, 365-day validity, random per-run password); public certificate digest is measured from DER. Patch only the reviewed template debug signing block, passing the temporary key path/password via process environment, never a committed or printed value. Gradle has access only to this disposable QA key, not a production key. Remove the signing directory in finally on success/failure; hard runner termination still relies on disposable runner cleanup. Environment isolation is not a hostile-code sandbox. No persistent secrets or stable signing custody are introduced.

Require exactly one APK at android/app/build/outputs/apk/debug/app-debug.apk with matching output-metadata.json, package, label, version, debuggable flag and ARM64 ABI. Verify APK signature using apksigner, exact fresh certificate digest and single signer; test ZIP, reject duplicate/path traversal/signing-key entries and check packaged JS bytes/hash against the prepared development bundle. Recheck source/native input digests. Scratch evidence android/tanik-qa-apk-evidence.json contains public certificate, APK, bundle and source hashes, size, version and ABI, but never signing material. These are basic compilation acceptance checks, not the complete merged-manifest/backup/permissions/ABI and artifact verification contract at QA3a. No APK or evidence is uploaded at QA2c; no download is available. Actual manual run and physical install/launch/recovery remain NOT_RUN. A new certificate cannot update a previous differently signed QA installation; never automatically uninstall or clear data.

## QA3a final APK verification and provenance

A separate credential-free step runs after compilation. It rechecks source/orchestration SHA, manifest/lock digests, preparation/compile evidence, APK size/hash, exact output metadata, QA package/label/version/debug flag, fresh signing certificate and v2/v3 signature. It uses the SDK apksigner, aapt, aapt2, apkanalyzer, zipalign (check-only) and unzip; Python 3 standard-library XML parsing is required on the hosted runner. No selected application modules are loaded by the verifier. See [apkanalyzer](https://developer.android.com/tools/apkanalyzer) and [zipalign](https://developer.android.com/tools/zipalign).

Read the actual compiled manifest and resource table, require QA launcher/scheme, no shared UID, disabled OTA, allowBackup=false, no backup agent or exported provider, distinct QA authorities, exact reviewed permissions and protected exported components. Verify both backup resource references bind to a single default compiled XML with all nine storage domains excluded in legacy, cloud-backup and device-transfer rules. Unreviewed permissions, components, notification version or alternate resources fail closed. The initial permission policy accounts for the SDK debug template's overlay permission, legacy external storage capped at API 32, normal baseline permissions and conditional notification permissions on the inspected Expo Notifications 58.1.11 source. Existing debug-template cleartext setting is recorded, not proof of network isolation. Additional transitive notification/badge permissions or merged components may require an explicit reviewed policy refinement after the first actual build; do not widen the policy blindly. Static checks do not guarantee absence of network traffic, encryption or all OEM backup/transfer behavior.

Verify ZIP integrity and 16 KiB alignment of uncompressed shared-library entries, require ARM64 ELF64 AArch64 headers for all native libraries including React Native and Hermes, reject known sensitive filenames, and verify the exact embedded bundle bytes. QA4a additionally checks every ELF PT_LOAD segment for valid alignment of at least 16 KiB. Static checks do not prove actual 16 KiB device compatibility or constitute a complete secret scan. Record the source, base and trusted orchestration SHA, immutable run identifiers, toolchain baseline, APK/version/ABI/certificate/hash, manifest findings, native library hashes and preparation hashes in android/tanik-qa-verification.json. This is local measured provenance, not signed supply-chain attestation or independent review. It records fullIntegrityAccepted=true only after the static checks and deviceAccepted=false; the earlier compile evidence remains unchanged. No upload in QA3a; QA3b must independently verify this report and stage only the allowed files. Actual native build and verifier execution remain NOT_RUN until authorized workflow delivery.

## QA3b GitHub artifact packaging and download

After successful final APK verification, a distinct credential-free staging step reads the local verification and compile evidence and rechecks the admitted source, base/orchestration, run identity, manifest/lock digests, all required verification flags, package, ABI, version, toolchain, certificate, and measured APK size/hash. Reconstruct a bounded public build-info schema rather than copy the raw report, environment, logs or scratch paths. Verify the staged APK certificate and badging again using the Android SDK. Reject missing, stale, changed, symlinked or unexpected files. Stage into a fresh runner-temp directory separate from source and orchestration, and check its exact file set plus both checksums before upload.

The pinned [upload-artifact v7.0.2](https://github.com/actions/upload-artifact/releases/tag/v7.0.2) action receives exactly three file paths, not a directory wildcard. Requested retention is seven days (subject to repository policy), compression 0 for already compressed APK, fail on missing output, no overwrite or hidden files. Default success gating prevents upload after failed admission, build, verification or staging. Artifact name: Tanik-Android-Build-<full-source-SHA>-run-<run-ID>-attempt-<attempt>. Only current run's runtime artifact upload capability is used, no write-scoped GitHub token, production secret, release or persistent key.

| File | Contents |
| --- | --- |
| Tanik-debug.apk | Verified ARM64 debug APK, renamed without modifying bytes |
| SHA256SUMS | SHA-256 of Tanik-debug.apk and build-info.json |
| build-info.json | Public schema v2 platform/buildMode, source/run/toolchain/version/signing certificate/bundle hashes and static verification summary; deviceAccepted=false |

After authorized main delivery and a successful manual workflow, open the run summary or Artifacts section, download the ZIP while available, extract it and run sha256sum --check --strict SHA256SUMS from the extracted directory (or use an equivalent local SHA-256 utility). Compare the source SHA and certificate fingerprint in build-info.json before installing. The summary archive digest is the GitHub artifact ZIP digest, not the APK hash. Download requires GitHub sign-in and repository access; this repository is public, so treat the artifact as public synthetic test distribution. No real financial data, database, signing files, raw logs, credentials or whole scratch tree may be uploaded. The APK may contain embedded application source/assets; filename checks are not comprehensive secret detection. Do not use this lane for production or expose credentials to selected code. Local provenance is not cryptographically signed attestation. Different ephemeral signing certificates cannot update each other; never auto-uninstall or clear data.

Actual workflow dispatch, native execution, upload, download and physical-device verification remain NOT_RUN until reviewed delivery. QA4a is an integrated regression and source audit, not permission to merge or bypass the protected workflow.

## QA4a integrated source and regression audit (2026-12-10 IST)

QA3b exact-head mobile and fixture CI passed, as did required attribution. The integrity guard reported the sole protected workflow path. This is not a completed native run. The full PR diff at d7cad51 contained 20 paths, only QA helpers/tests/docs/workflow and the five approved compatibility version updates; no tracked native trees or changes to existing Expo Go/EAS/Codespaces workflows. PR #31 at a28927619bf498cdd224dd1fa1267e371ce71110 was read-only: same reviewed SDK/native lock baseline and app configs, additional SQLite/Notifications and finance scripts. It must be reconciled with new main before it is eligible under source admission.

Resolved findings:

- The final verifier previously compared the original Gradle digest to the preparation evidence itself. Reverse only the exact QA signing block and require patch round-trip, then recompute the original SHA-256. The public artifact must also bind the signed Gradle hash to compile evidence.
- ZIP alignment and ELF architecture checks were not a check of ELF load segments. Validate ELF64 AArch64 program header table and every PT_LOAD segment (minimum power-of-two alignment 16384, congruent file/virtual offsets, bounded file range). Reject malformed or unaligned libraries. Record per-library alignment and load segment count in local verification, publish minimum alignment in build-info. Share the final check list with artifact staging; reject missing alignment evidence. See [Android 16 KB page-size guidance](https://developer.android.com/guide/practices/page-sizes). This adds a static acceptance gate, not proof of working 16 KiB devices. If an actual dependency fails, review and rebuild it; do not silently weaken the gate.
- Preflight now checks all expected Android inspection tools, JDK keytool, Python and unzip before expensive native preparation. New regression cases exercise the reverse signing patch, malformed/unaligned ELF fixtures, and report-to-artifact checks.

Residual risks and acceptance: no real SDK/template/Gradle execution, merged manifest output or APK available in this environment; first actual build may surface toolchain, plugin, permission or library drift. Local Node 22/npm 10 do not meet declared Node 24/npm 11; Android SDK missing and direct GitHub clone cannot resolve DNS. Current CI validates existing mobile exports and focused tests, not native compilation. Selected owner source executes on the same disposable hosted runner as the verifier/upload; environment scrubbing is not a malicious-code sandbox, and local reports are not signed attestations. Treat admitted code and artifacts as trusted-owner synthetic QA only. No independent review or device evidence. Retain required protected-workflow gate and obtain explicit owner merge authorization separately; do not dispatch the manual workflow from an unreviewed branch. Project #3 PENDING_SYNC.

## Verification

The focused source-admission tests are in [tests/preview/mobile-qa-source.test.mjs](../tests/preview/mobile-qa-source.test.mjs), included by the existing preview test glob without changing existing CI. Run:

```bash
node --test tests/preview/mobile-qa-source.test.mjs tests/preview/mobile-qa-workspace.test.mjs tests/preview/mobile-qa-identity.test.mjs tests/preview/mobile-qa-native.test.mjs tests/preview/mobile-qa-apk.test.mjs tests/preview/mobile-qa-verification.test.mjs tests/preview/mobile-qa-artifact.test.mjs
```

The protected-workflow integrity check will intentionally report failure when this new workflow is in a PR. Follow the existing [attribution guard policy](commit-attribution-guard.md); no bypass is performed here. Independent exact-head review, owner authorization, and the existing policy must precede delivery. No workflow dispatch or device acceptance is implied by this candidate.
