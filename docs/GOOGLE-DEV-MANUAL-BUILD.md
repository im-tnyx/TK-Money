# Manual Google Backup development APK foundation

This profile extends `.github/workflows/mobile-qa-build.yml`. The existing `standard-qa` profile remains the default. No push, PR, schedule or production trigger creates a Google development APK. It becomes executable only after the reviewed orchestration is on trusted `main`, the protected Environment has been approved and configured, and the owner manually dispatches the workflow.

Follow the [repository identity contract](REPOSITORY-IDENTITY.md) before dispatch. Signer and graph measurement must agree on the live name and exact current main. Never reuse or relabel a receipt across names.

## Manual request

In **Actions → TANIK MOBILE BUILD → Run workflow**, select the current trusted `main` orchestration and enter:

| Input | Value |
| --- | --- |
| `build_profile` | `google-backup-dev` |
| `platform` | `android` |
| `mode` | `build` |
| `source` | `main` |
| `signing` | `ephemeral` (credential-free intermediate only) |
| `pr_number` | leave empty |
| `expected_sha` | exact current approved 40-character lowercase main commit |

The Google profile uses **only delivered main**. PR47 has merged. No PR number, old branch, head from another ref or synthetic merge is eligible. Verify the repository and owner IDs, approved main SHA and Git tree before any authorized dispatch. Admission requires the owner as actor and triggering actor on the first manual attempt. A moved ref requires a new review and dispatch. Standard QA still supports its separate PR validation route. No Google signing or upload happens on an ordinary PR update.

## Three separate jobs

1. `google_prepare` checks out trusted orchestration and fetches the identical approved main revision into fresh scratch. A non-login build UID receives a clean environment, SDK paths and the three public repository variables `EXPO_OWNER`, `EXPO_SLUG` and `EAS_PROJECT_ID`. The job uses Node 24.22.3, npm 11.19.1 and the JDK 21 opt-in. Standard QA keeps JDK 17. Locked dependencies install with lifecycle scripts disabled. The build checks Expo SDK 58 and its template, pins the Gradle 9.4.1 wrapper and distribution, removes generated signing, sets Android backup off, inspects Debug and Release and compiles both module variants. The four-ABI Metro APK must be unsigned. The runner stops residual workers, checks the tracked source using trusted Git metadata, remeasures the APK and packs only the file, build information and two graph logs. It uploads the encrypted input and its checksum. No plaintext APK or graph is uploaded.
2. `google_release_attest` measures Release dependencies from a separate clean checkout on another runner. Its independent evidence binds the source, tree, lock, unsigned APK digest, orchestration, run, attempt, toolchain and profile. The trusted parent checks the tracked files and validates the graph. An unresolved graph, leaked Google module or mismatched context blocks signing. This is a technical check, separate from independent human review.
3. `google_sign` requires both successful jobs, the protected Environment and explicit enablement. It checks the attestation before private key use. It downloads the exact artifact ID from the same run, checks the ciphertext digest and decrypts into private scratch. It independently checks the unsigned digest, package, native registration, OAuth metadata, backup settings, SecureStore exclusions, alignment, graph and ABI inventory. It rechecks live main immediately before signing. The retained development key is present only in the signing step. Another step checks a single expected v2 signer and unchanged APK entry payloads, then encrypts the final APK to the owner recipient. Live main is checked again before upload. Input and delivery artifacts each request seven days of retention.

The selector `ephemeral` describes the credential-free input lane. **A successful Google dispatch continues to a protected persistent development signer.** Do not dispatch it to obtain an unsigned test. Use the [isolated Codespaces route](CODESPACES-ANDROID-BUILD.md) for unsigned inspection. Keep Backup Part 2 inactive.

## Required settings before an authorized dispatch

The owner must verify that `mobile-development-signing` has required independent reviewer approval, prevents self-review where applicable, restricts deployment to trusted main, and has no fork access. Do not rely on an automatically created unprotected Environment. The literal `TANIK_DEV_SIGNING_ENABLED=true` Environment variable is the final switch; keep it absent/false until protections and private transport have been read back.

For transport, `TANIK_DEV_TRANSPORT_CERT_PEM` and `TANIK_DEV_TRANSPORT_CERT_SHA256` must be available to the credential-free job. The matching `TANIK_DEV_TRANSPORT_PRIVATE_KEY_PEM` must be an Environment secret accessible only to the protected signer. The owner's final artifact recipient certificate `TANIK_OWNER_ARTIFACT_CERT_PEM` and `TANIK_OWNER_ARTIFACT_CERT_SHA256` are protected Environment variables; its private decryption key remains on the owner's device, never GitHub. These transport certificates are separate from Android signing. Their SHA-256 values are hashes of DER X.509 certificate bytes.

The protected Android signing secret names are `ANDROID_DEV_KEYSTORE_BASE64`, `ANDROID_DEV_KEYSTORE_PASSWORD`, `ANDROID_DEV_KEY_PASSWORD`; the alias is fixed in trusted code as `tanik-dbr07c-development`. Provision only the previously approved PKCS12, whose public SHA-1 is `0B:3C:39:B5:BB:0F:59:8E:83:06:59:93:61:8F:1F:B0:DF:31:BD:AE` and SHA-256 is `E5:5B:14:E1:94:8A:FA:9F:64:FB:17:57:9C:9B:EE:70:F6:BB:51:BE:9B:EA:71:2A:CD:6E:C3:E4:7B:69:5C:02`. No production/EAS or existing QA signing variable is reused. Do not provision these settings without separate owner approval.

For transport key renewal, first set `TANIK_DEV_SIGNING_ENABLED` to false and cancel pending runs. Provision the new certificate and matching private key in their respective trust boundaries, update both public certificate fingerprints, and prove a synthetic encrypt/decrypt plus wrong-key and altered-ciphertext rejection before re-enabling the profile. A compromised transport private key requires a new keypair and deletion of still-retained artifacts. Already downloaded ciphertext cannot be made confidential again after its matching private key is compromised. The Android development PKCS12 remains unchanged by transport key renewal.

## Owner download

The final artifact is named `Tanik-Google-Dev-Encrypted-<head>-run-<id>-attempt-<n>` and contains `Tanik-dedicated-debug.apk.cms`, `SHA256SUMS` and `build-info.json`. Anyone with access to a public repository artifact may obtain these bytes, but the APK is encrypted to the owner-held certificate. Download the matching run artifact privately. Check the expected run, source, tree and signer evidence independently of the archive. Verify `sha256sum --check --strict SHA256SUMS`, then on the owner's trusted computer decrypt with the corresponding private key:

```sh
openssl cms -decrypt -binary -inform DER -in Tanik-dedicated-debug.apk.cms \
  -recip owner-artifact-cert.pem -inkey owner-artifact-private-key.pem \
  -out Tanik-DBR07C-dedicated-debug.apk
sha256sum Tanik-DBR07C-dedicated-debug.apk
```

Compare the plaintext digest to `build-info.json`, then use Android SDK `apksigner verify --verbose --print-certs` and `aapt2 dump badging` to confirm the dedicated signer and `com.tanik`. Keep the owner private key and decrypted APK off public storage. No real financial data or existing real-data installation may be used.

The first hosted run must report its measured CPU/RAM and initial/peak disk. The preflight stops below 10,000,000,000 writable bytes. Use the configured hosted runner. Hosted compilation, artifact transport, Environment protections and owner decryption remain **NOT_RUN** until separately authorized. A successful APK build does not complete physical OAuth, Drive or recovery acceptance.
