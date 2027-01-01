import { fitsUtf8 } from '../../data/backup/byte-bounds';
export type DriveRequest = Readonly<{ method: 'GET' | 'POST' | 'PUT'; url: string; token: string; body?: string; contentType?: string; maximumBytes: number; uploadLength?: number }>;
export type DriveResponse = Readonly<{ status: number; body: string; retryAfter?: string | null; location?: string | null }>;
export type DriveHttp = Readonly<{ request(input: DriveRequest): Promise<DriveResponse> }>;
/** Bearer tokens stay in headers, redirects are refused, and bytes are bounded before aggregate allocation. No retry. */
export function createFetchDriveHttp(fetcher: typeof fetch = fetch): DriveHttp {
  return Object.freeze({ async request(input) {
    const url = new URL(input.url);
    if (url.origin !== 'https://www.googleapis.com' || !/^\/(?:upload\/)?drive\/v3\//.test(url.pathname) || url.username || url.password || ['access_token', 'id_token', 'refresh_token'].some(key => url.searchParams.has(key)) ||
      !Number.isSafeInteger(input.maximumBytes) || input.maximumBytes < 1 || input.maximumBytes > 40 * 1024 * 1024) throw new Error('Drive request invalid');
    const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 60_000);
    try {
      const response = await fetcher(url.href, { method: input.method, redirect: 'error', signal: controller.signal,
        headers: { Authorization: 'Bearer ' + input.token, ...(input.contentType ? { 'Content-Type': input.contentType } : {}),
          ...(input.uploadLength !== undefined ? { 'X-Upload-Content-Type': 'application/octet-stream', 'X-Upload-Content-Length': String(input.uploadLength) } : {}) }, body: input.body });
      const length = response.headers.get('content-length');
      if (length !== null && (!/^\d+$/.test(length) || Number(length) > input.maximumBytes)) { await response.body?.cancel(); throw new Error('Drive response exceeds limit'); }
      if (length === '0' || response.status === 204 || response.status === 205) return { status: response.status, body: '', location: response.headers.get('location') };
      // No response.text fallback: unbounded native buffering is not sufficient admission.
      if (!response.body?.getReader) throw new Error('Drive streaming response unavailable');
      const reader = response.body.getReader(), decoder = new TextDecoder('utf-8', { fatal: true });
      const chunks: string[] = []; let total = 0;
      try {
        for (;;) {
          const next = await reader.read(); if (next.done) break;
          total += next.value.byteLength;
          if (total > input.maximumBytes) throw new Error('Drive response exceeds limit');
          chunks.push(decoder.decode(next.value, { stream: true }));
        }
        chunks.push(decoder.decode());
      } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
      const body = chunks.join(''); if (!fitsUtf8(body, input.maximumBytes)) throw new Error('Drive response exceeds limit');
      return { status: response.status, body, retryAfter: response.headers.get('retry-after'), location: response.headers.get('location') };
    } catch { throw new Error('Drive request unavailable or uncertain'); }
    finally { clearTimeout(timeout); }
  } });
}
