# C8d.3e - Retained V3 Expo Go baseline evidence handoff

| Field | Value |
| --- | --- |
| Status | IN PROGRESS for source/CI preflight; device acceptance PENDING |
| Objective | Establish case-level retained V3 baseline on existing Android and iPhone Expo Go sandboxes without reset |
| Implementation / operator | ChatGPT source/CI review and documentation; repository owner physical device operator |
| Approval evidence | Owner-directed Expo Go-first scheduling recorded at db30b10; owner then requested Next go |
| Branch / reviewed parent | `feat/finance-domain-foundation` / `db30b106a81ae5f7b825a30ee3ce874cbe70ede9` |
| PR / Issue | [Draft #31](https://github.com/im-tnyx/TK-Money/pull/31), [Issue #9](https://github.com/im-tnyx/TK-Money/issues/9) |
| Project #3 | PENDING_SYNC; canonical item inaccessible; intended activation Blocked, preserve existing metadata |

## Context and preflight

Read [AGENTS](../../AGENTS.md), [tracker](../ACCOUNT-AGENT.md), [current](../current.md), [close review](2026-12-11-account-native-close-failure-review.md), [native contract](../../docs/architecture/ACCOUNT-NATIVE-INTEGRATION.md), [device checklist](../../docs/architecture/ACCOUNT-NATIVE-DEVICE-CHECKLISTS.md) and [Expo Preview](../../docs/EXPO-PREVIEW.md). Live PR moved from e319ff9 to db30b10 by an owner scheduling documentation commit. Compare from tested close implementation 4b059fb: only five Markdown paths changed, no executable delta. Exact parent [Mobile CI](https://github.com/im-tnyx/TK-Money/actions/runs/48654338460), job 149537912686, PASS 1971/1971 (273 theme, 282 finance, 882 data, 534 preview; zero failed/skipped); TypeScript and both bundles PASS. [Attribution fixtures](https://github.com/im-tnyx/TK-Money/actions/runs/48654338497) and commit attribution PASS. Required [Integrity Guard](https://github.com/im-tnyx/TK-Money/runs/149538749092) FAIL, active ruleset 28328823, no bypass. Duplicate skipped Mobile workflow is not the successful job. Main remains 6c855788e280bc59ebf131509cd1788fc3393d8c. Issue open.

Actual [provider](../../src/platform/accounts/accounts-provider.tsx) still uses blocked production root and opt-in native synthetic owner. [Owner](../../src/platform/accounts/synthetic-accounts-owner.ts) selects v3; no V10 selection. [Account screen](../../src/features/accounts/account-screen.tsx) exposes Use synthetic account storage when applicable. Do not treat sample preview as stored data.

Prior owner report: Cash/Bank V3 functional PASS, without exact served SHA, model/OS, Expo Go version, UTC time or individual case observations. Preserve as aggregate owner-reported evidence; 22 individual case rows remain NOT RUN as evidence records. Prior disposable native results are separate. No fresh physical operation, local checkout or Codespace shell available to this agent; GitHub Codespaces endpoint unsupported by connector. Project #3 PENDING_SYNC; no independent review.

## Bounded scope

Five documentation paths only: this brief, tracker, current, active close brief, device checklist. No runtime edits, new dependency, protected workflow, signing, APK/IPA build, provider switch, retained-file fault, reset or main change. All remaining iPhone standalone cases DEFERRED / NOT RUN under owner scheduling; nondeferrable activation prerequisites require review and separate approval. No native response-loss instrumentation authorized here.

## Owner preflight and evidence collection

In existing dedicated PR Preview Codespace, not a new checkout or second Metro, record:
```sh
git status --short --branch
git branch --show-current
git rev-parse HEAD
git ls-remote origin refs/heads/feat/finance-domain-foundation
node --version
npm --version
node scripts/codespaces/start-codespace-expo.mjs --status
```

If clean and a sync is needed, follow the existing managed preview guide and use owner-approved `npm run preview:pull -- 31` (or Pull Latest PR task). Do not stop a foreign process or start parallel Metro. Capture exact `PR #31 synchronized at <SHA>.` output, clean matching checkout SHA and healthy status after sync. Inspect [sync helper](../../scripts/codespaces/pull-latest-pr.mjs) and [managed runner](../../scripts/codespaces/start-codespace-expo.mjs): helper validates owner/PR, fetch, exact checkout and managed lifecycle; --status checks compatible fingerprint and health, does not emit full served SHA. Sync receipt is exact selected checkout evidence, not independent device bundle attestation. Fully terminate and relaunch Expo Go using the private Development Servers entry; correlate fresh launch to the reviewed synchronized source and record uncertainty if exact served source cannot be established. Never share private tunnel links, local env, device IDs, secrets or real financial data.

Run or supply previous exact evidence for the [V3 case table](../../docs/architecture/ACCOUNT-NATIVE-DEVICE-CHECKLISTS.md#before-activation-v3-baseline) separately on Android/iPhone. Preserve all existing Account IDs/balances/history and old diagnostic sandboxes. Use only clearly identified synthetic test accounts, no duplicate creation solely to recover missing records. If recovery is not encountered, record NOT RUN with reason, never manufacture a fault in the retained file. Stop on unexpected balance, schema, identity, recovery or ownership.

For each platform report model, OS, Expo Go version, tester and UTC time, exact selected SHA/source correlation, full restart observation and individual A-V3-01..11 or I-V3-01..11 actual outcomes. Redacted screenshots/receipts where available. UI evidence alone cannot independently establish hidden internal receipt/ledger identity; note limitations and use applicable source/automated evidence separately. Keep NOT RUN when evidence is unavailable.

## Handoff

First owner supplies exact preview source/health and retained baseline observations. ChatGPT records each supported case only; no blanket PASS from aggregate report. Then review remaining native-only Android prerequisites, deferred/nondeferrable iPhone gates, identity, dependency advisories, Integrity Guard, R8/local-network findings and independent review at C8d.4. Stock actual close device acceptance NOT RUN; actual native response loss deterministic stock hook not established. No V10 activation or native build authorized by this checkpoint. Remote docs diff verified before publication; local git diff --check unavailable. Fresh documentation HEAD CI pending.
