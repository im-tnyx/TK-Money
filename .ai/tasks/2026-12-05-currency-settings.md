# Main and Sub Currency settings

| Field | Value |
| --- | --- |
| Status | In progress — implementation candidate prepared; Draft PR and exact-head validation pending |
| Objective | Offline display preferences and three currency settings routes, without ledger or FX behavior |
| Implementation owner | ChatGPT (GitHub connector session; Codex Cloud execution not available in this session) |
| Coordinating owner | Repository owner |
| Approval evidence | Owner instruction, 2026-12-05: implement Currency Settings from current main, create task and scoped branch, stop at Draft PR; no merge |
| Branch / base SHA | `feat/currency-settings` / `d913fd0a07476af38700cc7f7dafe1dee9e8002e` |
| Last implementation commit | `330ad0f3be9741aa88f84a1d56f964e901706817` (More integration); subsequent validation/documentation commit is in branch history |
| PR | Pending reviewable candidate |
| Tracking Issue / Project item | [#21](https://github.com/im-tnyx/TK-Money/issues/21); Project item URL not observable |
| Project status / metadata | Unknown; no priority, milestone, Sprint or assignee inferred |
| Project sync | PENDING_SYNC — 2026-12-05 14:01 UTC, intended In Progress; Project #3 API unavailable via current connection, exact canonical item and fields not verified. Preserve board metadata. |

## Required context

- [Agent instructions](../../AGENTS.md), [finance rules](../core/finance.md), [foundation architecture](../../docs/architecture/FOUNDATION.md), [theme/layout contract](../../src/shared/theme/README.md), [Project tracking](../../.github/PROJECTS.md), [review guide](../../.github/REVIEW_GUIDE.md).
- [Existing Expo device-validation follow-up](2026-11-29-expo-validation-follow-up.md) remains pending and unchanged; no reassignment or completed status.
- Verified GitHub main and protected rulesets 28285552 and 28328823; zero open PRs before branch creation. PR #19 merged as the verified base, with all three push runs successful. Local working tree and Codex shell not available through this GitHub-only session.
- Read-only Tio-Money reference at `6e4f226117e08a72a2e3049ca622b49c0df6257f`: currency spec, Main/Sub/detail screens, display model, preview and store. Reuse screen hierarchy and radio-selection pattern only. Do not copy its FX, segmented position, SQLite store, legacy alias or edge-to-edge layout.

## Scope and decisions

- Allowed changes: this brief and primary pointer, currency preference modules in `src/shared/currency/` and `src/data/preferences/`, `src/features/currency/`, More integration and nested routes, root provider composition, optional TopBar/SettingsScaffold action, focused tests under existing test directories, and relevant architecture/shared documentation. No protected guard paths, workflows, unrelated settings, dependencies or branches.
- Exactly one Main (default INR); four selectable codes INR/USD/EUR/GBP, each 2 minor digits; ordered, distinct optional Subs (maximum 3, initially empty). Central catalog and limit. Explicit confirmation before promoting a saved Sub; cancel is no-op, committed state retained on write failure; preserve unrelated Subs. Main change resets grouping to Auto, preserves position/precision. Old Main is not automatically added as Sub.
- Local version 1 record, validated at read/write boundary; safe default on malformed data, distinguish read failure, no destructive recovery on read; serial commits from current state. Currency provider independent of Theme. Display precision only, never stored money precision. No finance-domain changes.
- Main/Sub/detail routes inside More Stack. Two grouped inset More rows, synthetic amount previews, reusable dropdown (Front/End/None), decimal options 0/1/2/3 with currency default, grouping Auto/Lakhs/Millions/None. Selector excludes duplicates, disables Add at limit, confirms removal; invalid or unsaved route safe. No conversion/rate UI.
- Use SettingsScaffold, SurfaceBackground, TopBar, semantic colors, font roles, Haptics and existing selection-sheet pattern. 16 dp screen/card inset and 24 dp shape; existing safe areas, scroll, platform Back, Reduce Motion, Solid/Liquid and accent behavior. No full-bleed exception.
- Excluded: ledger, FX, conversions, external network, SQLite, Supabase, auth, sync, backup/export, release, new dependencies.

## Validation and review

- Required: deterministic catalog, formatting, collision/cancel, validation, independent Sub preferences, storage failure and concurrency, detail routes and navigation tests. Integrate with existing test scripts. Existing typecheck, theme, preview/governance, Expo dependency check and Android/iOS bundle CI; exact-head attribution and integrity checks from App 5032971.
- New deterministic preference, formatter and controller tests under `tests/theme/`, existing navigation and source-boundary tests extended. GitHub Actions will run these on the Draft PR. No feature checks are claimed passed until exact-head evidence is verified. Base push checks: [attribution](https://github.com/im-tnyx/TK-Money/actions/runs/47526644136), [fixtures](https://github.com/im-tnyx/TK-Money/actions/runs/47526644070), [mobile](https://github.com/im-tnyx/TK-Money/actions/runs/47526644091) passed. They are base evidence, not feature evidence.
- Independent review: Deferred until implementation candidate. Physical Android/iPhone, accessibility, navigation gestures and preference restart/failure acceptance remain pending. No merge authorization.

## Handoff

- Project reconciliation PENDING_SYNC: do not add a duplicate or change unverified fields. Read back canonical issue #21 board item when authorized capability exists; reconcile actual status.
- Candidate source and tests committed; perform exact-head CI, self/independent review as available and permitted live Expo preview. Record outcomes on the Draft PR and issue. Stop at Draft PR review; no merge.
