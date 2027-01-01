/** Standard WebCrypto only. Native Hermes capability must be reviewed; no insecure JWT-decoding fallback. */
export function createGoogleIdentityVerifier(input: { subtle: SubtleCrypto | null; now(): number;
  keys(): Promise<readonly JsonWebKey[]>;
  /** Standard native RSA implementation only; the same strict claims/JWKS checks still run here. */
  verifyNative?: (jwk: JsonWebKey, data: Uint8Array, signature: Uint8Array) => Promise<boolean> }) {
  function fail(): never { throw new Error('Google identity verification unavailable'); }
  function decode(value: string) {
    if (!/^[A-Za-z0-9_-]+$/.test(value) || value.length > 16_384) fail();
    try {
      const raw = atob(value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '='));
      return Uint8Array.from(raw, c => c.charCodeAt(0));
    } catch { fail(); }
  }
  return async (token: string, expected: { audience: string; nonce: string; authorizedParty?: string }): Promise<{ accountId: string }> => {
    if ((!input.subtle && !input.verifyNative) || typeof token !== 'string' || token.length > 16_384) fail();
    const parts = token.split('.'); if (parts.length !== 3) fail();
    let header: Record<string, unknown>, claims: Record<string, unknown>;
    try {
      const decoder = new TextDecoder('utf-8', { fatal: true });
      header = JSON.parse(decoder.decode(decode(parts[0]))); claims = JSON.parse(decoder.decode(decode(parts[1])));
    } catch { fail(); }
    const now = Math.floor(input.now() / 1000);
    if (!Number.isSafeInteger(now) || now <= 0 || !header || header.alg !== 'RS256' || typeof header.kid !== 'string' || header.kid.length > 256 || header.jku || header.x5u ||
      !claims || !['https://accounts.google.com', 'accounts.google.com'].includes(claims.iss as string) ||
      claims.aud !== expected.audience || claims.nonce !== expected.nonce || (claims.azp !== undefined && claims.azp !== expected.audience && claims.azp !== expected.authorizedParty) ||
      typeof claims.sub !== 'string' || !/^[A-Za-z0-9_-]{1,200}$/.test(claims.sub) ||
      !Number.isSafeInteger(claims.exp) || (claims.exp as number) <= now ||
      !Number.isSafeInteger(claims.iat) || (claims.iat as number) > now + 60 || (claims.exp as number) <= (claims.iat as number)) fail();
    const keys = await input.keys();
    if (!Array.isArray(keys) || keys.length > 16) fail();
    const matching = keys.filter(k => (k as JsonWebKey & { kid?: string }).kid === header.kid);
    if (matching.length !== 1) fail();
    const jwk = matching[0];
    if (jwk.kty !== 'RSA' || jwk.alg !== 'RS256' || jwk.use !== 'sig' || jwk.d || !jwk.n || !jwk.e || jwk.n.length < 342 || jwk.n.length > 1400) fail();
    try {
      const data = new TextEncoder().encode(parts[0] + '.' + parts[1]), signature = decode(parts[2]);
      if (input.verifyNative) {
        if (!await input.verifyNative(jwk, data, signature)) fail();
      } else {
        const key = await input.subtle!.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
        if (!await input.subtle!.verify('RSASSA-PKCS1-v1_5', key, signature, data)) fail();
      }
    } catch { fail(); }
    if ((claims.exp as number) <= Math.floor(input.now() / 1000)) fail();
    return Object.freeze({ accountId: claims.sub as string });
  };
}
