# Android development preparation in GitHub Codespaces

This development container extends the existing Expo Go Codespace. It does not start an Android build, sign an APK, or expose a private runner at startup. All Android tasks are manual. No real financial data or production Restore/Reset may be used.

## Owner preflight

In GitHub **Settings → Codespaces**, check that the repository may create Codespaces, the available machine sizes, remaining included compute/storage quota, spending limit, and automatic stop timeout. Choose a machine with **8 vCPU, 32 GB RAM and 64 GB storage** for first native acceptance if offered; the build script refuses less than 10,000,000,000 writable bytes free. Capacity and prices vary by account. Do not create a billable Codespace until separately approved.

Create a Codespace for the reviewed `feat/data-backup-local` branch only after approval. Confirm the expected HEAD and tree with `git rev-parse HEAD` and `git rev-parse HEAD^{tree}`. The container pins Node 24.22.3, npm 11.19.1, Temurin JDK 21.0.9, Android command-line tools 19.0, and downloads exact SDK platform 37.0, build-tools 37.0.0/36.0.0, NDK 27.1.12297006 and CMake 3.22.1 in a manual step. Gradle 9.4.1 is the generated, verified project wrapper. npm and Gradle caches live under `/home/node`; monitor storage as caches grow.

The combined container preserves PR #26’s trusted SSH startup boundary: postCreate and postStart are intentionally disabled (both `true`). Do not re-enable automatic dependency installation or Expo startup. Follow the reviewed manual Live and Stop procedure in [EXPO-PREVIEW.md](EXPO-PREVIEW.md). Existing Expo Go ports 8081–8085 remain private. The separate Android Metro port 8086 stays private and is never automatically forwarded.

## Manual SDK task and build blocker

1. Open **Terminal → Run Task → Install Android SDK packages (manual)**. If licenses have not yet been accepted, review and accept them explicitly with `$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager --licenses`, then rerun the task. No command accepts licenses silently.
2. The Google Backup Android build and verification tasks are temporarily absent. The former manual script now rejects both actions. Selected PR Expo/Gradle code would otherwise run as the ambient `node` user, with access to its credentials and a writable verifier. A root-installed trusted host, separate build UID/HOME, restricted source snapshot, and independent verifier are required before these tasks can be restored. This requires a separate reviewed implementation and actual Codespace acceptance; do not run a copied older script manually.

No Codespaces candidate APK is admitted yet. Never provision the retained PKCS12 or its passwords in a Codespace while PR native code runs. A separate trusted owner-controlled signing boundary and independently verified final certificate are required before INFRA.02 build acceptance. The proposed GitHub protected signer accepts only its own trusted hosted build. Existing Expo/EAS and production signing credentials remain untouched.

## Private download and device connectivity

After the isolated Codespaces build host and signing handoff are separately approved and validated, use the VS Code remote Explorer **Download** action for the APK and `build-info.json`, or owner-authenticated `gh codespace cp` from a trusted computer. Compare the downloaded APK SHA-256 to `build-info.json` and run Android SDK `apksigner verify --verbose --print-certs` and `aapt2 dump badging`. Keep plaintext APKs off public artifact services.

For a later verified dedicated-signed APK, manually start **Start private Android Metro (manual)**. In VS Code Ports, forward **8086** with **Private** visibility to the owner's computer. A phone connected to that computer by USB may use an owner-run `adb reverse tcp:8086 tcp:8086` and an explicit Dev Client URL `exp://127.0.0.1:8086`. Codespaces does not gain USB access to the phone. Verify the forwarded URL and device transport before attempting controller invocation. Never install over an application containing real data. Physical connectivity, OAuth, backup and recovery remain NOT_RUN until performed and independently verified.

## Troubleshooting

- `sdkmanager` license failure: review/accept licenses manually; rerun only the install task.
- Disk preflight failure: inspect `df -h`, Gradle/npm cache sizes and disposable build scratch. Preserve private artifacts and evidence before removing exact obsolete scratch paths.
- Wrong Node/JDK/SDK version: rebuild the devcontainer from the pinned Dockerfile; do not bypass the version gate.
- Metro conflict: inspect port 8086 and existing managed Expo Go ports separately. Stop only the owner-started private Metro process.
- Signature mismatch: stop; do not replace the dedicated signing identity or alter Google OAuth mapping to match a disposable candidate.
