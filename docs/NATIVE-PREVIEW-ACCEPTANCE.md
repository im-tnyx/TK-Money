# Tanik native preview acceptance

Project: `@tnyx-23/tanik`, ID `2c9820da-ab05-4bd0-9cf5-f6c646667cc5`.

## Current evidence

| Check | Status |
| --- | --- |
| Existing Android/iOS EAS build history | Undetermined: the owner's history command failed in a recovery container without Node |
| Native Android package / iOS bundle identifier | Intentionally unset in `preview/project.json`; recover existing approved values before choosing new identifiers |
| EAS signing | Unverified; do not publish credentials or tokens |
| Expo Go iPhone launch | Owner reported working; separate from installed native app acceptance |
| Android APK completion, installation, Codespace-off launch and OTA | Pending |
| Registered iPhone IPA installation, Codespace-off launch and OTA | Pending |

Existing build history can be inspected privately at [Tanik EAS builds](https://expo.dev/accounts/tnyx-23/projects/tanik/builds). Alternatively, after the Codespace is healthy and the pinned CLI is installed/authenticated, run this read-only summary:

```sh
.github/preview-eas-cli/node_modules/.bin/eas build:list --limit 10 --json --non-interactive |
node -e 'let s="";process.stdin.on("data",d=>s+=d);process.stdin.on("end",()=>{if(!s.trim())process.exit(1);console.log(JSON.stringify(JSON.parse(s).map(b=>({id:b.id,platform:b.platform,status:b.status,createdAt:b.createdAt,gitCommitHash:b.gitCommitHash})),null,2))})'
```

An empty result means no builds were returned for this project; a failed command means history remains unknown. Check older history when needed. Keep signed download URLs and build logs private.

## Android-first acceptance

1. Recover any existing approved Android application ID from EAS/configuration. Have the owner approve its reviewed `preview/project.json` configuration and privately configure existing EAS signing. The workflow uses `--freeze-credentials` and does not create signing unattended.
2. After the setup is reviewed and merged, run **TANIK EAS PREVIEW → build_preview → android** from `main` against an eligible ready source-only PR. Record PR, source commit and build ID from the Action summary. `--no-wait` means successful submission only.
3. Require EAS status `FINISHED`, then privately download/install the APK. Stop the Codespace. Open the **Tanik app icon** and verify the expected screen. Expo Go launch is separate evidence.
4. Make a visible source-only UI change on the eligible PR, then manually run `publish_update → android`. Record the new commit and EAS update ID/runtime. Reopen the **same installed APK** with the Codespace still stopped, allow the update to download, and relaunch if required. Verify that exact UI change; do not reinstall an APK to demonstrate OTA.
5. Repeat on a registered physical iPhone after its existing approved bundle ID, Apple signing and device registration are verified. Use `ios` for each operation and record results separately.

| Platform | PR / build commit | Build ID / final status | Codespace-off launch | OTA commit / update ID / runtime | Same installed app verified |
| --- | --- | --- | --- | --- | --- |
| Android | Pending | Pending | Pending | Pending | Pending |
| iPhone | Pending | Pending | Pending | Pending | Pending |

Record only public technical identifiers and synthetic UI evidence. A green Action, a finished server build or the Expo Go Projects card alone does not complete this acceptance.
