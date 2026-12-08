import { size } from '../primitive/values';

/** Compact single- and dual-balance rows, independent of settings and history density. */
export const accountListTokens = {
  header: { minHeight: size.dp40, paddingVertical: size.dp6 },
  row: { minHeight: size.dp48, paddingVertical: size.dp6 },
  refreshClearance: size.dp56,
} as const;
