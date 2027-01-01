import type { File } from 'expo-file-system';
/** Native read is bounded even if a selected document grows after size check. */
export async function readBoundedFile(file: File, max: number): Promise<Uint8Array> {
  if (!Number.isSafeInteger(file.size) || file.size < 1 || file.size > max) throw Error('File size unsupported');
  const handle = file.open();
  try {
    const chunks: Uint8Array[] = []; let length = 0;
    while (length <= max) {
      const chunk = await handle.readBytes(Math.min(65536, max + 1 - length));
      if (!chunk.length) break; chunks.push(chunk); length += chunk.length;
    }
    if (length > max) throw Error('File too large');
    const bytes = new Uint8Array(length); let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; } return bytes;
  } finally { handle.close(); }
}
export async function pickPortableFile() {
  const { File } = await import('expo-file-system'); const result = await File.pickFileAsync({ multipleFiles: false });
  if (result.canceled) throw Error('File selection cancelled');
  return result.result;
}
export async function savePortableFile(bytes: Uint8Array, extension: string) {
  if (!['json', 'csv', 'xlsx', 'tkmoneybackup'].includes(extension)) throw Error('Unsupported portable file');
  const { Directory, File } = await import('expo-file-system'), { getRandomBytesAsync } = await import('expo-crypto');
  const directory = await Directory.pickDirectoryAsync(); const random = await getRandomBytesAsync(16);
  if (!(random instanceof Uint8Array) || random.length !== 16) throw Error('Secure identity unavailable');
  const id = Array.from(random, n => n.toString(16).padStart(2, '0')).join('');
  const file = new File(directory, 'tk-money-' + id + '.' + extension); file.create({ overwrite: false });
  await file.write(bytes); const read = await readBoundedFile(file, bytes.length);
  if (read.length !== bytes.length || read.some((v, i) => v !== bytes[i])) throw Error('Portable file not verified'); return read;
}
