# Manual Google Backup development APK (proposed, not activated)

This profile extends `.github/workflows/mobile-qa-build.yml`. The existing `standard-qa` profile remains the default. No push, PR, schedule or production trigger creates a Google development APK. It becomes executable only after the reviewed orchestration is on trusted `main`, the protected Environment has been approved and configured, and the owner manually dispatches the workflow.

## Manual request

In **Actions → TANIK MOBILE BUILD → Run workflow**, select the current trusted `main` orchestration and enter:

| Input | Value |
| --- | --- |
| `build_profile` | `google-backup-dev` |
| `platform` | `android` |
| `mode` | `build` |
| `source` | `pr` |
| `signing` | `ephemeral` (credential-free intermediate only) |
| `pr_number` | `47` |
| `expected_sha` | exact current approved 40-character PR HEAD |

Admission rechecks the owner, repository, PR branch, current main, immutable HEAD and Git tree. A stale SHA, changed branch, fork, non-main workflow dispatch, release request or persistent-test selector fails. The `google_prepare` job checks out trusted main orchestration and fetches the PR source into a credential-free runner temp directory. It uses the validated JDK 21 opt-in while standard QA retains JDK 17. It receives the three public Expo identity variables (`EXPO_OWNER`, `EXPO_SLUG`, `EAS_PROJECT_ID`) from the repository variables in the build step only. These must be configured before dispatch after PR #47 incorporates the combined main. It installs the reviewed lock, checks Expo compatibility, creates an isolated Android prebuild, verifies the Gradle 9.4.1 wrapper and pins its published ZIP SHA-256 in generated native scratch, resolves Debug and Release graphs, compiles both Google module variants and assembles a four-ABI Metro Debug APK. The intermediate APK and graph evidence are packed, encrypted to a pinned transport certificate and only ciphertext is uploaded.

The separate `google_sign` job uses the `mobile-development-signing` Environment. It checks out trusted main only, rechecks current PR/main metadata, downloads the exact encrypted input from its own run, verifies the ciphertext digest, decrypts in private runner scratch, independently verifies the APK and then uses the retained dedicated development PKCS12. Signing secrets are present only in the signing step. A credential-free step verifies the actual final binary, dedicated certificate, package, four ABIs, native Google registration, OAuth metadata, SecureStore XML and Release graph isolation. It encrypts the final APK to the owner's pinned recipient certificate before an Actions artifact upload. Only ciphertext, its checksum and public binary evidence are uploaded. No owner credential is in PR source or the artifact.

## Required settings before any dispatch

The owner must verify that `mobile-development-signing` has required independent reviewer approval, prevents self-review where applicable, restricts deployment to trusted main, and has no fork access. Do not rely on an automatically created unprotected Environment. The literal `TANIK_DEV_SIGNING_ENABLED=true` Environment variable is the final switch; keep it absent/false until protections and private transport have been read back.

Public transport settings: `TANIK_DEV_TRANSPORT_CERT_PEM` and `TANIK_DEV_TRANSPORT_CERT_SHA256` must be available to the credential-free job. The matching `TANIK_DEV_TRANSPORT_PRIVATE_KEY_PEM` must be an Environment secret accessible only to the protected signer. The owner's final artifact recipient certificate `TANIK_OWNER_ARTIFACT_CERT_PEM` and `TANIK_OWNER_ARTIFACT_CERT_SHA256` are protected Environment variables; its private decryption key remains on the owner's device, never GitHub. These transport certificates are separate from Android signing. Their SHA-256 values are hashes of DER X.509 certificate bytes.

Protected Android signing secrets: `ANDROID_DEV_KEYSTORE_BASE64`, `ANDROID_DEV_KEYSTORE_PASSWORD`, `ANDROID_DEV_KEY_PASSWORD`; the alias is fixed in trusted code as `tanik-dbr07c-development`. Provision only the previously approved PKCS12, whose public SHA-1 is `0B:3C:39:B5:BB:0F:59:8E:83:06:59:93:61:8F:1F:B0:DF:31:BD:AE` and SHA-256 is `E5:5B:14:E1:94:8A:FA:9F:64:FB:17:57:9C:9B:EE:70:F6:BB:51:BE:9B:EA:71:2A:CD:6E:C3:E4:7B:69:5C:02`. No production/EAS or existing QA signing variable is reused. Do not provision these settings without separate owner approval.

For transport key renewal, first set `TANIK_DEV_SIGNING_ENABLED` to false and cancel pending runs. Provision the new certificate and matching private key in their respective trust boundaries, update both public certificate fingerprints, and prove a synthetic encrypt/decrypt plus wrong-key and altered-ciphertext rejection before re-enabling the profile. A compromised transport private key requires a new keypair and deletion of still-retained artifacts. Already downloaded ciphertext cannot be made confidential again after its matching private key is compromised. The Android development PKCS12 remains unchanged by transport key renewal.

## Owner download

The final artifact is named `Tanik-Google-Dev-Encrypted-<head>-run-<id>-attempt-<n>` and contains `Tanik-dedicated-debug.apk.cms`, `SHA256SUMS` and `build-info.json`. Anyone with access to a public repository artifact may obtain these bytes, but the APK is encrypted to the owner-held certificate. Download the artifact ZIP privately, verify `SHA256SUMS`, then on the owner's trusted computer decrypt with the corresponding private key:

```sh
openssl cms -decrypt -binary -inform DER -in Tanik-dedicated-debug.apk.cms \
  -recip owner-artifact-cert.pem -inkey owner-artifact-private-key.pem \
  -out Tanik-DBR07C-dedicated-debug.apk
sha256sum Tanik-DBR07C-dedicated-debug.apk
```

Compare the plaintext digest to `build-info.json`, then use Android SDK `apksigner verify --verbose --print-certs` and `aapt2 dump badging` to confirm the dedicated signer and `com.tanik`. Keep the owner private key and decrypted APK off public storage. No real financial data or existing real-data installation may be used.

The first hosted run must report its measured CPU/RAM and initial/peak disk. The preflight stops if writable free space is below 10,000,000,000 bytes; no self-hosted runner is introduced. Hosted compilation, artifact transport, Environment protections and owner decryption remain **NOT_RUN** until separately authorized. A successful APK build does not complete physical OAuth, Drive or recovery acceptance.
