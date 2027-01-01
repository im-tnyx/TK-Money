export const MAX_BACKUP_METADATA_BYTES = 128 * 1024;
/** No encoded allocation, and stop at the limit. Lone surrogates match TextEncoder replacement encoding. */
export function fitsUtf8(value: string, maximum: number): boolean {
  if (typeof value !== 'string' || value.length > maximum) return false;
  let bytes = 0;
  for (let i = 0; i < value.length; i++) {
    const c = value.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < value.length && value.charCodeAt(i + 1) >= 0xdc00 && value.charCodeAt(i + 1) <= 0xdfff) { bytes += 4; i++; }
    else bytes += c < 128 ? 1 : c < 2048 ? 2 : 3;
    if (bytes > maximum) return false;
  }
  return true;
}
