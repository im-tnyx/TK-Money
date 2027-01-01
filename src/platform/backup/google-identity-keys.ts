/** Fixed Google's public JWKS endpoint. No ID/access token is sent to a token-info/debugging endpoint. */
export function createGoogleIdentityKeysReader(fetcher: typeof fetch = fetch) {
  return async (): Promise<readonly JsonWebKey[]> => {
    const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 30_000);
    try {
      const response = await fetcher('https://www.googleapis.com/oauth2/v3/certs', { redirect: 'error', signal: controller.signal });
      if (response.status !== 200 || !response.body?.getReader) throw new Error('keys unavailable');
      const declared = response.headers.get('content-length');
      if (declared !== null && (!/^\d+$/.test(declared) || Number(declared) > 64 * 1024)) { await response.body.cancel(); throw new Error('keys too large'); }
      const reader = response.body.getReader(), decoder = new TextDecoder('utf-8', { fatal: true }); let bytes = 0, raw = '';
      try {
        for (;;) { const next = await reader.read(); if (next.done) break; bytes += next.value.byteLength;
          if (bytes > 64 * 1024) throw new Error('keys too large'); raw += decoder.decode(next.value, { stream: true }); }
        raw += decoder.decode();
      } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
      const value = JSON.parse(raw) as { keys?: JsonWebKey[] };
      if (!Array.isArray(value.keys) || value.keys.length < 1 || value.keys.length > 16) throw new Error('keys invalid');
      return value.keys;
    } catch { throw new Error('Google identity verification unavailable'); }
    finally { clearTimeout(timeout); }
  };
}
