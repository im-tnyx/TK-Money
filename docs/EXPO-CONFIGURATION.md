# Expo deployment configuration

`EXPO_OWNER`, `EXPO_SLUG` and `EAS_PROJECT_ID` are required public deployment
identifiers. Set them as **Repository variables** in GitHub → Settings → Secrets
and variables → Actions → Variables. Both existing protected Environments,
`tk-money-codespaces-trusted` and `tk-money-eas-preview-trusted`, continue to be
used. No new GitHub Environment or credential is required. Existing Environment
secrets (`CODESPACES_TOKEN`, `EXPO_TOKEN`) retain their current scope and controls.
Avoid Environment overrides for these shared values unless intentionally moving
that environment to a different project.

The shared [resolver](../config/expo-project.cjs) validates all three values.
[app.config.js](../app.config.js) applies them to the static [app.json](../app.json)
and derives `updates.url` as `https://u.expo.dev/<EAS_PROJECT_ID>`. Missing or
malformed values stop configuration before a build or publication; there is no
checked-in identity fallback. [config/expo-project.json](../config/expo-project.json)
contains only the existing native app identifiers, which do not change when the
Expo account/project changes. Existing runtime policies remain `sdkVersion` for
the approved Expo Go preview and `fingerprint` for native builds/OTA.

## Local and Codespaces

Copy [.env.example](../.env.example) to `.env.local` and fill all three values
from the intended project. Expo CLI loads this file for `npm start` and
`npm run mobile`; local environment files remain ignored by Git. Never add tokens
to the example.

Plain Node helpers do not load Expo dotenv files automatically. Either export
these public variables in your shell / configure the existing Codespace's
environment, or invoke a helper with Node's env-file option:

```bash
node --env-file=.env.local scripts/codespaces/start-codespace-expo.mjs --start
node --env-file=.env.local scripts/expo-go/publish-preview.mjs --check
```

Manual GitHub Live prepares the public identity in its trusted streamed programs
from the runner's variables and passes it to Metro. It does not forward runner
credentials or read identity from selected PR code. Its served-manifest probe
checks the actual owner, slug, project ID and update URL. A changed deployment
identity invalidates compatible-Metro reuse. Existing manual selection, source
eligibility, exact revisions, SSH checks, Stop and No Wake gates still apply.
Infrastructure changes must be reviewed/delivered through the existing protected
path; this PR cannot test its own trusted workflow through ordinary source-only
Live admission.

## EAS Cloud

GitHub Repository variables are not EAS project variables. In the selected Expo
project, configure **the same three values** as public/plaintext EAS environment
variables for the existing `preview` environment. [eas.json](../eas.json) already
selects `preview`; OTA commands also explicitly select that environment. Set the
values before requesting a cloud build or update. GitHub test/export/publish jobs
receive the public identity explicitly; credentials remain limited to the existing
publication steps. EAS Cloud environment configuration and device loading have
not been verified by this change.

## Project migration and data safety

Changing the variables redirects deployment configuration and dashboard links.
Already installed native builds keep their embedded EAS Updates URL: moving to
another project requires a reviewed new native build and compatibility checks.
Do not expect an OTA update to migrate an installed build's project.

The [Expo Go storage admission snapshot](../config/expo-go-storage-identity.json)
is intentionally separate from deployment configuration. It retains exactly the
previously reviewed project identity for synthetic account-storage admission;
it is never a fallback for app configuration or publication. Native QA also keeps
its independently pinned production baseline in
[mobile-qa-identity.mjs](../scripts/native/mobile-qa-identity.mjs). A different
project is not implicitly authorized to open an existing financial store or pass
native QA. Such migration requires its own data/recovery and device review.
