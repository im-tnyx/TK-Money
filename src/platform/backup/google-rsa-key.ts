/** DER public-key serialization, not a cryptographic implementation. Verification is performed by platform RSA APIs. */
export function googleRsaPublicKey(jwk: JsonWebKey, format: 'pkcs1' | 'spki'): Uint8Array {
  const decode = (raw: unknown) => {
    if (typeof raw !== 'string' || !/^[A-Za-z0-9_-]+$/.test(raw) || raw.length > 1400) throw new Error('RSA key unavailable');
    const data = atob(raw.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(raw.length / 4) * 4, '='));
    return Array.from(data, c => c.charCodeAt(0));
  };
  const tlv = (tag: number, bytes: number[]): number[] => {
    const length = bytes.length;
    return [tag, ...(length < 128 ? [length] : length < 256 ? [0x81, length] : [0x82, length >>> 8, length & 255]), ...bytes];
  };
  const integer = (bytes: number[]) => {
    if (!bytes.length || bytes[0] === 0) throw new Error('RSA key unavailable');
    return tlv(2, bytes[0] & 128 ? [0, ...bytes] : bytes);
  };
  const n = decode(jwk.n), e = decode(jwk.e);
  if (jwk.kty !== 'RSA' || jwk.d || n.length < 256 || n.length > 1024 || e.length > 4) throw new Error('RSA key unavailable');
  const pkcs1 = tlv(0x30, [...integer(n), ...integer(e)]);
  // rsaEncryption OID 1.2.840.113549.1.1.1 + NULL, wrapped with BIT STRING (RFC 5280).
  return Uint8Array.from(format === 'pkcs1' ? pkcs1 : tlv(0x30, [0x30, 0x0d, 6, 9, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 1, 1, 1, 5, 0, ...tlv(3, [0, ...pkcs1])]));
}
