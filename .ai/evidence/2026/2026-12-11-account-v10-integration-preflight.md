# Delivery 04 — Account V10 integration preflight and scoped extraction

> **Historical evidence relocation (2026-12-13 IST).** This is mixed-scope Account evidence, not an active task or a claim of full acceptance. Current coordination: [Account handoff](../../tasks/active/account-persistence.md) and [Finance/Account acceptance](../../tasks/2026-12-12-finance-account-delivery-acceptance.md). The previous task path is preserved in the [exact pre-relocation revision](https://github.com/im-tnyx/TK-Money/blob/b804056b2ed5dc1dc105f67caf52103e8a169025/.ai/tasks/2026-12-11-account-v10-integration-preflight.md); earlier path-retention statements refer to their original checkpoint. Preserve unresolved gates and all original evidence; only documentation link destinations are rebased. Project/local sync remains PENDING_SYNC where recorded in the active follow-up.

> **HISTORICAL EVIDENCE — 2026-12-13 IST classification.** D04 extraction/preflight evidence. PR #40 delivered synthetic development V10; the earlier unpublished candidate and proposed PR status below are historical. Native, storage, security and production acceptance remain separate. Start with the [compact Account handoff](../../tasks/active/account-persistence.md) and [canonical delivery acceptance](../../tasks/2026-12-12-finance-account-delivery-acceptance.md). All original status rows, assignments, instructions, headings and test results below are retained as evidence at their recorded revisions, not current authority or acceptance. [Immutable original](https://github.com/im-tnyx/TK-Money/blob/ef9cc789bc49069760f47baac423a28107658209/.ai/tasks/2026-12-11-account-v10-integration-preflight.md).

| Field | Value |
| --- | --- |
| Status | Unpublished extraction prepared; exact candidate build and full acceptance pending |
| Objective | Activate one fresh-file V10 development owner through Account UI and native route integration in the reviewed delivery scope |
| Implementation owner | ChatGPT, scoped extraction |
| Coordinating owner | Repository owner |
| Approval evidence | Owner requested D04.1 and D04.2 in the delivery continuation after D03 merge/local sync confirmation |
| Planned branch / base | feat/account-v10-integration / 933575c8d042f4158f301c0ae948f58e2ea8d7cc |
| Source | 20428930fd8c8161a150db8ca1838a23587fa453, tree c1915037047b1d0f004a7dc6043419dc47d2d621 |
| PR | Not created; [integration Draft PR #31](https://github.com/im-tnyx/TK-Money/pull/31) preserved at a54cb16ba10af48a6aa83e93e71250463505e463 |
| Tracking Issue / Project | [Issue #9](https://github.com/im-tnyx/TK-Money/issues/9), [Project #3](https://github.com/users/im-tnyx/projects/3) |
| Project sync | PENDING_SYNC, canonical item/status unavailable in connector; intended development integration preparation, do not mark Done |

## Required context

[Immutable owner manifest](https://github.com/im-tnyx/TK-Money/blob/a54cb16ba10af48a6aa83e93e71250463505e463/.ai/tasks/2026-12-11-account-delivery-manifest.md), [D03 merged PR](https://github.com/im-tnyx/TK-Money/pull/39), [D03 post-merge receipt](https://github.com/im-tnyx/TK-Money/pull/39#issuecomment-7629678273), [D03 local sync handoff](https://github.com/im-tnyx/TK-Money/pull/39#issuecomment-7629717384). Root AGENTS and task template inspected. Main's existing .ai/current.md is preserved; historical Account tracker is not a live task pointer.

## D04.1 — Verified preflight

All 101 owner-04 original path fingerprints match the immutable original main and source trees: 62 A, 36 M, 3 D. Complete manifest 461 original paths, no duplicates. On delivered main: 88 original-base matches, five exact previously delivered, eight three-way reconciliation paths. Checked literal imports in all 54 nondeleted D04 source files against the projected path set and direct package declarations; no missing literal local target or undeclared direct package import identified. Two regex false positives were ordinary currency message strings. This is path-level static evidence, not type/export/dynamic or unchanged-caller closure. Package and lock stay as D03; expo-sqlite ~58.0.18, Expo ~58.1.2, React Native 0.88.2. Frozen additional expo-notifications is deferred.

## D04.2 — Scoped unpublished candidate

Intermediate functional/documentation tree (before this receipt): fc436d094431460c3f79df7bb33ba72205f33637. Relative to 933575c8d042f4158f301c0ae948f58e2ea8d7cc, 96 paths (59 A,34 M,3 D), 707 tracked blobs. Of the 101 original D04 rows, 77 exact frozen changes, 18 adapted changes, five already-delivered identical blobs, one preserved pointer. One explicit earlier-owner compatibility exception: tests/data/accounts-root.test.ts restores frozen V10 root source contract (blob e2254912f3d2542b2690ab33a11a74c0367de267); compared to main 4357c75681d560989d83c411348fd7c623a83c42, the only functional test change is replacement of the intentionally inactive D03 provider/route assertion. Other root tests remain. The final receipt itself adds one new path; expected final candidate 97 paths (60 A,34 M,3 D), 708 tracked blobs.

- Eight overlap paths reconciled against original base, actual main and frozen source. credit-card-fields.tsx and use-add-account.ts contain the D03 outstanding-first and form-revision contracts in the frozen V10 implementation. navigation-visual-regression.test.mjs and shared-input-field.test.mjs retain the D02 changed assertions. Four modified preview tests retain frozen test titles and strengthen prior D02/D03 coverage: account-form-integration, account-setup, settings-navigation and top-bar-action. Preserve full currency selector sizing, glyph viewport and pinned weight policy, keypad-aware scaffold, outstanding-first raw inputs (computed available limit remains allowed), current form revision, settings row density and persistent tab toolbar. D03 inactive keyboard/no-dock behavior intentionally replaced by V10's actual dock contract.
- All 14 changed documentation files adapted; 13 historical documents prefixed with dated extraction scope notes and 220 repository-relative historical links pinned to verified paths in immutable source (three deleted legacy hook links pinned to verified C8a baseline 49a9a336501e12ce9d7d52254a9f0dd17edefe9d). .ai/README.md identifies historical tracker rather than assigning it current authority. Relative path targets inspected; every link target path identified. Section anchors and external historical links not exhaustively revalidated. Preserve dated history and earlier approval boundaries.
- All five already-delivered original D04 paths retained exactly. Three manifest-owned obsolete UI hooks removed; no database deletion. Package files, protected workflow paths, prior D03 Codex P2 loader correction, both domain/data preview bridges, earlier Wallet test adaptation and .ai/current.md preserved byte-for-byte. No extra source/module or deferred D1/D2 extraction.
- Static inventory: Domain 29, Data 54, Theme 54, Preview 64 test files (base 29/54/52/51). Across 29 owner-04 test source files checked 384 per-file unique literal repository path references; four absent paths are explicit negative existsSync assertions, not missing imports. Adapted assertions separately inspected; no claim of full test execution or complete unchanged-caller closure.

## Development activation boundary and acceptance

Only Android/iOS __DEV__ selection, inert provider, explicit Initialize, one reserved tk-money-development-accounts-v10.db owner. No V3 retained-file migration/fallback/reset, real financial data, production storage, notifications/reminders, diagnostic workflows or protected changes. Native entry uses opaque process-local correlation token and guarded lifetime/focus, not an account ID in URL. Preserve all six group Add/Overview/Detail and Manage visibility; only existing approved Cash/Bank lifecycle writes, other Manage groups read-only. Preserve shared design tokens, safe areas, sticky summary and keyboard/appearance contracts. Do not publish branch or preview until separately authorized with applicable acceptance.

Automatic refresh refinement is still pending: trace successful Save/Edit/Archive and Detail/Manage return through serialized runtime commit/readback, snapshot publication and subscribed Overview. Require no manual refresh for verified committed results; no blanket focus refresh, polling, duplicate writes or stale snapshots. Recovery Retry explicit. Frozen source contains current subscription/focus/recovery guards, not proof of this acceptance criterion.

## Validation and handoff

Static extraction verified; no actual candidate npm ci, TypeScript, Expo compatibility, full suites, git diff --check, JS export, native device run or independent review executed in this connector-only step. D03 exact merged main hosted logs PASS (finance 263, data 821, theme 282, preview 451; nested suites not double-counted). Historical tests from frozen whole do not establish extracted candidate acceptance. D04 security disposition separate from D03 scoped acceptance; no security waiver inferred. Prior inherited advisories and script-policy work still deferred. No source reference/branch/commit/PR or workflow mutation, no native activation or production authorization. New Git objects only, no ref created. Next: materialize exact unpublished candidate in an isolated worktree, inspect remaining caller/module/test/documentation contracts, run locked validation; resolve only scoped defects; complete automatic refresh refinement and applicable device/review evidence. Branch/PR publication and merge separately authorized. Project #3 PENDING_SYNC; Issue #9 open.

## Original D04 row dispositions

Columns: op, path, delivered main blob, immutable source blob, candidate blob, disposition. Dash means absent. The new receipt and earlier-owner root test exception are documented above.

```tsv
A	.ai/ACCOUNT-AGENT.md	-	4512fe72312a7b7d4e68f00d72b8844c0d344959	0ec07fdac398d951ba2624af79bf131eb6c9d816	adapted
M	.ai/README.md	5ede4ae8835d3bd7afd2f74be640814cd2608118	41269bc6c9bcef071fd871bf3e65f65f9fb3bcbf	8da05cc06e30bc5596ec69da1d88707fd82969db	adapted
M	.ai/current.md	a5e22c393a697464b8b94e7c98b445f63e486f54	ae7067cbdf652973433e76e2a9c8748ab7027021	a5e22c393a697464b8b94e7c98b445f63e486f54	preserved-pointer
A	.ai/tasks/2026-12-09-account-detail-balance-card.md	-	7f95e7640f5f6f47b0b06da8b33e51c98a83c046	69b877f9593cea19d73af74ee6015434a17a6abf	adapted
A	.ai/tasks/2026-12-09-account-detail-compact-sticky-summary.md	-	7a1e50370ec5ea0934f81c3f0a1e00ae9d767a85	5fda9a08291bbeeb9372cde1e0c1c9ca54b77153	adapted
A	.ai/tasks/2026-12-09-account-detail-floating-sticky-summary.md	-	1a9f4923cfb688035effd09e191481bf13c05d83	766b755bf3314a195273fbbcca759860b007fe8f	adapted
A	.ai/tasks/2026-12-09-account-detail-liquid-backdrop.md	-	953c9b383ed1f02ea1b28b2fad76bfaec8408380	a5384cc996485fc565f9ef0ce7dff55af56a57f1	adapted
A	.ai/tasks/2026-12-09-account-detail-sticky-summary.md	-	9d554280440e3316e8c6afcd1afbede5b479982a	61397d8564b7b67aef512843ebfddec78eb3e23c	adapted
A	.ai/tasks/2026-12-09-account-detail-sticky-visibility.md	-	2541907117445365aad29ebeb56a13d9cdb49854	3accec120255e81efd1036717fe7cfc066e09743	adapted
A	.ai/tasks/2026-12-09-account-detail-unified-summary.md	-	df0d3d39dd6b1325c05e6f9754299ff0d9027f22	560b6c35e2f15273aa854b996a3258f474be405d	adapted
A	.ai/tasks/2026-12-10-account-native-integration.md	-	c581f3c554f930bff2f33cd3c77d80e0fc2f74ff	a71749384e6b432fe4c5f9bf99721f41c4f70a76	adapted
A	.ai/tasks/2026-12-11-v10-development-activation.md	-	f817ce1813f61e683af3eb433f21f6373ca7dfd6	f54d40eafc3a8946c81045d98c424b6831c11fa1	adapted
A	docs/architecture/ACCOUNT-GROUP-READINESS.md	-	0fc6932c343174a54199cab233213bdc3f4e4944	db768548f3475c5b36e1ab549fcfa6e13ec849f8	adapted
A	docs/architecture/ACCOUNT-NATIVE-DEVICE-CHECKLISTS.md	-	349f1f128a8102a9a0661883165e2956c90b3847	7c55ebb393ad879715f4db0549bc67fa761d9f56	adapted
A	docs/architecture/ACCOUNT-NATIVE-INTEGRATION.md	-	baed56bf9651355b3e1c6da6b7cc54b302f5c77d	d9bff7a338f470d7ae1adfac4d1004036980a997	adapted
M	src/app/(tabs)/account.tsx	aab305be117e1966617006db09970f6fe5b2f73b	5624d730a181af34ad70208e7ed73fd657211174	5624d730a181af34ad70208e7ed73fd657211174	exact-frozen
M	src/app/(tabs)/more/manage-accounts.tsx	6ccd8b632a9603e8afe831e69e86515920f2d285	210c08e5e70db73fb7963fda22fe0babc9dd77a9	210c08e5e70db73fb7963fda22fe0babc9dd77a9	exact-frozen
M	src/app/_layout.tsx	678c5310146f87b5659be9ec91eaf0c15fc6f841	4f7be2c878055f1cbae243eae12f98aecbb67502	4f7be2c878055f1cbae243eae12f98aecbb67502	exact-frozen
A	src/app/account-detail.tsx	-	170844859a37ffe43bbb47aac13065d40697d11b	170844859a37ffe43bbb47aac13065d40697d11b	exact-frozen
M	src/app/add-account.tsx	c32ddfc74ad01e7aeaa092b90068ca1bc2bb4b7d	176cadd571b9cd366840405cfa34443ada744297	176cadd571b9cd366840405cfa34443ada744297	exact-frozen
A	src/features/accounts/account-detail-screen.tsx	-	607843594121d5a0a306c205101144a906c931be	607843594121d5a0a306c205101144a906c931be	exact-frozen
A	src/features/accounts/account-entry-unavailable.tsx	-	b1a7067695c2c9a4370ff0d523eee3abb9001b2e	b1a7067695c2c9a4370ff0d523eee3abb9001b2e	exact-frozen
M	src/features/accounts/account-form-fields.tsx	9034bfffe2ef5aa70dabbf58d380285db3dd2ad8	2c8e020a26e870d6d85e23636482c4c0cb2947dc	2c8e020a26e870d6d85e23636482c4c0cb2947dc	exact-frozen
A	src/features/accounts/account-form-presentation.ts	-	a54071f35ec07c08cd731842eb408f75806cb8fa	a54071f35ec07c08cd731842eb408f75806cb8fa	exact-frozen
A	src/features/accounts/account-group-icon.tsx	-	fee9f300d4726b1de42dcd84a1873a794ac9116e	fee9f300d4726b1de42dcd84a1873a794ac9116e	exact-frozen
M	src/features/accounts/account-group-picker.tsx	ad3cce3b4ca0be63888885306f1ea9a3b598b39f	e6a3931bd2a4d4927b4c038a5a93f8f76f69b890	e6a3931bd2a4d4927b4c038a5a93f8f76f69b890	exact-frozen
M	src/features/accounts/account-groups-screen.tsx	c57f28dd7d59ca45c59b97faa311dfa71f67ed4d	00c20962c1b2ca36ea942ac16de854f783913118	00c20962c1b2ca36ea942ac16de854f783913118	exact-frozen
A	src/features/accounts/account-monthly-history.ts	7c6bbf30243a9ea36efa7b35e6b1824e717899cc	7c6bbf30243a9ea36efa7b35e6b1824e717899cc	7c6bbf30243a9ea36efa7b35e6b1824e717899cc	already-delivered
A	src/features/accounts/account-overview-preview.ts	aa6772e267efa2a20303fce3d67dc6c7493856fe	aa6772e267efa2a20303fce3d67dc6c7493856fe	aa6772e267efa2a20303fce3d67dc6c7493856fe	already-delivered
M	src/features/accounts/account-screen.tsx	96d7018336d187b29d762ca5aa376eb622db945a	ba85d8c8d687ba3eb1a25ebc9500375b1f71d18a	ba85d8c8d687ba3eb1a25ebc9500375b1f71d18a	exact-frozen
M	src/features/accounts/add-account-screen.tsx	4e4b53cc36a888524ea6db745652b5b5b7c78b64	7c76934759775d87353a7bba2e02f2a5b0e75fa3	7c76934759775d87353a7bba2e02f2a5b0e75fa3	exact-frozen
M	src/features/accounts/bank-payment-modes.tsx	ff5a0d55cad992e7ecc680073dc51ad65dfd2c59	8c1deae278a9c15f83786d0b643334c0f83e12bc	8c1deae278a9c15f83786d0b643334c0f83e12bc	exact-frozen
M	src/features/accounts/calendar-date-choices.tsx	78b616d9dd978cc7be15744d15bf014289ec7259	22afe78d6f5178b6e3d7287bf28559def58030fd	22afe78d6f5178b6e3d7287bf28559def58030fd	exact-frozen
A	src/features/accounts/credit-card-billing-selector.tsx	-	9aa0aacb61537ffd35643304b8ffa239159efef1	9aa0aacb61537ffd35643304b8ffa239159efef1	exact-frozen
A	src/features/accounts/credit-card-detail-section.tsx	-	ea1a053e90fa3c0a475dea59432dc88daa534060	ea1a053e90fa3c0a475dea59432dc88daa534060	exact-frozen
M	src/features/accounts/credit-card-fields.tsx	a9ccecf52d2c8332da9b716d5b085cc9dc523a45	6c9ff2139cb10b952a244982890aeabb3fb48915	6c9ff2139cb10b952a244982890aeabb3fb48915	exact-frozen
M	src/features/accounts/custom-group-sheet.tsx	fdf05c2492efa9387dd8b87f74006e1d5f8d7953	5678f3180fc55d3a29ddca495fbcc7537243dd56	5678f3180fc55d3a29ddca495fbcc7537243dd56	exact-frozen
A	src/features/accounts/investment-confirmation-content.tsx	-	973acac441366288b2649c933dd76ded2972ce03	973acac441366288b2649c933dd76ded2972ce03	exact-frozen
A	src/features/accounts/investment-detail-section.tsx	-	2811ae492d7380b07d4622f2f0a3f15d45a1e477	2811ae492d7380b07d4622f2f0a3f15d45a1e477	exact-frozen
M	src/features/accounts/investment-fields.tsx	0b2ecab2be63e2777f7138246cd8bd4c2c392484	0128da5d2917969cff3b48056f9c58b242ee5e66	0128da5d2917969cff3b48056f9c58b242ee5e66	exact-frozen
A	src/features/accounts/isolated-v10-account-composition-screen.tsx	-	e18669daeba1cd23e264ad83404b239a408121fc	e18669daeba1cd23e264ad83404b239a408121fc	exact-frozen
A	src/features/accounts/isolated-v10-account-overview-screen.tsx	-	a3bc4c70767cbae7e18716e9c3674290b10354b3	a3bc4c70767cbae7e18716e9c3674290b10354b3	exact-frozen
A	src/features/accounts/isolated-v10-account-read-screen.tsx	-	e279e7474702bec9886debeed9aa21115d8d995a	e279e7474702bec9886debeed9aa21115d8d995a	exact-frozen
A	src/features/accounts/isolated-v10-add-account-screen.tsx	-	e550669f4bffdc318784ced9fff0484dd664b56e	e550669f4bffdc318784ced9fff0484dd664b56e	exact-frozen
A	src/features/accounts/isolated-v10-integrated-account-detail-screen.tsx	-	a2263343064a6308add13812f3926809297e9bf0	a2263343064a6308add13812f3926809297e9bf0	exact-frozen
A	src/features/accounts/isolated-v10-integrated-add-account-screen.tsx	-	460b2409d3d2e7a0710c1717e55e9e7755b34b82	460b2409d3d2e7a0710c1717e55e9e7755b34b82	exact-frozen
A	src/features/accounts/isolated-v10-integrated-manage-accounts-screen.tsx	-	caa9cdbbadb90b9d9b5742bcb9e6545eaacd31ea	caa9cdbbadb90b9d9b5742bcb9e6545eaacd31ea	exact-frozen
A	src/features/accounts/isolated-v9-account-read-screen.tsx	-	43561f3e2a54db7339cce9b23adf5eec9de0f561	43561f3e2a54db7339cce9b23adf5eec9de0f561	exact-frozen
A	src/features/accounts/isolated-v9-add-account-screen.tsx	-	bcacf48e9577e47d9e14e63e6614615146229a07	bcacf48e9577e47d9e14e63e6614615146229a07	exact-frozen
A	src/features/accounts/loan-confirmation-content.tsx	-	7bc0e68913751d5e0fd1b85d27db7369efd8e8a5	7bc0e68913751d5e0fd1b85d27db7369efd8e8a5	exact-frozen
A	src/features/accounts/loan-detail-section.tsx	-	c178e08368319f75780a2a4e3210f31b69c17ce6	c178e08368319f75780a2a4e3210f31b69c17ce6	exact-frozen
M	src/features/accounts/loan-fields.tsx	3038cf7ae944c1d8a5c3f30cdf4bd682d688e1d3	845d4ef174dd37419c48f8cff398c6d1cd6db99f	845d4ef174dd37419c48f8cff398c6d1cd6db99f	exact-frozen
A	src/features/accounts/loan-monthly-presentation.ts	8675780bf445ff6083b4975ed88f028cd3d3fe3c	8675780bf445ff6083b4975ed88f028cd3d3fe3c	8675780bf445ff6083b4975ed88f028cd3d3fe3c	already-delivered
M	src/features/accounts/manage-accounts-screen.tsx	ab5eaba1ea44765d6266d77782c71907b53fbf89	b33c7fb7fda617bf507125f23637276d262e92b3	b33c7fb7fda617bf507125f23637276d262e92b3	exact-frozen
A	src/features/accounts/native-v10-account-entry-route.tsx	-	87c02050268e4c449ae255d04f947de3c2356bfe	87c02050268e4c449ae255d04f947de3c2356bfe	exact-frozen
A	src/features/accounts/use-account-detail-billing.ts	-	383e6ed2684593c43e59817c940a9eba9b0c608a	383e6ed2684593c43e59817c940a9eba9b0c608a	exact-frozen
A	src/features/accounts/use-account-detail-month.ts	-	33e951ac8bf777232bb94db76617d53159020fe3	33e951ac8bf777232bb94db76617d53159020fe3	exact-frozen
D	src/features/accounts/use-account-entry-navigation.ts	5fa21ceed7d46c9a8785aeb7f50d7761878fbc80	-	-	exact-frozen
M	src/features/accounts/use-account-groups.ts	6c1edc8dbe2055c3d626489f0f54426ba8d90b06	d484e37ec90d5b277d9a7a201c0fc496a25ee269	d484e37ec90d5b277d9a7a201c0fc496a25ee269	exact-frozen
D	src/features/accounts/use-account-tab.ts	f1e5d5bb5b625d5d787fbf5fae68efc66ccf8939	-	-	exact-frozen
M	src/features/accounts/use-add-account.ts	269cab8471925e8ceb94b125a609291b0ac0fade	63693fbbf36fa091bdc65226524cd6275aa541b1	63693fbbf36fa091bdc65226524cd6275aa541b1	exact-frozen
A	src/features/accounts/use-integrated-account-composition.ts	-	aa73e9c61231744b375cb716d34bc8f43155992e	aa73e9c61231744b375cb716d34bc8f43155992e	exact-frozen
A	src/features/accounts/use-integrated-account-detail.ts	-	e65b63ac3cfc4e63d57c7dacb6ebe9afe9c369d2	e65b63ac3cfc4e63d57c7dacb6ebe9afe9c369d2	exact-frozen
A	src/features/accounts/use-integrated-account-overview.ts	-	ce4a7aeb913071ad5f377a390c8d2dac0a746e9a	ce4a7aeb913071ad5f377a390c8d2dac0a746e9a	exact-frozen
A	src/features/accounts/use-integrated-add-account.ts	-	d890a6a028475e0ec793ac865652c2ed8ea7d3a8	d890a6a028475e0ec793ac865652c2ed8ea7d3a8	exact-frozen
A	src/features/accounts/use-integrated-manage-accounts.ts	-	c247f8c962c3d77069d617a6b6fdd7b0cc57e7b6	c247f8c962c3d77069d617a6b6fdd7b0cc57e7b6	exact-frozen
A	src/features/accounts/use-isolated-v9-account-read.ts	-	1e96dd486d223f44f3274c5b67224a114be42cc5	1e96dd486d223f44f3274c5b67224a114be42cc5	exact-frozen
D	src/features/accounts/use-manage-accounts.ts	f44c3150cc40de8fe56a0ef6ed2043983124ddbf	-	-	exact-frozen
A	src/features/accounts/use-v9-account-editor.ts	-	b53c939dd0e00b3580bd498a05d0761ad1f9e747	b53c939dd0e00b3580bd498a05d0761ad1f9e747	exact-frozen
M	src/features/settings/more-screen.tsx	f48e72115f23f8aecdebbed971f9f10e6da216b8	f48e72115f23f8aecdebbed971f9f10e6da216b8	f48e72115f23f8aecdebbed971f9f10e6da216b8	already-delivered
M	src/features/settings/use-more-screen.ts	bcf22f21e7688ea8488ed3798c6443140eba4034	b591b606003c69c3355248a3b7d3d365e126a631	b591b606003c69c3355248a3b7d3d365e126a631	exact-frozen
A	src/platform/accounts/accounts-provider.tsx	-	dfdd5d25b7a5152cdeb6b75d20fd6b2a9ff9f0ac	dfdd5d25b7a5152cdeb6b75d20fd6b2a9ff9f0ac	exact-frozen
A	tests/preview/account-detail.test.mjs	-	49e3c89730c8693db2727a103595ad8b17908157	49e3c89730c8693db2727a103595ad8b17908157	exact-frozen
M	tests/preview/account-form-integration.test.mjs	d7a389d9322e2a9dc47bfd7a1fcbf7a746d19d08	55b4146c690bfc7fe93958697d6b34a0d6c1c57f	3d8840a87106a085d30cdb384d29751287d74b54	adapted
A	tests/preview/account-group-icons.test.mjs	-	0e724b1fa5615c56785f74258e7dcc4e7adfe356	0e724b1fa5615c56785f74258e7dcc4e7adfe356	exact-frozen
A	tests/preview/account-haptics.test.mjs	-	e28682ffc3652c6ff37c2d32d362076269bf8872	e28682ffc3652c6ff37c2d32d362076269bf8872	exact-frozen
A	tests/preview/account-overview.test.mjs	-	8cf4d2b096d8b38400d81e1a205aea3ce6d3a7dc	8cf4d2b096d8b38400d81e1a205aea3ce6d3a7dc	exact-frozen
M	tests/preview/account-setup.test.mjs	88039e2a0f4c8849ba6445a70a9abc2a950d4a2e	8276c450a96e82f4009a5a675e069de385d6e139	44a7927f0ad345fa999a6693ff8188bbe366d7ae	adapted
A	tests/preview/accounts-journal-root.test.mjs	-	f3483d74fd51a0b4edc741b598258e0607d6de42	f3483d74fd51a0b4edc741b598258e0607d6de42	exact-frozen
A	tests/preview/amount-keypad-integration.test.mjs	-	78106e729b1e51c6e287e37c1720241b72d3691b	78106e729b1e51c6e287e37c1720241b72d3691b	exact-frozen
A	tests/preview/credit-card-opening-editor.test.mjs	-	5c27317169751c4744f23a7ce42fcf7ffae7ecb5	5c27317169751c4744f23a7ce42fcf7ffae7ecb5	exact-frozen
M	tests/preview/currency-exchange-icon.test.mjs	7cb27cd30fa6ebb131f67cb3628d5524c6d0177d	abe784d33814bed5a61e00050148d77e343114bd	abe784d33814bed5a61e00050148d77e343114bd	exact-frozen
M	tests/preview/dumb-screen-boundary.test.mjs	d792e164d919abf6f8627ae4a6b998459d3e085c	7e8cfbff0579795fd79f2f236637c88c999f663b	7e8cfbff0579795fd79f2f236637c88c999f663b	exact-frozen
M	tests/preview/editor-keyboard-integration.test.mjs	8a2316e894f0f8e80fd238466fb405aaab5a77c8	8a2316e894f0f8e80fd238466fb405aaab5a77c8	8a2316e894f0f8e80fd238466fb405aaab5a77c8	already-delivered
A	tests/preview/integrated-account-composition.test.mjs	-	09d6dd41fbf557fb190bc5e026dac4bfefcdf661	09d6dd41fbf557fb190bc5e026dac4bfefcdf661	exact-frozen
A	tests/preview/investment-confirmation-ui.test.mjs	-	899bbcefa40c8a4c2caad646cc09a58d3cb6e046	899bbcefa40c8a4c2caad646cc09a58d3cb6e046	exact-frozen
A	tests/preview/loan-confirmation-ui.test.mjs	-	d4ebc2cd426c1fd0f625ba7adfbe5387a84c9e08	d4ebc2cd426c1fd0f625ba7adfbe5387a84c9e08	exact-frozen
M	tests/preview/navigation-visual-regression.test.mjs	b28ae59e96a3e27c8c32470a36b50a7ccc6de76c	e10cc27c7cf2317a89d3fe0fc616c4f23e27fb6f	e10cc27c7cf2317a89d3fe0fc616c4f23e27fb6f	exact-frozen
M	tests/preview/settings-navigation.test.mjs	579ab475d2a7b23c108654280dcae0caa597c5f9	16a92776f55c83046fc7d21e91ce03b168909c03	e974cb722d6d7eb8ff60f52ef7129c9d39123560	adapted
M	tests/preview/shared-bottom-sheet.test.mjs	9afca0538dafd124f79ba36e53d93424da87fe6b	04bfbb51c87b4e5f92e5b4e1db5c83ced9864d3c	04bfbb51c87b4e5f92e5b4e1db5c83ced9864d3c	exact-frozen
M	tests/preview/shared-button.test.mjs	a42bf3fdbe4ac391cc6c5d28730fd006c927d54a	033e1e09d2fde6c8580d5974604c802629d525fd	033e1e09d2fde6c8580d5974604c802629d525fd	exact-frozen
M	tests/preview/shared-card.test.mjs	06f2a0a97d6eb84986664d1ea4a358fcddaeb682	50cd429113e99711b5378718d8750179b05b4b8b	50cd429113e99711b5378718d8750179b05b4b8b	exact-frozen
M	tests/preview/shared-input-field.test.mjs	00334b030cd2a776471e18453716e3bfe9199a3c	dee5ab868accc9f00a6c7fb906f7fdb68a84dc62	dee5ab868accc9f00a6c7fb906f7fdb68a84dc62	exact-frozen
M	tests/preview/shared-selection-row.test.mjs	9275b87b93351ff41d64bbb3785b3c3d4c2cbc5c	234daccbae9c9776e2fe80a60148fc3b4bac8f87	234daccbae9c9776e2fe80a60148fc3b4bac8f87	exact-frozen
M	tests/preview/shared-toggle.test.mjs	1ebe2e647c25eaf3b52515d41640744ea9840d27	ff4a303bf0c43471c3e6cafa2df76b33a8bd57ae	ff4a303bf0c43471c3e6cafa2df76b33a8bd57ae	exact-frozen
M	tests/preview/top-bar-action.test.mjs	f8ef0115a1085f2900034dbd374b5f35b3586ca4	eb504ba4ff84a02f9af772f3799b8ca354e2792a	8ec9b779573b1e819c888c3cc045563930b7cd1d	adapted
A	tests/preview/v10-development-storage.test.mjs	-	0ccac720488b119bb948e471bde79f016c540699	0ccac720488b119bb948e471bde79f016c540699	exact-frozen
A	tests/preview/v10-provider-selection.test.mjs	-	de41ad191837e1e11dce65b652c6f7465f5cf65d	de41ad191837e1e11dce65b652c6f7465f5cf65d	exact-frozen
A	tests/preview/wallet-create-admission.test.mjs	-	b6cb14a820c6d278dfca22b78b0670e3df6644d2	b6cb14a820c6d278dfca22b78b0670e3df6644d2	exact-frozen
A	tests/theme/account-monthly-history.test.ts	-	0d0909f4172c5fdfff77e4a46c943bfa74d35fa1	0d0909f4172c5fdfff77e4a46c943bfa74d35fa1	exact-frozen
A	tests/theme/loan-monthly-presentation.test.ts	-	07b1c500692e522eef073377145437eb561f36ca	07b1c500692e522eef073377145437eb561f36ca	exact-frozen
```
