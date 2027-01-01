import { paymentReminderSessionVersion } from '../sqlite/payment-reminder-session';
import { planAccountOpening } from '../../domain/ledger/opening';
import type { CashCreatePlanInput } from '../../domain/accounts/cash/create-command';
import { validateAccount } from '../../domain/accounts/account';
import { projectCardOpeningHistory, projectLoanOpeningHistory, projectInvestmentOpeningHistory, type CardOpeningEvidence } from '../../domain/ledger/card-opening-history';
import { validateLedgerEvent } from '../../domain/ledger/ledger-validation';
import type { CreditCardCreateSnapshot } from '../../domain/accounts/credit-card/create-codec';
import { validateAccountId } from '../../domain/accounts/account-validation';
import { BANK_CREATE_PAYLOAD_VERSION, verifyBankCreateEvidence, type BankCreateSnapshot } from '../../domain/accounts/bank/create-codec';
import { projectLedgerBalances } from '../../domain/ledger/balance';
import { validateOperationKey } from '../../domain/ledger/operation-key';
import type { ReadSession } from '../sqlite/database';
import { loadBasicHistory, loadLedgerRecordCandidates } from './basic-history';
import { loadVerifiedCardCreationEvidence } from './credit-card-storage-evidence';
import { loadVerifiedOutstandingCardCreationEvidence } from './outstanding-card-storage-evidence';
import { loadVerifiedWalletCreationEvidence } from './wallet-storage-evidence';
import { loadVerifiedLoanCreationEvidence } from './loan-storage-evidence';
import { loadVerifiedInvestmentCreationEvidence } from './investment-storage-evidence';
import type { BasicInvestmentCreateSnapshot } from '../../domain/accounts/investment/create-codec';
import type { BasicLoanCreateSnapshot } from '../../domain/accounts/loan/create-codec';
import type { WalletCreateSnapshot } from '../../domain/accounts/wallet/create-codec';
import type { CreditCardOutstandingCreateSnapshot } from '../../domain/accounts/credit-card/outstanding-create-codec';
import { verifyCashReceipt, type AccountCreateReceipt } from './cash-storage-evidence';
import { replayBankLifecycle, type BankLifecycleOperationRow, type BankLifecycleReceipt } from './bank-lifecycle-replay';
import type { BankLifecycleSnapshot } from '../../domain/accounts/bank/lifecycle-command';

type BankEvidenceRow = { operation_key: string; command_json: string };
type ModeRow = { mode_id: string; account_id: string; owner_type: string; kind: string; nickname: string; position: number };

export function requireSharedEvidence(condition: unknown): asserts condition {
  if (!condition) throw new Error('Shared account evidence inconsistent');
}

/** V3 and pristine V4 require exact creation metadata. The isolated replay path
 * additionally verifies every lifecycle receipt before accepting changed metadata. */
async function loadDecodedMixedHistory(session: ReadSession) {
  const candidates = await loadLedgerRecordCandidates(session);
  const accounts = Object.freeze(candidates.accounts.map(validateAccount));
  const events = Object.freeze(candidates.events.map(event => validateLedgerEvent(event.header, event.entries, accounts)));
  return Object.freeze({ accounts, events });
}

async function loadVerifiedCreationHistory(session: ReadSession, version: 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10,
    replayLifecycle = false, includeCards = false, physicalSchemaVersion: number = version) {
  requireSharedEvidence(!includeCards || (version >= 6 && replayLifecycle));
  requireSharedEvidence(version < 7 || includeCards);
  requireSharedEvidence(!replayLifecycle || version >= 4);
  requireSharedEvidence((await session.first<{ user_version: number }>('PRAGMA user_version', []))?.user_version === physicalSchemaVersion);
  requireSharedEvidence((await session.first<{ foreign_keys: number }>('PRAGMA foreign_keys', []))?.foreign_keys === 1);
  requireSharedEvidence(await session.first('PRAGMA foreign_key_check', []) === null);
  const history = includeCards ? await loadDecodedMixedHistory(session) : await loadBasicHistory(session);
  const accounts = new Map(history.accounts.map(account => [account.id, account]));
  requireSharedEvidence(accounts.size === history.accounts.length);
  requireSharedEvidence(history.accounts.every(account => account.type === 'cash' || account.type === 'bank' ||
    (includeCards && account.type === 'credit-card') || (version >= 8 && account.type === 'wallet') ||
    (version >= 9 && account.type === 'loan') || (version === 10 && account.type === 'investment')));
  const receipts = await session.all<AccountCreateReceipt>('SELECT operation_key,payload_version,canonical_payload,result_account_id FROM account_create_operations', []);
  // V4 evidence is decoded before partitioning. The old verifier still sees
  // every legacy metadata/evidence row, so an overlap or orphan fails closed.
  const outstandingCardSnapshots = version >= 7 ? await loadVerifiedOutstandingCardCreationEvidence(session, history.accounts, receipts) :
    new Map<string, CreditCardOutstandingCreateSnapshot>();
  const cardSnapshots = includeCards ? await loadVerifiedCardCreationEvidence(session,
    history.accounts.filter(account => !outstandingCardSnapshots.has(account.id)),
    receipts.filter(receipt => !outstandingCardSnapshots.has(receipt.result_account_id))) :
    new Map<string, CreditCardCreateSnapshot>();
  const walletSnapshots = version >= 8 ? await loadVerifiedWalletCreationEvidence(session, history.accounts, history.events, receipts) :
    new Map<string, WalletCreateSnapshot>();
  const loanSnapshots = version >= 9 ? await loadVerifiedLoanCreationEvidence(session, history.accounts, history.events, receipts) :
    new Map<string, BasicLoanCreateSnapshot>();
  const investmentSnapshots = version === 10 ? await loadVerifiedInvestmentCreationEvidence(session, history.accounts, history.events, receipts) :
    new Map<string, BasicInvestmentCreateSnapshot>();
  // Full mixed-domain admission occurs before any account is used for receipt
  // or lifecycle replay. Every event/entry is checked, including cross-lane links.
  const projection = includeCards ? (version === 10 ? projectInvestmentOpeningHistory : version === 9 ? projectLoanOpeningHistory : projectCardOpeningHistory)(history.accounts, history.events,
    [...cardSnapshots.values(), ...outstandingCardSnapshots.values(), ...loanSnapshots.values(), ...investmentSnapshots.values()].map(({ plan }) => ({ account: plan.account, operationKey: plan.operationKey, opening: plan.opening }))) :
    projectLedgerBalances(history.accounts, history.events);
  const evidence = await session.all<BankEvidenceRow>('SELECT operation_key,command_json FROM bank_create_evidence', []);
  const modes = await session.all<ModeRow>('SELECT mode_id,account_id,owner_type,kind,nickname,position FROM bank_payment_modes ORDER BY account_id,position', []);
  requireSharedEvidence(receipts.length === accounts.size);
  const originals = new Map(evidence.map(row => [row.operation_key, row.command_json]));
  requireSharedEvidence(originals.size === evidence.length);
  const bankSnapshots = new Map<string, BankCreateSnapshot>();
  const seenAccounts = new Set<string>();
  const seenKeys = new Set<string>();
  const seenModes = new Set<string>();
  const eventKeys = new Set(history.events.map(event => event.header.operationKey));
  const reservedKeys = new Set([...eventKeys, ...receipts.map(row => row.operation_key)]);
  const operationRows = replayLifecycle ? await session.all<BankLifecycleOperationRow>(
    'SELECT operation_key,account_id,owner_type,sequence,payload_version,command_kind,command_json,expected_revision,result_revision,outcome FROM bank_lifecycle_operations ORDER BY account_id,sequence', []) : [];
  const lifecycleReceipts = new Map<string, BankLifecycleReceipt>();
  const lifecycleSnapshots = new Map<string, BankLifecycleSnapshot>();
  const modeOwners = new Map<string, string>();
  for (const row of receipts) {
    const account = accounts.get(validateAccountId(row.result_account_id));
    const key = validateOperationKey(row.operation_key);
    requireSharedEvidence(account && !seenAccounts.has(account.id) && !seenKeys.has(key) && !eventKeys.has(key));
    seenAccounts.add(account.id); seenKeys.add(key);
    if (account.status === 'archived') {
      requireSharedEvidence(projection.accounts.find(item => item.accountId === account.id)?.balance.minorUnits === 0);
    }
    if (account.type === 'cash') {
      requireSharedEvidence(!originals.has(key));
      verifyCashReceipt(history, account, row);
      continue;
    }
    if (account.type === 'credit-card') {
      requireSharedEvidence(includeCards && !originals.has(key) &&
        (cardSnapshots.get(account.id) ?? outstandingCardSnapshots.get(account.id))?.plan.operationKey === key);
      continue;
    }
    if (account.type === 'wallet') {
      requireSharedEvidence(version >= 8 && !originals.has(key) && walletSnapshots.get(account.id)?.plan.operationKey === key);
      continue;
    }
    if (account.type === 'loan') {
      requireSharedEvidence(version >= 9 && !originals.has(key) && loanSnapshots.get(account.id)?.plan.operationKey === key);
      continue;
    }
    if (account.type === 'investment') {
      requireSharedEvidence(version === 10 && !originals.has(key) && investmentSnapshots.get(account.id)?.plan.operationKey === key);
      continue;
    }
    requireSharedEvidence(account.type === 'bank' && row.payload_version === BANK_CREATE_PAYLOAD_VERSION && originals.has(key));
    const snapshot = verifyBankCreateEvidence(row.payload_version, row.canonical_payload, originals.get(key));
    const { command, plan } = snapshot;
    requireSharedEvidence(command.accountId === account.id && command.operationKey === key &&
      command.currency === account.currency);
    const openings = history.events.filter(event => event.header.kind === 'opening' && event.entries[0].accountId === account.id);
    if (command.opening === null) requireSharedEvidence(openings.length === 0);
    else {
      requireSharedEvidence(openings.length === 1);
      const event = openings[0]; const opening = command.opening; const entry = event.entries[0];
      requireSharedEvidence(event.header.id === opening.eventId && event.header.operationKey === opening.operationKey &&
        event.header.effectiveDate === command.effectiveDate && event.header.recordedAt === opening.recordedAt &&
        entry.id === opening.entryId && entry.money.currency === command.currency && entry.money.minorUnits === plan.amount.minorUnits);
    }
    let expectedAccount = plan.account;
    let expectedModes = command.paymentModes;
    if (replayLifecycle) {
      // No later Bank postings are admitted by this isolated C3f3 contract.
      requireSharedEvidence(history.events.every(event => event.header.kind === 'opening' ||
        event.entries.every(entry => entry.accountId !== account.id)));
      const balance = projection.accounts.find(item => item.accountId === account.id)?.balance;
      requireSharedEvidence(balance);
      const reconstructed = replayBankLifecycle(snapshot, balance, operationRows.filter(item => item.account_id === account.id),
        reservedKeys, modeOwners, lifecycleReceipts);
      lifecycleSnapshots.set(account.id, reconstructed);
      expectedAccount = reconstructed.account;
      expectedModes = reconstructed.paymentModes;
    }
    requireSharedEvidence(account.name === expectedAccount.name && account.status === expectedAccount.status);
    const ownedModes = modes.filter(mode => mode.account_id === account.id);
    requireSharedEvidence(ownedModes.length === expectedModes.length);
    expectedModes.forEach((mode, position) => {
      const stored = ownedModes[position];
      requireSharedEvidence(stored.mode_id === mode.id && stored.owner_type === 'bank' && stored.position === position &&
        stored.kind === mode.kind && stored.nickname === mode.name && !seenModes.has(mode.id));
      seenModes.add(mode.id);
    });
    bankSnapshots.set(account.id, snapshot);
  }
  requireSharedEvidence(seenAccounts.size === accounts.size && bankSnapshots.size === evidence.length && seenModes.size === modes.length);
  if (replayLifecycle) {
    requireSharedEvidence(lifecycleReceipts.size === operationRows.length);
    const identities = await session.all<{ mode_id: string; account_id: string; owner_type: string }>(
      'SELECT mode_id,account_id,owner_type FROM bank_mode_identities', []);
    requireSharedEvidence(identities.length === modeOwners.size && identities.every(row =>
      row.owner_type === 'bank' && modeOwners.get(row.mode_id) === row.account_id));
  }
  return { history, projection, receipts, bankSnapshots, cardSnapshots, outstandingCardSnapshots, walletSnapshots, loanSnapshots, investmentSnapshots, modeIds: seenModes,
    lifecycleSnapshots, lifecycleReceipts, reservedKeys, modeOwners };
}
/** Preserve the exact older result shape and Card v3 typing. */
async function loadLegacyVerifiedCreationHistory(session: ReadSession, version: 3 | 4 | 5 | 6,
    replayLifecycle = false, includeCards = false) {
  const { outstandingCardSnapshots: _unused, walletSnapshots: _wallets, loanSnapshots: _loans, investmentSnapshots: _investments, ...verified } = await loadVerifiedCreationHistory(session, version, replayLifecycle, includeCards);
  return verified;
}

/** Existing shared runtime still admits V3 only. */
export function loadVerifiedSharedHistory(session: ReadSession) {
  return loadLegacyVerifiedCreationHistory(session, 3);
}

/** Read-only pre-activation V4 verification, not a lifecycle receipt decoder.
 * A nonempty operation log or changed creation metadata fails closed until the
 * next slice can independently reconstruct and verify the lifecycle history. */
export async function verifyPristineBankLifecycleHistory(session: ReadSession): Promise<void> {
  await loadVerifiedCreationHistory(session, 4);
  requireSharedEvidence(await session.first('SELECT 1 FROM pending_account_create LIMIT 1', []) === null);
  requireSharedEvidence(await session.first('SELECT 1 FROM bank_lifecycle_operations LIMIT 1', []) === null);
  type Identity = { mode_id: string; account_id: string; owner_type: string };
  const stored = await session.all<Identity>('SELECT mode_id,account_id,owner_type FROM bank_mode_identities ORDER BY mode_id', []);
  const live = await session.all<Identity>('SELECT mode_id,account_id,owner_type FROM bank_payment_modes ORDER BY mode_id', []);
  requireSharedEvidence(stored.length === live.length);
  for (let i = 0; i < live.length; i++) {
    requireSharedEvidence(stored[i].mode_id === live[i].mode_id && stored[i].account_id === live[i].account_id &&
      stored[i].owner_type === live[i].owner_type);
  }
}

/** Trusted V4 history verifier for the shared dispatcher and Bank creation
 * writer. It verifies creation/lifecycle/identity evidence, not the pending
 * slot; callers must also check that slot in the same serialized transaction. */
export function loadVerifiedV4SharedHistory(session: ReadSession) {
  return loadLegacyVerifiedCreationHistory(session, 4, true);
}

/** V5 history verifier: both journal slots must also be verified by the dispatcher. */
export function loadVerifiedV5SharedHistory(session: ReadSession) {
  return loadLegacyVerifiedCreationHistory(session, 5, true);
}

/** V4 isolated lifecycle admission remains empty-create-slot only. */
export async function loadVerifiedBankLifecycleHistory(session: ReadSession) {
  requireSharedEvidence(await session.first('SELECT 1 FROM pending_account_create LIMIT 1', []) === null);
  return loadVerifiedV4SharedHistory(session);
}

export type VerifiedSharedHistory = Awaited<ReturnType<typeof loadVerifiedSharedHistory>>;

/** V6 migration-only postflight/reopen: use the same strict Cash/Bank replay
 * against version 6, not a fabricated V5 session. No Card or pending intent
 * admission until the authoritative V6 verifier/dispatcher is implemented. */
export async function verifyPristineCreditCardV6History(session: ReadSession): Promise<void> {
  await loadVerifiedCreationHistory(session, 6, true);
  for (const table of ['pending_account_create', 'pending_bank_lifecycle', 'credit_card_metadata', 'credit_card_create_evidence']) {
    requireSharedEvidence(await session.first('SELECT 1 FROM ' + table + ' LIMIT 1', []) === null);
  }
}

/** Authoritative V6 committed-row evidence, including both original Card
 * representations and every old receipt/lifecycle record. Caller must check
 * exact schema and BOTH pending slots in the same serialized transaction.
 * No write admission, journal recovery or runtime activation is implied. */
export function loadVerifiedV6SharedHistory(session: ReadSession) {
  return loadLegacyVerifiedCreationHistory(session, 6, true, true);
}

export type VerifiedV6SharedHistory = Awaited<ReturnType<typeof loadVerifiedV6SharedHistory>>;

/** Trusted mixed basic planner. Partition ONLY a fully verified mixed
 * snapshot; preserve the old basic planner and then check the entire proposed
 * mixed history, including cross-lane event/entry IDs and currency totals. */
export function planVerifiedV6BasicOpening(verified: MixedVerifiedHistory,
    plan: Pick<CashCreatePlanInput, 'account' | 'amount' | 'opening' | 'operationKey'>) {
  const { account, amount, opening, operationKey } = plan;
  requireSharedEvidence((account.type === 'cash' || account.type === 'bank' ||
    (account.type === 'wallet' && verified.walletSnapshots !== undefined)) &&
    !verified.history.accounts.some(item => item.id === account.id) &&
    !verified.reservedKeys.has(operationKey) &&
    (opening === null || (opening.operationKey !== operationKey && !verified.reservedKeys.has(opening.operationKey))));
  const basicAccounts = verified.history.accounts.filter(item => item.type !== 'credit-card' && item.type !== 'loan' && item.type !== 'investment');
  const cardIds = new Set([...verified.cardSnapshots.keys(), ...(verified.outstandingCardSnapshots?.keys() ?? []), ...(verified.loanSnapshots?.keys() ?? []), ...(verified.investmentSnapshots?.keys() ?? [])]);
  const basicEvents = verified.history.events.filter(event => !event.entries.some(entry => cardIds.has(entry.accountId)));
  const result = planAccountOpening({ id: account.id, name: account.name, type: account.type, currency: account.currency },
    amount, opening, basicAccounts, basicEvents);
  projectVerifiedMixedOpeningHistory(verified, [...verified.history.accounts, result.account],
    result.opening ? [...verified.history.events, result.opening] : verified.history.events);
  return result;
}

/** Actual V7 committed history. Verifies both Card receipt versions and every
 * Cash/Bank receipt, lifecycle/mode record, event, entry and global key.
 * Pending intents and exact schema are the caller's separate obligations. */
export async function loadVerifiedV7SharedHistory(session: ReadSession) {
  const { walletSnapshots: _wallets, loanSnapshots: _loans, investmentSnapshots: _investments, ...verified } = await loadVerifiedCreationHistory(session, 7, true, true);
  return verified;
}
export type VerifiedV7SharedHistory = Awaited<ReturnType<typeof loadVerifiedV7SharedHistory>>;

/** V6-compatible structural history shape, with explicitly decoded V7 lane. */
export type MixedVerifiedHistory = VerifiedV6SharedHistory &
  Partial<Pick<VerifiedV10SharedHistory, 'outstandingCardSnapshots' | 'walletSnapshots' | 'loanSnapshots' | 'investmentSnapshots'>>;
export function allVerifiedCardSnapshots(verified: MixedVerifiedHistory) {
  return [...verified.cardSnapshots.values(), ...(verified.outstandingCardSnapshots?.values() ?? [])];
}

/** V8 authoritative mixed history. Both pending slots and schema are checked
 * by the caller in the same transaction. Older versions never query Wallet. */
export async function loadVerifiedV8SharedHistory(session: ReadSession) {
  const { loanSnapshots: _loans, investmentSnapshots: _investments, ...verified } = await loadVerifiedCreationHistory(session, 8, true, true);
  return verified;
}
export type VerifiedV8SharedHistory = Awaited<ReturnType<typeof loadVerifiedV8SharedHistory>>;

/** V8 history contract on a separately verified, compatible physical schema.
 * Only a trusted versioned owner may supply this exact FULL schema gate in
 * the same transaction. It must verify the actual version and all objects.
 * This does not admit new account types, new receipt formats or future
 * financial histories. Ordinary V3-V8 readers retain their exact versions.
 * No version spoofing, filtered schema view or automatic migration. */
export async function loadVerifiedV8SharedHistoryUnderOwnerSchema(session: ReadSession,
    verifyExactOwnerSchema: (session: ReadSession) => Promise<void>): Promise<VerifiedV8SharedHistory> {
  await verifyExactOwnerSchema(session);
  const physicalVersion = (await session.first<{ user_version: number }>('PRAGMA user_version', []))?.user_version;
  requireSharedEvidence(typeof physicalVersion === 'number' && Number.isSafeInteger(physicalVersion) && physicalVersion >= 8);
  const { loanSnapshots: _loans, investmentSnapshots: _investments, ...verified } = await loadVerifiedCreationHistory(session, 8, true, true, physicalVersion);
  return verified;
}


/** V9 committed-row contract. The transaction owner verifies exact physical
 * schema and both recovery slots; neither is ignored during writes. */
export async function loadVerifiedV9SharedHistory(session: ReadSession) {
  const { investmentSnapshots: _investments, ...verified } = await loadVerifiedCreationHistory(session, 9, true, true);
  return verified;
}

/** V10 committed evidence only; exact schema and both recovery slots are
 * separate transaction-owner gates. Never infer an Investment position. */
export function loadVerifiedV10SharedHistory(session: ReadSession) {
  return loadVerifiedCreationHistory(session, 10, true, true, paymentReminderSessionVersion(session) ?? 10);
}
export type VerifiedV10SharedHistory = Awaited<ReturnType<typeof loadVerifiedV10SharedHistory>>;
export type VerifiedV9SharedHistory = Awaited<ReturnType<typeof loadVerifiedV9SharedHistory>>;

/** V9-only history semantics on the exact verified V10 owner schema.
 * Caller supplies the full schema/idle/evidence gate in the same transaction.
 * Do not spoof PRAGMA or extend V9 financial eligibility. */
export async function loadVerifiedV9SharedHistoryUnderOwnerSchema(session: ReadSession,
    verifyExactOwnerSchema: (session: ReadSession) => Promise<void>): Promise<VerifiedV9SharedHistory> {
  await verifyExactOwnerSchema(session);
  requireSharedEvidence((await session.first<{ user_version: number }>('PRAGMA user_version', []))?.user_version === 10);
  const { investmentSnapshots: _investments, ...verified } = await loadVerifiedCreationHistory(session, 9, true, true, 10);
  return verified;
}

/** Project a proposed mixed snapshot using only already-verified original
 * liability evidence and explicitly supplied new opening evidence. */
export function projectVerifiedMixedOpeningHistory(verified: MixedVerifiedHistory,
    accounts: unknown, events: unknown, additional: readonly CardOpeningEvidence[] = []) {
  const evidence = [...allVerifiedCardSnapshots(verified), ...(verified.loanSnapshots?.values() ?? []), ...(verified.investmentSnapshots?.values() ?? [])]
    .map(({ plan }) => ({ account: plan.account, operationKey: plan.operationKey, opening: plan.opening }));
  return (verified.investmentSnapshots !== undefined ? projectInvestmentOpeningHistory :
    verified.loanSnapshots === undefined ? projectCardOpeningHistory : projectLoanOpeningHistory)(
    accounts, events, [...evidence, ...additional]);
}
