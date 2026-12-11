# Account amount policy

Status: Owner-approved bounded policy (2026-12-08 IST), implementation candidate on Draft PR #31. [TK approval scope](https://github.com/im-tnyx/TK-Money/issues/9#issuecomment-7512746474). No release, production or additional account-group activation authorized.

## 1. Decision and provenance

The owner approved seven whole-number digits plus native currency precision, blank basic opening as zero, group-specific opening sign rules, and explicitly permits Bank accounts with an existing negative balance (e.g. charges or overdraft). This supersedes the pending product-cap and Bank-opening sign portions of FD-02/05, without approving overdraft transaction workflows.

Prior Tio-Money [RFC #98](https://github.com/im-tnyx/Tio-Money/issues/98) records agent-transcribed owner approvals for [Cash positive/opening ceiling](https://github.com/im-tnyx/Tio-Money/issues/98#issuecomment-7192674065), [negative floor](https://github.com/im-tnyx/Tio-Money/issues/98#issuecomment-7192800139), [single posting magnitude](https://github.com/im-tnyx/Tio-Money/issues/98#issuecomment-7192873609) and [native-unit pattern](https://github.com/im-tnyx/Tio-Money/issues/98#issuecomment-7193948848). They are references, not authority to activate a different repository or copy its ledger schema. The new TK owner instruction is controlling.

## 2. Policy v1

Let e be the native posting precision from the existing immutable supported-currency registry. P = 10^(7+e)-1 native minor units. Current posting currencies are INR, USD, EUR, GBP, all e=2. Do not add JPY, KWD or other units merely because the formula generalizes.

| Field / account | New input / opening range | Financial status |
| --- | --- | --- |
| Cash opening | 0..P; blank = zero | Synthetic development Save only; enforce at UI/controller and new serialized write/stage |
| Bank opening | -P..P; blank = zero | Shared draft and pure signed opening plan; persistence remains disabled |
| Independent Wallet opening | 0..P; blank = zero | Shared draft and pure new-opening plan; persistence remains disabled |
| Card available limit and credit limit | Nonnegative magnitude 0..P | Input envelope only; actual outstanding, credit balance, overlimit and optionality semantics remain gated |
| Loan principal, EMI and fees | Nonnegative magnitude 0..P | Input envelope only; debt/schedule/fee semantics remain gated |
| Investment amount | Nonnegative magnitude 0..P | Input envelope only; date/zero-capital/valuation semantics remain gated |

| Unit precision | Maximum opening magnitude | Cash signed resulting balance | Cash single nonzero posting magnitude |
| --- | --- | --- | --- |
| 2 (current four units) | 9,999,999.99 (INR 99,99,999.99) | -9,999,999.99..+9,999,999.99 | 19,999,999.98 |
| 0 (future illustration only) | 9,999,999 | symmetric | 19,999,998 |
| 3 (future illustration only) | 9,999,999.999 | symmetric | 19,999,999.998 |

Cash signed balance and posting limits are controlling requirements for future authorized movement commands, not new overdraft permission, a general ledger-wide amount cap, or retrospective validation of existing history. Do not apply the Cash posting cap to other account kinds, report aggregates or fees. Native safe-integer arithmetic/storage bounds remain independent. No silent split, overflow, round, clamp or duplicate write. Product limits and currency display settings/FX are independent. Future changes need an explicit policy revision and upgrade compatibility.

## 3. Input and command boundaries

Use one shared `src/domain/money/amount-policy.ts` with bounded decimal-draft grammar and strict new-opening admission. Whole-number text at most seven ASCII digits (leading zeros count). Permit incomplete editing states such as blank, decimal point or trailing decimal point, and a leading minus for Bank only; they are not valid committed amounts. No spaces, commas, scientific notation, plus sign, multiple decimal separators, unsupported precision, or non-ASCII digits. Blank basic opening maps to exact zero only at the editor boundary; the command requires a complete decimal. A negative sign is rejected for Cash and Wallet, including signed zero.

No native maxLength truncation of monetary paste. Reject the entire invalid change, retain the previous accepted draft value, show accessible error feedback and block Cash Save until that field receives a valid correction or its currency is explicitly reset. Never save the retained value as if a rejected paste succeeded. Every monetary action checks live group/field/currency/form and money revision; currency changes retain existing reset semantics. Signed Bank input exposes minus on the amount keypad; the existing signed native keyboard remains the fallback outside a keypad-enabled editor. Name, rate and tenure rules remain separate.

The owner-approved Amount Calculator is a route-local input enhancement, not a new financial policy. Keep one visible existing Amount Field. Its transient expression is separate from the account reducer's canonical decimal draft. The dock supports digits, double zero (long press or accessibility action for triple zero), decimal, four arithmetic operations, postfix percentage and exact precedence. Percent is an exact ratio for multiplication/division and relative to the accumulated subtotal immediately after addition/subtraction (1000 × 10% = 100; 1000 + 10% = 1100; 1000 - 10% = 900). A standalone percent is its operand divided by 100. Chained relative percentages use the updated subtotal; ordinary multiplication/division precedence is preserved. Percent after a missing, incomplete or already-percent operand is rejected. The approved 5×4 dock places % in the old equals cell and = next to OK; no geometry changes. Evaluate bounded rational intermediates with BigInt, reject division by zero, excess final precision, disallowed sign and magnitude; no automatic rounding or expression persistence. Equals updates the visible expression only; OK applies one validated canonical decimal (or unchanged blank semantics) through the existing guarded field action. A successful OK dismisses the keypad and blurs the active input whether the draft is a plain decimal, an unevaluated exact expression or a result previously evaluated with equals. Pressing equals is never required before OK. Invalid or rejected drafts keep the keypad open with the field-local error until corrected or cancelled. The headerless dock's panel reuses the existing shared sheet SurfaceBackground material, including app theme Solid/Liquid and accessibility fallback. The existing system Light/Dark key palette, app accent for OK, rounded top shape, safe area and measured editor layout remain unchanged. Native blur samples only the actual backdrop; the dock is not converted into an overlapping native keyboard. Calculator draft errors are rendered only beneath their active monetary field row using the app's destructive text role; no alert or error content is rendered in the keyboard. Correction or cancellation clears the session error; existing form-level domain and recovery messages remain separate. An outside form tap, native blur, Android back, accessibility escape, route exit or currency/field revision change discards the uncommitted expression; scrolling or touching the active input/keypad does not dismiss it. Only OK applies a value. Save cannot submit while a calculator ticket or its final apply is unsettled. The feature controller owns keypad admission and guarded Save/Close callbacks; the screen renders prepared props only. A revisioned publication acknowledges even batched open/close transitions, and only the exact closed revision settles Save. The editor measures the active amount row with its error when needed, keeping native input focus ownership and normal keyboard behavior. No change to account cap, currency registry, domain command admission, ledger or storage. The ordinary native keyboard remains for non-monetary inputs.

## 4. Signed Bank opening and summary

The existing TK ledger uses signed account entries, not the Tio-Money double-entry schema. Bank's immutable type stays Bank/asset; a historical negative opening is one negative opening entry with explicit identity, dates and amount, never a new Expense, Income or second charge. Zero emits no event; positive remains a positive opening. A negative Bank net position contributes its positive magnitude to Liabilities, not negative Assets, in the currency-separated account overview. Net Worth stays signed and exact. Example: Bank -500 INR => Assets 0, Liabilities 500, Total -500, Income 0, Expense 0. Positive Bank balances remain Assets. Do not generalize this display exception to unapproved account signs or activate Bank persistence.

The structural `planAccountOpening` and history reader enforce type, signs and technical invariants, including signed Bank opening, without imposing a new product cap on legacy facts. `planNewAccountOpening` additionally enforces current new-opening magnitude. Existing transfer/reversal/overdraft guards remain unchanged. The pure plan is not an authoritative storage command.

## 5. Storage compatibility and fail-closed behavior

Current new Cash create and new journal stage must check the shared strict raw amount policy inside the serialized admission boundary after receipt lookup / exact existing slot matching. New repository writes and stages use the new-opening planner. A verified historical prepared slot continues to use the structural planner on explicit recovery; do not invalidate it because a new cap exists. Exact committed replay returns its prior result; a conflicting key still conflicts. Historical records, receipt payload version, journal version, schema, existing balances, names and history stay unchanged. Preserve aggregate technical overflow and unknown/corrupt recovery guards. No automatic acknowledgment, migration, deletion, reset or rewriting.

## 6. Acceptance and remaining gates

- All current currencies: 9,999,999.99 accepted, 10,000,000.00 and excess scale rejected; exact seven whole digits, leading-zero, malformed/paste, partial edit, unsupported-currency and blank/zero tests.
- Cash/Wallet negative opening rejects; Bank +/-P accepted in pure new plan, outside bounds rejected. Signed Bank history has no Income/Expense and contributes debt to overview. Technical overflow/legacy plans remain tested.
- All monetary draft fields and stale callback guards; invalid input visible with no partial/truncated write, Cash Save blocked until correction; no input cap inferred from display decimal override.
- SQLite new Cash write/stage rejects outside cap atomically; verified old over-limit receipts and prepared/committed journal can replay/recover exactly, including reopen. Existing no-write and recovery checks remain.
- Locked theme/domain/data/preview/fixture tests and mobile bundles; physical iOS/Android typing/paste/minus/spacing checks pending. No real financial data.
- Non-Cash persistence, movement/overdraft, special-account finance, production security, independent review and integrity gates remain open. Project #3 PENDING_SYNC. Draft only, no merge/bypass.

See [Finance Domain](FINANCE-DOMAIN.md), [Account Persistence](ACCOUNT-PERSISTENCE.md), [Recovery](ACCOUNT-STORAGE-RECOVERY.md) and [active task](../../.ai/tasks/2026-12-07-account-persistence.md).
