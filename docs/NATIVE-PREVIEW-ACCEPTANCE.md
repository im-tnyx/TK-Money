# Tanik native preview acceptance

Project: `@tnyx-23/tanik`, ID `2c9820da-ab05-4bd0-9cf5-f6c646667cc5`.

## Current evidence

| Check | Status |
| --- | --- |
| Codespace recovery | Owner reports Node 24.22.3/npm 11.19.1 restored after rebuild, Expo signed in as `tnyx-23`, managed tunnel ready on port 8081 |
| Existing Android/iOS EAS build history | Owner's authenticated, unfiltered `eas build:list --limit 10 --json --non-interactive` returned `[]` on 2026-11-29; no existing build records returned for the linked project |
| Native Android package / iOS bundle identifier | Owner approved `com.tanik` for both on 2026-12-10; new-ID native acceptance pending |
| EAS signing | Historical Android cloud keystore configured for old `com.tanik.tio`; new `com.tanik` credentials on both platforms unverified |
| Expo Go iPhone launch | Owner reported working; separate from installed native app acceptance |
| Android APK installation and Codespace-off launch | Unverified: earlier inference was withdrawn after owner clarified the launch/reopen result concerned iPhone Expo Go |
| Android same-installed-app OTA | Visible home-title update prepared; publication and receipt pending |
| Registered iPhone IPA installation, Codespace-off launch and OTA | Pending |

Existing build history can be inspected privately at [Tanik EAS builds](https://expo.dev/accounts/tnyx-23/projects/tanik/builds). Alternatively, after the Codespace is healthy and the pinned CLI is installed/authenticated, run this read-only summary:

```sh
.github/preview-eas-cli/node_modules/.bin/eas build:list --limit 10 --json --non-interactive |
node -e 'let s="";process.stdin.on("data",d=>s+=d);process.stdin.on("end",()=>{if(!s.trim())process.exit(1);console.log(JSON.stringify(JSON.parse(s).map(b=>({id:b.id,platform:b.platform,status:b.status,createdAt:b.createdAt,gitCommitHash:b.gitCommitHash})),null,2))})'
```

An empty result means no builds were returned for this project; a failed command means history remains unknown. Check older history when needed. Keep signed download URLs and build logs private.

## Identifier migration (2026-12-10)

Existing Expo project, profile, channel and workflows are retained. Old-ID installed apps and historical build evidence are not migrated automatically. New-ID native OTA requires a new reviewed signed build and compatible runtime. Same-ID EAS and standalone builds cannot coexist as separate native apps on one profile; different signing certificates block upgrades. Never install synthetic builds over real data, uninstall/reset, replace keys, move data or force old fingerprints. Store availability, credentials and device acceptance remain unverified.

## Android-first acceptance

For interactive Android signing setup in the owner's authenticated Codespace, use the pinned CLI after pulling the approved identifier configuration:

```sh
.github/preview-eas-cli/node_modules/.bin/eas credentials:configure-build --platform android --profile preview
```

Verify the displayed application ID is `com.tanik` and complete the private credential prompts. This configures signing; it does not submit an APK build. Keep keystore files, passwords and tokens out of Git and task records.

1. Use the owner-approved `com.tanik` application ID from `config/expo-project.json`. Verify or configure Android signing privately in EAS before the unattended build. The workflow uses `--freeze-credentials` and does not create signing unattended. Identifier approval does not prove remote signing or App Store identifier registration.
2. After the setup is reviewed and merged, run **TANIK EAS PREVIEW → build_preview → android** from `main` against an eligible ready source-only PR. Record PR, source commit and build ID from the Action summary. `--no-wait` means successful submission only.
3. Require EAS status `FINISHED`, then privately download/install the APK. Stop the Codespace. Open the **Tanik app icon** and verify the expected screen. Expo Go launch is separate evidence.
4. Make a visible source-only UI change on the eligible PR, then manually run `publish_update → android`. Record the new commit and EAS update ID/runtime. Reopen the **same installed APK** with the Codespace still stopped, allow the update to download, and relaunch if required. Verify that exact UI change; do not reinstall an APK to demonstrate OTA.
5. Repeat on a registered physical iPhone after the approved `com.tanik` bundle ID, Apple signing and device registration are verified. Use `ios` for each operation and record results separately.

| Platform | PR / build commit | Build ID / final status | Codespace-off launch | OTA commit / update ID / runtime | Same installed app verified |
| --- | --- | --- | --- | --- | --- |
| Android (historical old ID only) | PR #4 / `b474766617837f5ffec5629b6f7bdb9e8fdbb987` | `fa968109-10e1-4aa8-977e-6546cdc1222c`; last supplied status `IN_PROGRESS` | Unverified after iPhone clarification | No native OTA published; preflight stopped | Pending |
| iPhone | Pending | Pending | Pending | Pending | Pending |

Record only public technical identifiers and synthetic UI evidence. A green Action, a finished server build or the Expo Go Projects card alone does not complete this acceptance.

## Historical first Android OTA target (old ID only)

Preserve the following receipt for its original package, commit and runtime. Do not use it as acceptance evidence for `com.tanik`.

The authenticated build metadata supplied by the owner verified Android, `com.tanik.tio` and exact commit `b474766617837f5ffec5629b6f7bdb9e8fdbb987`. A subsequent pre-publication query still returned `IN_PROGRESS`, with matching runtime `c525c0bac1ec85843f010cc719d56dceb1fb7da9`; the guard stopped before native OTA publication. The owner then clarified the reported working/reopening app was iPhone Expo Go. Earlier Android installed-APK acceptance is withdrawn. Final server completion and native installation/launch remain unverified. [Build dashboard](https://expo.dev/accounts/tnyx-23/projects/tanik/builds/fa968109-10e1-4aa8-977e-6546cdc1222c).

For a visible source-only OTA check, the home screen changes from a blank themed canvas to a persistent centered **Tanik** title using the existing themed `AppTitle` component. Splash timing, colors, typography, native inputs and dependencies remain unchanged. The app now has a visible home identity; receipt of this title on the same installed APK is the pending OTA evidence. Runtime comparison and publication source commit are recorded in PR #4.

The owner performed the first native build through the pinned CLI before setup merge; the Action path has not been exercised. For the first manual OTA, pull the recorded source commit into the authenticated Codespace, verify `tk-preview` channel isolation with the existing helper, then explicitly publish Android native-runtime OTA to `tk-preview`. Keep `TANIK_EXPO_GO_PREVIEW` unset for this native test. Record the returned update/group ID, commit and runtime. After publication, stop the Codespace, open the existing APK with network access, let it download the update, then fully close/reopen as needed. Verify the **persistent home title**, rather than the existing transient splash title. Do not reinstall the APK to claim OTA delivery.

The local Android runtime resolves to `c525c0bac1ec85843f010cc719d56dceb1fb7da9` at both built commit `b474766617837f5ffec5629b6f7bdb9e8fdbb987` and the prepared title change. Check the EAS build is `FINISHED` and its `runtime.version` matches this value before publishing. A mismatch requires inspection, not a runtime override or another publication attempt.
