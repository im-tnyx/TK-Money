# Manual Android development in a Codespace

For an ordinary installable QA build, use the [standard QA guide](MOBILE-QA-BUILD.md). The Codespace tasks here prepare and verify an **unsigned**, Metro-dependent Google development APK. They never generate a persistent key, install an APK, publish an artifact or start Backup. The [protected Google workflow](GOOGLE-DEV-MANUAL-BUILD.md) accepts only its own hosted input. It cannot consume a Codespace file.

Read the [repository identity checks](REPOSITORY-IDENTITY.md) first. Run the example only from the independently reviewed orchestration checkout. A missing public response or stale image stops the build.

## Before starting

1. Obtain approval for billable compute. Check available machine sizes, storage, spending limit and stop timeout. For first acceptance prefer 8 vCPUs, 32 GB RAM and 64 GB storage if available. The script checks for at least 10,000,000,000 free bytes before a build. Allow additional room for SDK packages, fresh caches, source and intermediate APKs.
2. After delivery, create or rebuild **from reviewed main**. Record the live 40-character commit and its tree. Compare the independent approved values with the following output in a clean checkout. If main moves, repeat review and rebuild the image if its inputs changed.

   ```sh
   repository=$(node --input-type=module -e "import { publicRepository } from './scripts/native/repository-identity.mjs'; process.stdout.write((await publicRepository()).full_name)") || exit 1
   git -c http.followRedirects=false ls-remote --refs "https://github.com/$repository.git" refs/heads/main
   git rev-parse HEAD 'HEAD^{tree}'
   git status --porcelain=v1 --untracked-files=all
   ```
3. Review image provenance and the public Expo identity inputs `EXPO_OWNER`, `EXPO_SLUG` and `EAS_PROJECT_ID`. Use the existing account, slug and project. Keep private keys, tokens, signing and financial data out of this environment. Do not run a task from an unreviewed workspace. After switching to a PR for Live Preview, use a separate reviewed main workspace for Android.
4. The worker must have a separately reviewed noninteractive launch mapping from `node` to the image-installed host as the non-login `tkandroid` user only. The image grants no new sudo privilege. A stock environment without this mapping stops before executing app tooling. The worker refuses to run if it can read or traverse the operator or preview user's home directory. Keep any separately mounted workspace free of private files. Do not grant general sudo, change file ownership, run as root or fall back to the ambient user. Hosted Codespaces acceptance and provisioning remain pending.

Both lifecycle hooks stay inert. The [manual Expo Go Live and Stop route](EXPO-PREVIEW.md) and its SSH guard retain ports 8081–8085. Port 8086 is private with auto-forwarding ignored.

## Install the SDK once per approved container

The amd64 image pins the base images, Temurin 21.0.9, Node 24.22.3, npm 11.19.1 and Android command-line tools 19.0. The build verifies downloaded archives. Review Android licenses explicitly with `"$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" --licenses` as the operator if necessary. Never pipe an automatic answer.

Run **Terminal → Run Task → Install Android SDK packages (manual)**. This uses the image copy with a clean environment. It requests stable platform-tools, platform `android-37.0`, build-tools 37.0.0 and 36.0.0, NDK 27.1.12297006 and CMake 3.22.1. Platform-tools is a moving stable SDK package. Record its actual revision on the acceptance run. The operator manages the SDK. The worker must have read and execute access without write access. Stop on missing packages, a changed image or a failed ownership check.

## Build and verify

1. Choose **Build unsigned Google development Android APK (manual)**. Enter the exact approved main commit and tree. The operator and the isolated worker independently fetch the fixed public repository without credential helpers. They check the live main ref, tree, regular files, lock, app identity and exact copies of the image orchestration scripts. A stale approval or PR checkout cannot select the build source.
2. The worker uses private, disposable HOME, npm, Android and Gradle directories, a clean process environment and no new privileges. The installation disables dependency lifecycle scripts. The build checks SDK 58 and the template, pins the Gradle 9.4.1 wrapper and distribution, removes template signing, disables Android backup, compiles both Google module variants and assembles four debug ABIs. No server starts during the build.
3. The isolated worker ends its child processes before handing off a bounded archive. The operator remeasures the APK, graphs and source from a different checkout and checks main again. Only success prints an SHA-256 and a private `/tmp/tanik-android-ready-…/candidate` path. Preserve the four files together. They are `Tanik-debug.apk`, `build-info.json`, `debug-dependencies.log` and `release-dependencies.log`.
4. Choose **Verify unsigned Google development Android APK (manual)** with the same approved values and the exact printed directory. Compare the repeated digest. Reject unexpected files, missing or linked inputs and any mismatch. A new main requires fresh approval. Treat the worker graphs as local inspection evidence only. The separate hosted Release attestation remains mandatory for protected signing.
5. For an authorized private download, transfer only the verified APK and build information to a trusted workstation. Compare `sha256sum Tanik-debug.apk` with the measured digest and inspect the package with SDK `aapt2 dump badging`. Expect an unsigned file. It cannot be installed as delivered. Keep the private directory until evidence has been secured, then retire only this disposable output using the owner's retention procedure.

## Private Metro and troubleshooting

Choose **Start private Android Metro on loopback (manual)** with the same current main and tree. It fetches a fresh snapshot and prepares the same development configuration. The task stays in the foreground for up to two hours. It uses `--dev-client --localhost --offline --port 8086`. A worker lock excludes a concurrent build or second Metro. Stop the task before changing revisions. Use only an owner-approved private connection to a separately authorized development installation. A Codespace has no direct USB connection to an owner's phone. Never forward a public port or use a public tunnel.

If the generic refusal appears, check the reviewed image, public identity, latest main, SDK ownership and package versions, available scratch space, separate UID mapping and port availability. Build output is intentionally kept away from the task console. Preserve known artifacts and identify the exact failed scratch location before any cleanup. Keep historical test devices and data intact. Actual private Codespace execution, device connectivity, Google OAuth, Drive and recovery require separate evidence.
