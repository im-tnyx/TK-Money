<h1 align="center">TK Money</h1>

<p align="center"><strong>Offline-first personal finance for Android and iOS</strong></p>

<p align="center">
  <img src="https://img.shields.io/badge/React%20Native-20232A?style=flat-square&amp;logo=react&amp;logoColor=61DAFB" alt="React Native">
  <img src="https://img.shields.io/badge/Expo%20Go-000020?style=flat-square&amp;logo=expo&amp;logoColor=white" alt="Expo Go">
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&amp;logo=typescript&amp;logoColor=white" alt="TypeScript">
</p>

<p align="center">
  <a href="#project-vision">Vision</a> ·
  <a href="#feature-highlights">Features</a> ·
  <a href="#architecture-overview">Architecture</a> ·
  <a href="#development-roadmap">Roadmap</a> ·
  <a href="#expo-go-development">Expo Go</a>
</p>

> [!NOTE]
> **Project status · Planning.** The Expo app scaffold is the first milestone. The features and architecture below describe the intended app.

## Project vision

TK Money will bring account balances, daily spending, and loan commitments into one app. You’ll be able to trace an account balance back to its transactions, see how much of a monthly budget remains, and estimate how an extra loan payment could affect interest and the payoff date.

Financial records will live on the device so everyday workflows work without an internet connection or a sign-in.

## Feature highlights

| Area | Planned workflow |
| :--- | :--- |
| **Accounts** | View balances and activity across cash, bank, and other accounts. |
| **Transactions** | Record income and expenses, move money between accounts, and review transaction history. |
| **Categories & budgets** | Group transactions, set monthly spending limits, and see the amount remaining. |
| **Loans & EMIs** | See installment schedules, split payments into principal and interest, and estimate the effect of prepayments. |
| **Reports** | Review spending by category and compare income, expenses, and cash flow over time. |

## Architecture overview

| Layer | Responsibility |
| :--- | :--- |
| **App** | React Native screens and navigation shared across Android and iOS. |
| **Finance** | TypeScript rules for ledger entries, balances, budget totals, and loan schedules. |
| **Data** | On-device storage for accounts, transactions, budgets, and loan records. |

- **Ledger-first balances.** Derive balances from recorded entries. Save both sides of a transfer together and keep transfers out of income and expense totals.
- **Consistent calculations.** Define currency precision and rounding rules in the finance layer. Test loan schedules and payoff estimates with known inputs.
- **Expo Go compatibility.** Choose dependencies supported by the project’s Expo SDK and verify core flows on Android and iOS.

## Development roadmap

| Milestone | Scope | Status |
| :--- | :--- | :--- |
| **01 · Expo foundation** | Scaffold the TypeScript app and verify that it opens in Expo Go on both platforms. | Next |
| **02 · Core ledger** | Add local storage, accounts, transaction entry, transfers, and history. | Planned |
| **03 · Spending insights** | Add categories, monthly budgets, spending breakdowns, and cash-flow reports. | Planned |
| **04 · Loan planning** | Add EMI schedules, principal and interest tracking, and prepayment estimates. | Planned |

## Expo Go development

Android and iOS are the initial targets. The Expo foundation milestone will define the supported Node and Expo SDK versions, add the install and startup commands, and document the checks for opening the app on a device. The project is currently at the README stage.
