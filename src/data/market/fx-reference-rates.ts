import { isCurrencyCode, type CurrencyCode } from '../../shared/currency/currency-catalog';

export type ReferenceRate = Readonly<{ base: CurrencyCode; quote: CurrencyCode; rate: number; date: string }>;
const ENDPOINT = 'https://api.frankfurter.dev/v2/rate/';
const TIMEOUT_MS = 8000;
type RateFetch = (url: string, init: RequestInit) => Promise<Pick<Response, 'ok' | 'json'>>;

export function parseReferenceRate(base: CurrencyCode, quote: CurrencyCode, payload: unknown, now = Date.now()): ReferenceRate | null {
  if (!isCurrencyCode(base) || !isCurrencyCode(quote) || base === quote ||
      !payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  const value = payload as Record<string, unknown>;
  if (value.base !== base || value.quote !== quote || typeof value.rate !== 'number' ||
      !Number.isFinite(value.rate) || value.rate <= 0 || typeof value.date !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(value.date)) return null;
  const published = Date.parse(value.date + 'T00:00:00Z');
  if (!Number.isFinite(published) || published < Date.UTC(1948, 0, 1) || published > now ||
      new Date(published).toISOString().slice(0, 10) !== value.date) return null;
  return { base, quote, rate: value.rate, date: value.date };
}

/** Public reference quote only. No amount, identity, ledger, preference record or credentials are sent. */
export async function getReferenceRate(base: CurrencyCode, quote: CurrencyCode, signal: AbortSignal, request: RateFetch = fetch): Promise<ReferenceRate> {
  if (!isCurrencyCode(base) || !isCurrencyCode(quote) || base === quote || signal.aborted)
    throw new Error('Invalid or cancelled reference rate request');
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.addEventListener('abort', abort);
  const timer = setTimeout(abort, TIMEOUT_MS);
  try {
    const response = await request(ENDPOINT + base + '/' + quote, {
      method: 'GET', headers: { Accept: 'application/json' }, credentials: 'omit', redirect: 'error', signal: controller.signal,
    });
    if (!response.ok || controller.signal.aborted) throw new Error('Reference rate unavailable');
    const payload: unknown = await response.json();
    const rate = parseReferenceRate(base, quote, payload);
    if (!rate || controller.signal.aborted) throw new Error('Invalid or cancelled reference rate');
    return rate;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', abort);
  }
}
