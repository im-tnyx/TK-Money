import { zipSync, Inflate, strToU8, strFromU8 } from 'fflate';
import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { RECORD_FIELDS, MAX_RECORDS, MAX_RECORD_BYTES, validateRecords, type FinancialRecord } from './mapping';
export type RecordFileFormat = 'json' | 'csv' | 'xlsx';
const bounds = (bytes: Uint8Array) => { if (bytes.length > MAX_RECORD_BYTES || !bytes.length) throw Error('File size unsupported'); };
const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const ref = (col: number, row: number) => String.fromCharCode(65 + col) + row;
const parts = ['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/worksheets/sheet1.xml'];
/** Strict supported OOXML subset, not arbitrary spreadsheets. Reject ZIP64,
 * encrypted/macros/external relationships and oversized entries BEFORE inflate. */
function inspectZip(bytes: Uint8Array) {
  bounds(bytes); const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), end = bytes.length - 22;
  if (end < 0 || v.getUint32(end, true) !== 0x06054b50 || v.getUint16(end + 20, true) !== 0 || v.getUint16(end + 4, true) || v.getUint16(end + 6, true) || v.getUint16(end + 8, true) !== 5 || v.getUint16(end + 10, true) !== 5) throw Error('Unsupported XLSX archive');
  let offset = v.getUint32(end + 16, true), expanded = 0; const entries: { name: string; offset: number; compressed: number; size: number; method: number }[] = []; const start = offset, seen = new Set<string>();
  if (offset + v.getUint32(end + 12, true) !== end) throw Error('Invalid archive directory');
  for (let i = 0; i < 5; i++) {
    if (offset + 46 > end || v.getUint32(offset, true) !== 0x02014b50) throw Error('Invalid ZIP entry');
    const flags = v.getUint16(offset + 8, true), method = v.getUint16(offset + 10, true), compressed = v.getUint32(offset + 20, true), size = v.getUint32(offset + 24, true);
    const length = v.getUint16(offset + 28, true), extra = v.getUint16(offset + 30, true), comment = v.getUint16(offset + 32, true), local = v.getUint32(offset + 42, true);
    if ((flags & ~2048) !== 0 || ![0, 8].includes(method) || extra || comment || offset + 46 + length > end || size > 8 * 1024 * 1024 || compressed > MAX_RECORD_BYTES || local + 30 > start) throw Error('Unsupported ZIP features');
    const name = strFromU8(bytes.subarray(offset + 46, offset + 46 + length));
    if (!parts.includes(name) || seen.has(name) || v.getUint32(local, true) !== 0x04034b50 || v.getUint16(local + 26, true) !== length || v.getUint16(local + 28, true) !== 0 ||
      strFromU8(bytes.subarray(local + 30, local + 30 + length)) !== name || v.getUint32(local + 18, true) !== compressed || v.getUint32(local + 22, true) !== size || local + 30 + length + compressed > start) throw Error('Invalid ZIP identity');
    entries.push({ name, offset: local + 30 + length, compressed, size, method }); expanded += size; seen.add(name); offset += 46 + length;
  }
  if (offset !== end || expanded > 8 * 1024 * 1024) throw Error('Expanded XLSX limit exceeded');
  return entries;
}
function xml(text: string) {
  // A tag scan must stop at either angle bracket; malformed repeated starts stay linear.
  if (/<!|<\?|<[^<>]*\bTargetMode\s*=|<(?:[A-Za-z_][\w.-]*:)?f[\s>]|<formula/iu.test(text) || text.length > 8 * 1024 * 1024 || (text.match(/</g)?.length ?? 0) > 400000 || XMLValidator.validate(text, { allowBooleanAttributes: false }) !== true) throw Error('Unsupported spreadsheet XML');
  return new XMLParser({ ignoreAttributes: false, parseTagValue: false, parseAttributeValue: false, trimValues: false, processEntities: false, maxNestedTags: 12 }).parse(text);
}
const list = <T>(v: T | T[] | undefined): T[] => v === undefined ? [] : Array.isArray(v) ? v : [v];
function fromXlsx(bytes: Uint8Array): FinancialRecord[] {
  const index = inspectZip(bytes), entries: Record<string, Uint8Array> = {};
  for (const item of index) {
    const data = bytes.subarray(item.offset, item.offset + item.compressed); let length = 0; const chunks: Uint8Array[] = [];
    if (item.method === 0) { if (data.length !== item.size) throw Error('Stored entry size mismatch'); entries[item.name] = data; continue; }
    const inflater = new Inflate((chunk) => { length += chunk.length; if (length > item.size) throw Error('Inflated size exceeded'); chunks.push(chunk); });
    // Small compressed chunks bound each inflate allocation even when a ZIP lies about expanded size.
    for (let i = 0; i < data.length; i += 512) inflater.push(data.subarray(i, i + 512), i + 512 >= data.length);
    if (length !== item.size) throw Error('Inflated size mismatch');
    const joined = new Uint8Array(length); let n = 0; for (const chunk of chunks) { joined.set(chunk, n); n += chunk.length; } entries[item.name] = joined;
  }
  // Entities emitted by this writer are decoded only as the five XML predefined entities.
  const decode = (s: string) => s.replace(/&(?:lt|gt|quot|apos|amp);/g, e => ({ '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'", '&amp;': '&' })[e]!);
  const decodeXml = (bytes: Uint8Array) => new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  for (const name of parts) xml(decodeXml(entries[name]));
  const sheet = xml(decodeXml(entries[parts[4]]));
  const rows = list<any>(sheet.worksheet?.sheetData?.row); if (!rows.length || rows.length > MAX_RECORDS + 1) throw Error('Spreadsheet row limit');
  const matrix = rows.map((r, i) => {
    if (r['@_r'] !== String(i + 1)) throw Error('Ambiguous spreadsheet row');
    const cells = list<any>(r.c); if (cells.length !== RECORD_FIELDS.length) throw Error('Spreadsheet columns unsupported');
    return cells.map((c, j) => {
      if (c['@_t'] !== 'inlineStr' || c['@_r'] !== ref(j, i + 1) || c.f !== undefined || c.v !== undefined || c.is?.r !== undefined) throw Error('Formula or non-text cell unsupported');
      const value = typeof c.is?.t === 'string' ? c.is.t : c.is?.t?.['#text'] ?? '';
      if (typeof value !== 'string') throw Error('Spreadsheet text unavailable'); return decode(value);
    });
  });
  return matrixRecords(matrix);
}
function matrixRecords(matrix: string[][]): FinancialRecord[] {
  if (JSON.stringify(matrix[0]) !== JSON.stringify(RECORD_FIELDS)) throw Error('Unsupported column mapping');
  const rows = matrix.slice(1).map(r => { if (r.length !== RECORD_FIELDS.length) throw Error('Column count mismatch'); return Object.fromEntries(RECORD_FIELDS.map((k, i) => [k, r[i]])); });
  validateRecords(rows); return rows;
}
function readCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], field = '', quoted = false, closed = false;
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else { quoted = false; closed = true; } } else field += c; }
    else if (c === '"' && !field && !closed) quoted = true;
    else if (c === ',' || c === '\n' || c === '\r') {
      row.push(field); field = ''; closed = false;
      if (c !== ',') { if (c === '\r' && text[i + 1] === '\n') i++; rows.push(row); row = []; }
    } else { if (closed || c === '"') throw Error('Malformed CSV'); field += c; }
    if (field.length > 32768 || row.length > RECORD_FIELDS.length || rows.length > MAX_RECORDS + 1) throw Error('CSV limits exceeded');
  }
  if (quoted) throw Error('Unterminated CSV'); if (field || row.length || closed) { row.push(field); rows.push(row); }
  if (!rows.length) throw Error('CSV is empty');
  // Every v2 CSV value is a JSON string literal. Starts with a literal quote,
  // prevents spreadsheet formulas/numeric coercion and round-trips apostrophes exactly.
  return rows.map((r, i) => i === 0 ? r : r.map(v => { const p = JSON.parse(v); if (typeof p !== 'string') throw Error('Unsupported CSV value'); return p; }));
}
export function encodeRecords(rows: FinancialRecord[], format: RecordFileFormat): Uint8Array {
  validateRecords(rows); let budget = 0;
  for (const row of rows) for (const key of RECORD_FIELDS) { budget += strToU8(row[key]).length + 4; if (budget > MAX_RECORD_BYTES) throw Error('Record byte limit exceeded'); }
  let bytes: Uint8Array;
  if (format === 'json') bytes = strToU8(JSON.stringify({ format: 'tk-money-records-v2', version: 2, records: rows }));
  else if (format === 'csv') { const quote = (v: string) => '"' + v.replace(/"/g, '""') + '"'; bytes = strToU8([RECORD_FIELDS.join(','), ...rows.map(r => RECORD_FIELDS.map(k => quote(JSON.stringify(r[k]))).join(','))].join('\r\n')); }
  else {
    const matrix = [[...RECORD_FIELDS], ...rows.map(r => RECORD_FIELDS.map(k => r[k]))];
    const sheet = '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' + matrix.map((r, i) => '<row r="' + (i + 1) + '">' + r.map((v, j) => '<c r="' + ref(j, i + 1) + '" t="inlineStr"><is><t xml:space="preserve">' + escape(v) + '</t></is></c>').join('') + '</row>').join('') + '</sheetData></worksheet>';
    bytes = zipSync({ '[Content_Types].xml': strToU8('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'),
      '_rels/.rels': strToU8('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
      'xl/workbook.xml': strToU8('<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Financial records" sheetId="1" r:id="rId1"/></sheets></workbook>'),
      'xl/_rels/workbook.xml.rels': strToU8('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'),
      'xl/worksheets/sheet1.xml': strToU8(sheet) }, { level: 6 });
    inspectZip(bytes);
  }
  bounds(bytes); return bytes;
}
export function parseRecords(bytes: Uint8Array, format: RecordFileFormat): FinancialRecord[] {
  bounds(bytes);
  if (format === 'xlsx') return fromXlsx(bytes);
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  if (format === 'csv') return matrixRecords(readCsv(text));
  const value = JSON.parse(text);
  if (!value || Object.keys(value).sort().join(',') !== 'format,records,version' || value.format !== 'tk-money-records-v2' || value.version !== 2) throw Error('Unsupported JSON records');
  validateRecords(value.records); return value.records;
}
