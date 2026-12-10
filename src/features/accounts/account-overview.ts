import { projectCreditCardDebt } from '../../domain/accounts/credit-card/create-command';
import { projectInvestmentReadTerms, type InvestmentReadTerms } from '../../domain/accounts/investment/read-terms';
import { projectLoanReadTerms, type LoanReadTerms } from '../../domain/accounts/loan/read-terms';
import { validateAccount, type Account } from '../../domain/accounts/account';
import { accountClassification, type AccountType } from '../../domain/accounts/account-type';
import { sumMoney, subtractMoney } from '../../domain/money/arithmetic';
import { POSTING_CURRENCIES, postingPrecision, type PostingCurrency } from '../../domain/money/currency';
import { createMoney, validateMoney, type Money } from '../../domain/money/money';
import { currencyInfo } from '../../shared/currency/currency-catalog';
import { resolveNumberGrouping, subCurrencyDisplay, type CurrencyPreferences, type DecimalDigits } from '../../shared/currency/currency-preference';

const groups = [
  ['cash', 'Cash'], ['bank', 'Bank Account'], ['wallet', 'Wallet'],
  ['credit-card', 'Credit Card'], ['loan', 'Loan'], ['investment', 'Investment'],
] as const satisfies readonly (readonly [AccountType, string])[];

export type AccountBalanceRow = Readonly<{ account: Account; balance: Money;
  cardDebt?: ReturnType<typeof projectCreditCardDebt>; loanTerms?: LoanReadTerms; investmentTerms?: InvestmentReadTerms }>;
type Formatter = (money: Money) => string;
export type BalanceTone = 'positive' | 'negative' | 'zero';
export type DisplayBalance = Readonly<{ amount: string; tone: BalanceTone }>;
export type CreditCardColumns = Readonly<{ payable: DisplayBalance | null; outstanding: DisplayBalance }>;
export type AccountAmount = DisplayBalance & Readonly<{ currency: PostingCurrency; creditColumns?: CreditCardColumns; loanOutstanding?: DisplayBalance; investmentRecorded?: true }>;
function toneOf(money: Money): BalanceTone {
  return money.minorUnits > 0 ? 'positive' : money.minorUnits < 0 ? 'negative' : 'zero';
}
export type AccountOverview = Readonly<{
  summaries: readonly Readonly<{ currency: PostingCurrency; assets: string | null; liabilities: string | null; netWorth: string | null; total: string; totalTone: BalanceTone }>[];
  groups: readonly Readonly<{ id: AccountType; label: string; totals: readonly AccountAmount[];
    rows: readonly (AccountAmount & Readonly<{ id: string; name: string }>)[] }>[];
}>;

type AccountAmountDisplay = Readonly<{ grouping: 'indian' | 'international' | 'none'; position: 'front' | 'end' | 'none'; symbol: string }>;

/** Display-only half-expand rounding, matching the currency settings preview.
 * Scale integer minor units without converting the full amount to a floating-point value.
 */
function formatAccountDisplayAmount(money: Money, display: AccountAmountDisplay, decimalDigits: DecimalDigits): string {
  const precision = postingPrecision(money.currency);
  const shownPrecision = decimalDigits === 'currency' ? precision : decimalDigits;
  const shift = shownPrecision - precision;
  const scale = 10n ** BigInt(Math.abs(shift));
  const absolute = BigInt(Math.abs(money.minorUnits));
  const shown = shift < 0 ? (absolute + scale / 2n) / scale : absolute * scale;
  const digits = shown.toString().padStart(shownPrecision + 1, '0');
  const whole = shownPrecision ? digits.slice(0, -shownPrecision) : digits;
  const fraction = shownPrecision ? '.' + digits.slice(-shownPrecision) : '';
  const grouped = display.grouping === 'none' ? whole : new Intl.NumberFormat(display.grouping === 'indian' ? 'en-IN' : 'en-US', { maximumFractionDigits: 0 }).format(Number(whole));
  const magnitude = grouped + fraction;
  const amount = display.position === 'front' ? display.symbol + magnitude : display.position === 'end' ? magnitude + ' ' + display.symbol : magnitude;
  const identity = display.position === 'none' || !display.symbol ? money.currency + ' ' : '';
  return identity + (money.minorUnits < 0 ? '-' : '') + amount;
}

/** Preserve every minor unit when an exact display is required, independent of settings. */
export function formatExactAccountAmount(value: Money, display: AccountAmountDisplay): string {
  return formatAccountDisplayAmount(validateMoney(value), display, 'currency');
}

/** Account read surfaces share the selected currency's current display settings. */
export function formatAccountAmount(value: Money, preferences: CurrencyPreferences): string {
  const money = validateMoney(value);
  const display = money.currency === preferences.mainCode ? preferences.mainDisplay : subCurrencyDisplay(preferences, money.currency);
  return formatAccountDisplayAmount(money, {
    position: display.position, grouping: resolveNumberGrouping(money.currency, display.grouping),
    symbol: currencyInfo(money.currency).symbol,
  }, display.decimalDigits);
}

/** Read projection only. A negative Bank position contributes its magnitude to liabilities
 * without changing the immutable Bank type. Other unexpected signs retain the fail-closed
 * classification behavior until their separate policies are implemented.
 */
export function buildAccountOverview(input: readonly AccountBalanceRow[], mainCurrency: PostingCurrency, format: Formatter): AccountOverview {
  const seen = new Set<string>();
  const active = input.flatMap(row => {
    const account = validateAccount(row.account);
    const balance = validateMoney(row.balance);
    if (seen.has(account.id) || account.currency !== balance.currency) throw new Error('Invalid account overview row');
    seen.add(account.id);
    // Only the verified Card debt contract supplies saved list columns.
    // A plain signed balance (including the sample fixture) is not evidence.
    let cardDebt: AccountBalanceRow['cardDebt'];
    if (row.cardDebt !== undefined) {
      if (account.type !== 'credit-card') throw new Error('Unexpected Card evidence');
      const expected = projectCreditCardDebt(balance);
      if (JSON.stringify(row.cardDebt) !== JSON.stringify(expected)) throw new Error('Card debt does not reconcile');
      cardDebt = expected;
    }
    const loanOutstanding = row.loanTerms === undefined ? undefined : projectLoanReadTerms(account, balance, row.loanTerms).outstanding;
    const investment = row.investmentTerms === undefined ? undefined : projectInvestmentReadTerms(account, balance, row.investmentTerms);
    return account.status === 'active' ? [{ account, balance, cardDebt, loanOutstanding, investment }] : [];
  });
  const loans = active.filter(row => row.account.type === 'loan');
  if (loans.some(row => row.loanOutstanding !== undefined) && loans.some(row => row.loanOutstanding === undefined)) {
    throw new Error('Incomplete Loan group evidence');
  }
  const investments = active.filter(row => row.account.type === 'investment');
  if (investments.some(row => row.investment !== undefined) && investments.some(row => row.investment === undefined)) {
    throw new Error('Incomplete Investment group evidence');
  }
  const currencies = Object.keys(POSTING_CURRENCIES) as PostingCurrency[];
  const present = currencies.filter(currency => active.some(row => row.balance.currency === currency));
  if (!present.length) present.push(createMoney(mainCurrency, 0).currency);
  const summaries = present.map(currency => {
    const rows = active.filter(row => row.balance.currency === currency);
    const signedTotal = sumMoney(currency, rows.map(row => row.balance));
    const total = format(signedTotal);
    const totalTone = toneOf(signedTotal);
    const isDebtPosition = (row: AccountBalanceRow) => accountClassification(row.account.type) === 'liability' ||
      (row.account.type === 'bank' && row.balance.minorUnits < 0);
    const assets = rows.filter(row => !isDebtPosition(row)).map(row => row.balance);
    const debts = rows.filter(isDebtPosition).map(row => row.balance);
    if (assets.some(money => money.minorUnits < 0) || debts.some(money => money.minorUnits > 0)) {
      return { currency, assets: null, liabilities: null, netWorth: null, total, totalTone };
    }
    const asset = sumMoney(currency, assets);
    const liability = sumMoney(currency, debts.map(money => createMoney(currency, -money.minorUnits)));
    return { currency, assets: format(asset), liabilities: format(liability), netWorth: format(subtractMoney(asset, liability)), total, totalTone };
  });
  function creditColumns(rows: readonly AccountBalanceRow[], currency: PostingCurrency): CreditCardColumns | undefined {
    if (!rows.some(row => row.cardDebt !== undefined)) return undefined;
    if (!rows.every(row => row.account.type === 'credit-card' && row.cardDebt !== undefined)) {
      throw new Error('Incomplete Card group evidence');
    }
    const outstanding = sumMoney(currency, rows.map(row => row.cardDebt!.outstanding));
    return { payable: null, outstanding: { amount: format(outstanding), tone: outstanding.minorUnits === 0 ? 'zero' : 'negative' } };
  }
  function recordedPrincipal(rows: readonly { loanOutstanding?: Money }[], currency: PostingCurrency): DisplayBalance | undefined {
    if (!rows.some(row => row.loanOutstanding !== undefined)) return undefined;
    const outstanding = sumMoney(currency, rows.map(row => {
      if (row.loanOutstanding === undefined) throw new Error('Incomplete Loan principal evidence');
      return row.loanOutstanding;
    }));
    return { amount: format(outstanding), tone: outstanding.minorUnits === 0 ? 'zero' : 'negative' };
  }
  const grouped = groups.flatMap(([id, label]) => {
    const rows = active.filter(row => row.account.type === id);
    if (!rows.length) return [];
    const totals = currencies.flatMap(currency => {
      const matching = rows.filter(row => row.balance.currency === currency);
      if (!matching.length) return [];
      const total = sumMoney(currency, matching.map(row => row.balance));
      const columns = id === 'credit-card' ? creditColumns(matching, currency) : undefined;
      const loanOutstanding = id === 'loan' ? recordedPrincipal(matching, currency) : undefined;
      return [{ currency, amount: format(total), tone: toneOf(total), ...(columns ? { creditColumns: columns } : {}),
        ...(loanOutstanding ? { loanOutstanding } : {}),
        ...(id === 'investment' && matching.every(row => row.investment !== undefined) ? { investmentRecorded: true as const } : {}) }];
    });
    return [{ id, label, totals, rows: rows.map(row => {
      const { account, balance } = row;
      const columns = id === 'credit-card' ? creditColumns([row], balance.currency) : undefined;
      const loanOutstanding = id === 'loan' ? recordedPrincipal([row], balance.currency) : undefined;
      return { id: account.id, name: account.name, currency: balance.currency, amount: format(balance),
        tone: toneOf(balance), ...(columns ? { creditColumns: columns } : {}), ...(loanOutstanding ? { loanOutstanding } : {}),
        ...(row.investment ? { investmentRecorded: true as const } : {}) };
    }) }];
  });
  return { summaries, groups: grouped };
}
