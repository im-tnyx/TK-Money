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

export type AccountBalanceRow = Readonly<{ account: Account; balance: Money }>;
type Formatter = (money: Money) => string;
export type BalanceTone = 'positive' | 'negative' | 'zero';
export type DisplayBalance = Readonly<{ amount: string; tone: BalanceTone }>;
export type CreditCardColumns = Readonly<{ payable: DisplayBalance; outstanding: DisplayBalance }>;
export type AccountAmount = DisplayBalance & Readonly<{ currency: PostingCurrency; creditColumns?: CreditCardColumns }>;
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

/** Read projection only. Callers supply already-valued rows, not raw special-account metadata.
 * A liability is a negative signed balance here; a negative asset or positive liability is
 * not silently reclassified. Only the signed total remains available for that currency.
 */
export function buildAccountOverview(input: readonly AccountBalanceRow[], mainCurrency: PostingCurrency, format: Formatter): AccountOverview {
  const seen = new Set<string>();
  const active = input.flatMap(row => {
    const account = validateAccount(row.account);
    const balance = validateMoney(row.balance);
    if (seen.has(account.id) || account.currency !== balance.currency) throw new Error('Invalid account overview row');
    seen.add(account.id);
    return account.status === 'active' ? [{ account, balance }] : [];
  });
  const currencies = Object.keys(POSTING_CURRENCIES) as PostingCurrency[];
  const present = currencies.filter(currency => active.some(row => row.balance.currency === currency));
  if (!present.length) present.push(createMoney(mainCurrency, 0).currency);
  const summaries = present.map(currency => {
    const rows = active.filter(row => row.balance.currency === currency);
    const signedTotal = sumMoney(currency, rows.map(row => row.balance));
    const total = format(signedTotal);
    const totalTone = toneOf(signedTotal);
    const assets = rows.filter(row => accountClassification(row.account.type) === 'asset').map(row => row.balance);
    const debts = rows.filter(row => accountClassification(row.account.type) === 'liability').map(row => row.balance);
    if (assets.some(money => money.minorUnits < 0) || debts.some(money => money.minorUnits > 0)) {
      return { currency, assets: null, liabilities: null, netWorth: null, total, totalTone };
    }
    const asset = sumMoney(currency, assets);
    const liability = sumMoney(currency, debts.map(money => createMoney(currency, -money.minorUnits)));
    return { currency, assets: format(asset), liabilities: format(liability), netWorth: format(subtractMoney(asset, liability)), total, totalTone };
  });
  const grouped = groups.flatMap(([id, label]) => {
    const rows = active.filter(row => row.account.type === id);
    if (!rows.length) return [];
    const totals = currencies.flatMap(currency => {
      const amounts = rows.filter(row => row.balance.currency === currency).map(row => row.balance);
      if (!amounts.length) return [];
      const total = sumMoney(currency, amounts);
      return [{ currency, amount: format(total), tone: toneOf(total) }];
    });
    return [{ id, label, totals, rows: rows.map(({ account, balance }) => ({ id: account.id, name: account.name, currency: balance.currency, amount: format(balance), tone: toneOf(balance) })) }];
  });
  return { summaries, groups: grouped };
}
