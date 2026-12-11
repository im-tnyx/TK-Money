import { validateAccount, type Account } from '../accounts/account';
import { createMoney, type Money } from '../money/money';
import { sumMoney } from '../money/arithmetic';
import { POSTING_CURRENCIES, type PostingCurrency } from '../money/currency';
import { projectLedgerBalances, type BalanceProjection } from './balance';
import { validateLedgerEvent, type LedgerEvent } from './ledger-validation';
import { validateOperationKey } from './operation-key';
import { requireFields } from './record-validation';

export type CardOpeningEvidence = Readonly<{
  account: Account; operationKey: string; opening: LedgerEvent | null;
}>;

function cardOpening(event: LedgerEvent): void {
  if (event.header.kind !== 'opening' || event.entries.length !== 1 || event.entries[0].money.minorUnits >= 0) {
    throw new Error('Only negative historical Credit Card openings are supported');
  }
}

function decodeEvent(input: unknown, accounts: readonly Account[]): LedgerEvent {
  const record = requireFields(input, ['header', 'entries']);
  return validateLedgerEvent(record.header, record.entries, accounts);
}

/** Isolated structural C5c candidate. Validates the complete supplied mixed
 * snapshot, with explicit supplied creation evidence for every card, including
 * zero-debt cards. It does NOT decode persisted receipts, prove authoritative
 * completeness or admit writes. V1–V5 basic validators remain unchanged. */
export function projectCardOpeningHistory(accountsInput: unknown, eventsInput: unknown, evidenceInput: unknown): BalanceProjection {
  return projectOpeningHistory(accountsInput, eventsInput, evidenceInput, false);
}

/** V9-only structural projection. Loan and Card require exact opening
 * evidence; older projection callers cannot opt in implicitly. */
export function projectLoanOpeningHistory(accountsInput: unknown, eventsInput: unknown, evidenceInput: unknown): BalanceProjection {
  return projectOpeningHistory(accountsInput, eventsInput, evidenceInput, true);
}

/** Explicit V10-only projection. Investment is a recorded asset opening,
 * not a basic posting lane or an inferred market valuation. */
export function projectInvestmentOpeningHistory(accountsInput: unknown, eventsInput: unknown, evidenceInput: unknown): BalanceProjection {
  return projectOpeningHistory(accountsInput, eventsInput, evidenceInput, true, true);
}

function verifiedOpening(event: LedgerEvent, account: Account): void {
  if (account.type !== 'investment') { cardOpening(event); return; }
  if (event.header.kind !== 'opening' || event.entries.length !== 1 || event.entries[0].money.minorUnits <= 0) {
    throw new Error('Only positive historical Investment openings are supported');
  }
}

function projectOpeningHistory(accountsInput: unknown, eventsInput: unknown, evidenceInput: unknown,
    includeLoans: boolean, includeInvestments = false): BalanceProjection {
  if (!Array.isArray(accountsInput) || !Array.isArray(eventsInput) || !Array.isArray(evidenceInput)) {
    throw new TypeError('Invalid mixed opening history');
  }
  const accounts: Account[] = [];
  const byId = new Map<string, Account>();
  const cards = new Map<string, Account>();
  const basic: Account[] = [];
  for (const input of accountsInput) {
    const account = validateAccount(input);
    if (byId.has(account.id)) throw new Error('Duplicate account identity');
    byId.set(account.id, account);
    accounts.push(account);
    if (account.type === 'credit-card' || (includeLoans && account.type === 'loan') ||
        (includeInvestments && account.type === 'investment')) {
      if (account.status !== 'active') throw new Error(account.type === 'investment' ? 'Investment lifecycle is not supported' :
        account.type === 'loan' ? 'Loan lifecycle is not supported' : 'Credit Card lifecycle is not supported');
      cards.set(account.id, account);
    } else {
      if (account.type !== 'cash' && account.type !== 'bank' && account.type !== 'wallet') {
        throw new Error('Unsupported mixed account type');
      }
      basic.push(account);
    }
  }
  const eventIds = new Set<string>();
  const entryIds = new Set<string>();
  const keys = new Set<string>();
  const cardEvents = new Map<string, LedgerEvent>();
  const basicEvents: LedgerEvent[] = [];
  for (const input of eventsInput) {
    const event = decodeEvent(input, accounts);
    if (eventIds.has(event.header.id) || keys.has(event.header.operationKey)) throw new Error('Duplicate event identity or key');
    eventIds.add(event.header.id);
    keys.add(event.header.operationKey);
    for (const entry of event.entries) {
      if (entryIds.has(entry.id)) throw new Error('Duplicate entry identity');
      entryIds.add(entry.id);
    }
    if (event.entries.some(entry => cards.has(entry.accountId))) {
      const owner = event.entries.find(entry => cards.has(entry.accountId))!;
      verifiedOpening(event, cards.get(owner.accountId)!);
      const id = event.entries[0].accountId;
      if (cardEvents.has(id)) throw new Error('Duplicate Credit Card opening');
      cardEvents.set(id, event);
    } else {
      basicEvents.push(event);
    }
  }
  const seenEvidence = new Set<string>();
  const cardBalances = new Map<string, Money>();
  for (const input of evidenceInput) {
    const raw = requireFields(input, ['account', 'operationKey', 'opening']);
    const account = validateAccount(raw.account);
    const known = cards.get(account.id);
    if (!known || JSON.stringify(known) !== JSON.stringify(account) || seenEvidence.has(account.id)) {
      throw new Error('Credit Card creation evidence mismatch');
    }
    seenEvidence.add(account.id);
    const key = validateOperationKey(raw.operationKey);
    if (keys.has(key)) throw new Error('Duplicate creation or ledger operation key');
    keys.add(key);
    const stored = cardEvents.get(account.id);
    if (raw.opening === null) {
      if (stored) throw new Error('Zero opening evidence conflicts with history');
      cardBalances.set(account.id, createMoney(account.currency, 0));
    } else {
      const expected = decodeEvent(raw.opening, [account]);
      verifiedOpening(expected, account);
      if (!stored || JSON.stringify(expected) !== JSON.stringify(stored)) throw new Error('Credit Card opening evidence mismatch');
      cardBalances.set(account.id, stored.entries[0].money);
    }
  }
  if (seenEvidence.size !== cards.size) throw new Error('Missing Credit Card creation evidence');

  // Reuse all existing basic history/reversal/flow rules. No card event is ever
  // handed to the basic planner, and no cross-lane event has been filtered away.
  const base = projectLedgerBalances(basic, basicEvents);
  const balances = new Map(base.accounts.map(item => [item.accountId, item.balance]));
  for (const [id, money] of cardBalances) balances.set(id, money);
  const projectedAccounts = accounts.map(account => {
    const balance = balances.get(account.id);
    if (!balance) throw new Error('Missing projected balance');
    return Object.freeze({ accountId: account.id, balance });
  });
  const currencies = (Object.keys(POSTING_CURRENCIES) as PostingCurrency[]).flatMap(currency => {
    if (!accounts.some(account => account.currency === currency)) return [];
    const prior = base.currencies.find(item => item.currency === currency);
    const zero = createMoney(currency, 0);
    // Also validate the combined supported opening-liability subtotal; do not let
    // unrelated assets conceal an unrepresentable aggregate of liabilities.
    const cardTotal = sumMoney(currency, [...cardBalances.values()].filter(money => money.currency === currency && money.minorUnits <= 0));
    const investmentTotal = sumMoney(currency, [...cardBalances.values()].filter(money => money.currency === currency && money.minorUnits > 0));
    if (includeInvestments) {
      // Check signed position subtotals independently: a large debt must
      // not mask an unsafe asset subtotal (or the reverse).
      const positions = projectedAccounts.map(row => row.balance).filter(money => money.currency === currency);
      sumMoney(currency, positions.filter(money => money.minorUnits > 0));
      sumMoney(currency, positions.filter(money => money.minorUnits < 0));
    }
    return [Object.freeze({ currency, balance: sumMoney(currency, [prior?.balance ?? zero, cardTotal, investmentTotal]),
      income: prior?.income ?? zero, expense: prior?.expense ?? zero })];
  });
  return Object.freeze({ accounts: Object.freeze(projectedAccounts), currencies: Object.freeze(currencies) });
}
