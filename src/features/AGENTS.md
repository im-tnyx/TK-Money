# Feature implementation instructions

Scope: `src/features/` and descendants. Inherit [root agent instructions](../../AGENTS.md). Read only the contracts and tests affected by the assigned feature; this file does not authorize new product behavior.

## Screen and controller boundaries

- Follow [feature architecture](README.md) and the [dumb screen contract](../../docs/architecture/FOUNDATION.md#dumb-screen-contract). Screen components render props, callbacks, semantic tokens, lists, accessibility state and render-only conditions. No storage access, effects, navigation policy, asynchronous workflows or business decisions inside screens.
- Controller hooks own lifecycle, state, view models, navigation, error handling and orchestration. Reuse existing provider, repository and platform interfaces. Pure rules belong in testable TypeScript modules; monetary rules belong in `src/domain/` under the [finance rules](../../.ai/core/finance.md). Do not create controllers for static screens without a concrete need.
- Route composition belongs in `src/app/`. Keep shared scene, toolbar, keyboard, modal and backdrop lifecycles with their established owners; do not recreate navigation chrome or change other routes indirectly. Preserve focus-scoped action admission, stale-result rejection and single-flight writes where applicable.
- Use the public shared UI and theme roles. Follow the [design system](../shared/theme/README.md#design-system-contract) and [horizontal layout](../shared/theme/README.md#horizontal-layout-contract); no feature-local token bags, raw visual literals, duplicated native Switch, local SurfaceBackground consumers or ad hoc material/keyboard policies. Approved geometry and unaffected behavior must remain stable.

## Financial feature admission

- Distinguish transient form drafts and display projections from authoritative committed repository results. Do not post, convert or derive stored money from display preferences, reference quotes or draft values. Keep unsupported financial actions disabled.
- Read [Account persistence](../../docs/architecture/ACCOUNT-PERSISTENCE.md) and [storage/recovery](../../docs/architecture/ACCOUNT-STORAGE-RECOVERY.md) only for affected Account work. Their scope notes and recorded approvals limit historical design statements. Staged runtime, historical V3/V10 integration and pure-domain PASS do not establish current native/production admission. Verify live source and the [Account handoff](../../.ai/tasks/active/account-persistence.md) before any separately authorized integration.
- Preserve existing command identity, retry and recovery contracts. Do not publish optimistic saved records, auto-retry ambiguous writes, erase drafts on failure or navigate as if a write succeeded without verified commit/replay evidence. Scope these rules to applicable approved workflows, not new feature behavior.

## Focused validation

Use the declared scripts: `npm run typecheck`, `npm run preview:test` (including dumb-screen and design-system boundary checks), and affected theme/domain/data tests. Verify the actual affected routes, focus transitions, error/retry paths, accessibility and platform coverage; include same-state visual comparison for UI changes. Record Android/iOS, keyboard, RTL, Light/Dark/System and Solid/Liquid evidence as applicable. Static/source checks do not prove device rendering. Follow [workflow](../../.ai/core/workflow.md) for exact-revision evidence and merge gates.
