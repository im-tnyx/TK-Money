import type { BackupPayload } from './container';
import { publicFinancialRecords } from '../records/mapping';
import { encodeRecords } from '../records/formats';
export function encodeFinancialExport(payload: BackupPayload): string {
  return new TextDecoder().decode(encodeRecords(publicFinancialRecords(payload), 'json'));
}
export async function writeFinancialExport(content: string, file: { create(): void; write(value: string): Promise<void>; text(): Promise<string> }): Promise<void> {
  file.create(); // Exclusive create; the native port sets overwrite:false.
  await file.write(content);
  if (await file.text() !== content) throw new Error('Export readback differs');
}
