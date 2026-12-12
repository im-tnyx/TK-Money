# Payment reminders — D1 synthetic runtime

The owner authorized one combined delivery from frozen PR #31 source `20428930fd8c8161a150db8ca1838a23587fa453`, based on verified main `aabb7d4816c165476673d498b1aad77c4d67bd3d`. This includes the explicit V11 migration and guarded live integration decision. Production financial data remains prohibited.

## Runtime and storage

Android and iOS non-development Expo Go admission validates the loaded update's `Constants.manifest2.runtimeVersion === 'exposdk:58.0.0'`, actual `storeClient` / `expo` ownership, Expo client version, existing project identity, preview marker and experience scope. Native binary `expoRuntimeVersion` is not the loaded update's SDK contract. Android SQLite scope encoding follows Java URLEncoder; iOS uses the raw manifest scope key. Malformed Unicode and unscoped storage fail closed. Public preview metadata is a consistency check, not authentication.

The process registry, reserved synthetic filename `tk-money-development-accounts-v10.db` and scoped native opener remain unchanged. A different startup-policy owner retained across Fast Refresh requires a full restart. Existing exact V10 financial schema/history and both recovery lanes are verified before upgrade. Occupied V10 recovery stays accessible in the V10 runtime; reminders remain unavailable until recovery is explicitly resolved and the app is cold restarted.

V11 adds only `payment_reminder_preferences` in a serialized SQLite migration transaction. Historical V1–V10 SQL is unchanged. Financial commands retain the V10 contract on the actual V11 physical schema through a transaction-scoped capability: every object and the actual `user_version=11` are verified; no schema filtering, version spoofing, second manager or connection. Ordinary V10 owners still reject V11. Preference corruption blocks reminder operations independently of valid financial history. Unexpected schema objects, foreign-key/integrity failures and invalid financial evidence remain fail-closed Account errors.

Fresh eligible empty V0 first executes the unchanged atomic V10 Default Cash bootstrap, then upgrades to V11. V11 migration failure rolls back its own DDL/version; it cannot partially rewrite financial rows. Existing empty V10 is never backfilled. No database reset or destructive downgrade is provided. Older bundles will reject a migrated V11 file; retain it and deliver a compatible correction instead of resetting storage.

## User actions and reconciliation

The existing Credit Card detail bell opens the existing reminder sheet. Loaded suggestions are not saved or scheduled until explicit Save. Choices remain 0/1/3/7/15 days before the monthly due-day preference and 08:00/09:00/10:00/12:00/18:00/21:00 device-local time. Delete every row and Save to disable. Cash, Bank, Wallet, Loan and Investment have no reminder target.

Preferences use one account-local compare-and-set revision and exact latest-command replay. Unknown Save retains the exact command for explicit retry or reload. SQLite and native notification effects are separate: confirmed persistence never becomes a failed financial Save because scheduling is unavailable. Permission is requested only by the separate Allow Notifications action. Granting permission does not save or schedule; Check Scheduling applies current saved preferences.

One scheduler is shared across accounts. Reminder service operations exclude financial editors, mutations, recovery and close for their duration; financial reads remain available. Each repository operation verifies full six-group financial evidence, current active Card and due day, and empty recovery lanes in the same owner transaction. Account creation or management cannot race a notification effect.

After Account startup has actually settled, and on app foreground, reconcile only explicitly configured active Cards. No background task, timer, permission prompt, payment, ledger entry or financial automation is created. Busy admission leaves a later explicit Check Scheduling available. Each effect uses fresh saved preferences and actual native inventory; response loss requires observation, not blind replay. Only verified owned IDs can be canceled; foreign notifications are retained.

The horizon is three due months and the conservative pending budget is 60. Due days clamp to the last day of short months. UTC triggers are resolved from current device-local civil time; nonexistent or repeated DST minutes fail closed rather than silently shift. Android uses one-shot best-effort DATE; iOS uses explicit one-shot UTC CALENDAR after native next-trigger verification. Neither platform has a precise-delivery guarantee. Deferred capacity, unresolved/expired times and unsupported native responses remain explicit incomplete/retry outcomes. Expo Go inventory may be experience-scoped; this budget cannot establish a host-wide OS capacity guarantee across other Expo Go experiences. Foreground reconciliation refreshes a finite horizon; indefinite delivery while the app never reopens is not promised.

## Native capabilities and privacy

Locked `expo-notifications` 58.1.11 is loaded lazily through individual local SDK entry points. Before loading, verify matching platform and scheduler/permission methods, plus channel methods on Android. Missing or partial native capability returns reminder unavailability without blocking Account startup. Existing APKs can lack these modules; no new APK or protected workflow change is included.

No runtime notification barrel import, push registration, push token, remote notification, server request, listener registration or background task is used. Local entry points and their transitive native seams were inspected against the lock. Android's remote-push limitation in Expo Go is not evidence that every local capability exists. Foreground presentation is not overridden; actual OS delivery/presentation requires device acceptance.

Notification title/body are generic: “Payment reminder” / “Check your payment schedule in TK Money.” No account name, amount, balance, card details or other financial record is included. Owned OS request metadata includes the synthetic account ID, occurrence identity and UTC trigger for reconciliation; it is not anonymous. Permission is app/Expo Go controlled, not per financial account. Preferences and financial data stay on device; preview bundles contain no financial records.

## Acceptance and merge checkpoint

Host SQLite/process tests and Android/iOS JS exports do not establish physical acceptance. On exact merged main, first verify automatic Expo Go Projects-card publication. Physical Android and iOS must then verify activation, eligible fresh V0 Default Cash, existing V10 preservation, all six groups Save/restart, explicit reminder Save/disable, permission deny/grant, restart/foreground and applicable local delivery. Unsupported or untested notification scenarios remain pending. Review theme/accessibility, offline behavior, time-zone changes, process interruption and existing APK capability separately.

Six moderate dependency findings match main's complete advisory inventory; there are no high/critical findings in the observed audit. The five newly added notification-related packages have no reported advisories in that observation. No forced fix or SDK downgrade is included. A PR-specific owner security disposition, review, required GitHub checks and explicit owner merge authorization remain gates. Squash only after that authorization; verify exactly one new GitHub-signed Verified commit on main. No auto-merge.
