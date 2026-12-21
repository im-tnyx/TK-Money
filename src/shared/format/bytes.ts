export function humanBytes(value: number | null | undefined): string {
  if (!Number.isSafeInteger(value) || value! < 0) return 'Unavailable';
  const bytes = value!, units = ['B', 'KiB', 'MiB', 'GiB', 'TiB']; let n = bytes, i = 0;
  while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
  return (i === 0 ? String(n) : n.toFixed(1).replace(/\.0$/, '')) + ' ' + units[i];
}
