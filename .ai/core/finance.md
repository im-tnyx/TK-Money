# Finance rules

These requirements apply when implementing the planned ledger, budgets, reports, and loan calculations.

## Money and currency

- Represent monetary amounts as integer minor units paired with a currency. Validate the supported range at storage and calculation boundaries. JavaScript `number` arithmetic must stay in the safe integer range when used for minor units.
- Define currency precision in the finance contract. Keep calculations exact until their documented rounding boundary. Reject unsupported mixed-currency operations and keep cross-currency totals separate until conversion rules are approved.

The [future transaction FX policy](../../docs/architecture/CURRENCY-PREFERENCES.md#future-transaction-fx-policy-owner-approved-direction-not-implemented) records the owner's automatic, on-demand rate-update requirement for saved Sub Currency Income/Expense. It is design direction only: the current display reference adapter is not a financial conversion engine. The mixed-currency restriction above remains in force until the dedicated conversion, rounding, offline recovery and posting contract is approved and implemented.

The [account amount policy v1](../../docs/architecture/ACCOUNT-AMOUNT-POLICY.md) governs new account monetary inputs and basic-account opening admission. Separate new-write product caps from technical arithmetic limits and exact legacy recovery; a signed Bank opening is an existing position, never new expense or authority to initiate overdraft.

## Ledger

- Keep posted entries immutable. Correct mistakes through explicit reversals or adjustments that retain the original record.
- Derive account balances from posted entries. Persist both sides of a same-currency transfer atomically, with equal and opposite amounts. Exclude transfers from income and expense totals.

## Loans and EMI

- Define the rate representation, payment interval, rounding point and mode, and final payment rule before implementing a schedule. Identical inputs must produce identical schedules.
- Keep principal, interest, and remaining balance traceable for each installment. Treat prepayment estimates as simulations. Require explicit user confirmation for any automation that writes financial records.
- Test the rules with known inputs, including currency precision, transfer atomicity, final-installment rounding, and prepayments. Add focused regression coverage when financial behavior changes.
