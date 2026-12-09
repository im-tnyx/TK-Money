# Tanik Mobile QA Build

Status: QA1c admission and disposable Android preparation candidate. This workflow does not yet create an APK. See the [task roadmap](../.ai/tasks/2026-12-09-mobile-qa-build.md). This is not an EAS build or production release.

## Manual workflow

Once separately reviewed and delivered to the default branch, open Actions > Tanik Mobile QA Build > Run workflow. Use the workflow from main. Only a fresh dispatch by the repository owner is admitted; reruns, other actors and non-main workflow refs are rejected by the reviewed workflow. Dispatch again when the selected source moves.

| Input | Main build | PR build |
| --- | --- | --- |
| platform | android | android |
| source | main | pr |
| pr_number | empty | open owner PR number, for example 31 |
| expected_sha | empty or exact current main SHA | exact full lowercase 40-character PR head SHA |

Main selection resolves the immutable dispatch commit, verifies it is still current main, and rejects conflicting inputs. PR selection checks numeric PR identity, owner account ID, both repository IDs and names, open state, base branch main, exact expected head and base SHA, and merge-base equality with current main. The PR must be ahead of and not behind main. The selector checks the PR and main again after the comparison. Explicitly admitted owner drafts are permitted for synthetic QA; this is not independent review or production approval. Forks and arbitrary refs are not admitted. If any check fails, reconcile or dispatch again.

## Trust boundaries

- The workflow runs admission logic from the trusted main dispatch SHA, not from the selected PR. Actions are pinned, checkout does not retain credentials, and only contents/pull-requests read permissions are granted. The ephemeral GitHub token is scoped to the metadata step; no EAS token, protected Environment, release credentials, build secrets or artifact publishing are involved in QA1c.
- The runner receives user inputs via environment variables, not shell interpolation. The selector validates before constructing API paths, uses fixed repository and GitHub host, bounded read-only metadata requests, validates response fields and writes only validated numeric/SHA/enum outputs. The admission job does not check out or execute selected source. The preparation job uses a separate scratch checkout.
- The checks in a reviewed workflow are not an authorization boundary against a separately modified workflow run on another ref. Repository permissions and secret/environment protections must remain enforced independently. The QA build lane must never have privileged secrets or write tokens.
- QA1c revalidates live admission, compares all five immutable outputs and verifies exact checked-out SHA, manifest and lock digests in a disposable workspace. It performs npm ci with lifecycle scripts disabled, not app execution. Later native-generation steps must revalidate again before executing selected app code and must never receive privileged credentials. Admission success is neither compile success nor proof of device acceptance.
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

Native generation is intentionally deferred until QA2a selects an isolated QA app identity/signing policy. QA2b must inspect the actual SDK template, verify and pin the generated Gradle wrapper/distribution checksum and decide any required dependency lifecycle scripts. The expected wrapper version is from the SDK 58 bare-minimum template, not a verified generated full-app wrapper. No Android build acceptance is claimed at QA1c.

## Verification

The focused source-admission tests are in [tests/preview/mobile-qa-source.test.mjs](../tests/preview/mobile-qa-source.test.mjs), included by the existing preview test glob without changing existing CI. Run:

```bash
node --test tests/preview/mobile-qa-source.test.mjs tests/preview/mobile-qa-workspace.test.mjs
```

The protected-workflow integrity check will intentionally report failure when this new workflow is in a PR. Follow the existing [attribution guard policy](commit-attribution-guard.md); no bypass is performed here. Independent exact-head review, owner authorization, and the existing policy must precede delivery. No workflow dispatch or device acceptance is implied by this candidate.
