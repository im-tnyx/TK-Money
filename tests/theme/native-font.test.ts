import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import type { FontFamilyDefinition } from 'expo-font';
import { fontFaceNames, nativeFontFamilies, resolveFontStyle, resolveFinancialFontStyle, type AppFontWeight } from '../../src/shared/theme/app-font';
import { fontRegistration } from '../../src/shared/theme/native-font-registration';
import { createFontLoadManager } from '../../src/shared/theme/font-load-state';
import { CURRENCY_CATALOG } from '../../src/shared/currency/currency-catalog';

const weights: AppFontWeight[] = ['200', '300', '400', '500', '600', '700'];
const sources = (font: 'inter' | 'nunito') => Object.fromEntries(weights.map((weight, i) => [fontFaceNames[font][weight], i + 1]));

test('iOS registration and render resolution use one complete native family with all six semantic weights', () => {
  for (const font of ['inter', 'nunito'] as const) {
    const registration = fontRegistration(font, sources(font), 'ios');
    assert.ok(Array.isArray(registration));
    const [family] = registration as FontFamilyDefinition[];
    assert.equal(registration.length, 1);
    assert.equal(family.fontFamily, nativeFontFamilies[font]);
    assert.deepEqual(family.fontDefinitions.map(face => face.path), [1, 2, 3, 4, 5, 6]);
    assert.deepEqual(family.fontDefinitions.map(face => face.weight), [200, 300, 400, 500, 600, 700]);
    for (const weight of weights) {
      assert.deepEqual(resolveFontStyle(font, weight, true, 'ios'), { fontFamily: registration[0].fontFamily, fontWeight: weight });
      assert.deepEqual(resolveFinancialFontStyle(font, weight, true, 'ios'), { fontFamily: registration[0].fontFamily, fontWeight: weight, fontVariant: ['tabular-nums'] });
      assert.deepEqual(resolveFontStyle(font, weight, false, 'ios'), { fontWeight: weight });
    }
  }
});

test('iOS registration rejects any missing static face before entering the native loader', () => {
  for (const font of ['inter', 'nunito'] as const) for (const weight of weights) {
    const incomplete = sources(font); delete incomplete[fontFaceNames[font][weight]];
    assert.throws(() => fontRegistration(font, incomplete, 'ios'), /Incomplete/);
  }
});

test('Android including pre-29 and web retain all independent static faces without family-API fallback', () => {
  for (const platform of ['android', 'web']) for (const font of ['inter', 'nunito'] as const) {
    assert.deepEqual(fontRegistration(font, sources(font), platform), sources(font));
    for (const weight of weights) assert.deepEqual(resolveFontStyle(font, weight, true, platform), {
      fontFamily: fontFaceNames[font][weight], fontWeight: 'normal',
    });
  }
});

test('new native aliases do not collide with legacy face aliases or internal PostScript names', () => {
  assert.notEqual(nativeFontFamilies.inter, nativeFontFamilies.nunito);
  for (const font of ['inter', 'nunito'] as const) {
    assert.ok(!Object.values(fontFaceNames[font]).includes(nativeFontFamilies[font]));
    assert.match(nativeFontFamilies[font], /^TKMoney.*NativeV1$/);
  }
});

// Read the actual SFNT/cmap bytes, rather than treating a successful JS load as
// proof of native glyph coverage. This does not emulate CoreText rendering.
function table(bytes: Buffer, tag: string) {
  for (let i = 0; i < bytes.readUInt16BE(4); i++) {
    const start = 12 + i * 16;
    if (bytes.toString('ascii', start, start + 4) !== tag) continue;
    const offset = bytes.readUInt32BE(start + 8), length = bytes.readUInt32BE(start + 12);
    assert.ok(offset + length <= bytes.length);
    return bytes.subarray(offset, offset + length);
  }
  throw Error('Missing SFNT table: ' + tag);
}
function glyph4(cmap: Buffer, codepoint: number) {
  const segments = cmap.readUInt16BE(6) / 2, ends = 14, starts = ends + segments * 2 + 2;
  const deltas = starts + segments * 2, offsets = deltas + segments * 2;
  for (let i = 0; i < segments; i++) {
    const end = cmap.readUInt16BE(ends + i * 2), start = cmap.readUInt16BE(starts + i * 2);
    if (codepoint < start || codepoint > end) continue;
    const delta = cmap.readInt16BE(deltas + i * 2), offset = cmap.readUInt16BE(offsets + i * 2);
    const glyph = offset ? cmap.readUInt16BE(offsets + i * 2 + offset + (codepoint - start) * 2) : codepoint;
    return glyph ? (glyph + delta) & 0xffff : 0;
  }
  return 0;
}
const assets: { path: string; sha256: string; postScriptName: string; weight: number }[] = JSON.parse(readFileSync('tests/fixtures/fonts/static-fonts.json', 'utf8'));
for (const asset of assets) test('static font bytes, Unicode cmap and identity: ' + asset.postScriptName, () => {
  const bytes = readFileSync(asset.path);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), asset.sha256);
  assert.equal(bytes.readUInt32BE(0), 0x00010000);
  assert.equal(table(bytes, 'OS/2').readUInt16BE(4), asset.weight);
  const name = table(bytes, 'name'), stringOffset = name.readUInt16BE(4);
  const postScript: string[] = [];
  for (let i = 0; i < name.readUInt16BE(2); i++) {
    const at = 6 + 12 * i;
    if (name.readUInt16BE(at + 6) !== 6) continue;
    const start = stringOffset + name.readUInt16BE(at + 10);
    const text = name.subarray(start, start + name.readUInt16BE(at + 8));
    postScript.push(name.readUInt16BE(at) === 3 ? Buffer.from(text).swap16().toString('utf16le') : text.toString('ascii'));
  }
  assert.ok(postScript.includes(asset.postScriptName));
  const cmap = table(bytes, 'cmap');
  const unicodeTables: Buffer[] = [];
  for (let i = 0; i < cmap.readUInt16BE(2); i++) {
    const at = 4 + i * 8, platform = cmap.readUInt16BE(at), encoding = cmap.readUInt16BE(at + 2);
    const sub = cmap.subarray(cmap.readUInt32BE(at + 4));
    if ((platform === 0 || (platform === 3 && encoding === 1)) && sub.readUInt16BE(0) === 4) unicodeTables.push(sub);
  }
  assert.ok(unicodeTables.length > 0);
  const sample = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 ,.-−%()' + CURRENCY_CATALOG.map(row => row.symbol).join('');
  for (const sub of unicodeTables) for (const character of sample) assert.notEqual(glyph4(sub, character.codePointAt(0)!), 0, character);
});

test('native family rejection preserves saved choice, System fallback and retry without publishing a partial family', async () => {
  let fail = true;
  const manager = createFontLoadManager(async () => { if (fail) throw Error('native family API rejected'); },
    async () => { throw Error('hydration must not write'); }, () => {});
  await manager.hydrate('inter');
  assert.equal(manager.getState().persistedFont, 'inter');
  assert.equal(manager.getState().requestedFont, 'inter');
  assert.equal(manager.getState().resolvedFont, 'system');
  assert.equal(manager.getState().fontLoadStatus, 'error');
  assert.deepEqual(manager.getState().loadedFonts, ['system']);
  fail = false; await manager.retry();
  assert.equal(manager.getState().resolvedFont, 'inter');
});

test('one delayed complete-family admission precedes visible switching, duplicate requests and cached reuse', async () => {
  let finish!: () => void, calls = 0;
  const gate = new Promise<void>(resolve => { finish = resolve; });
  const writes: string[] = [];
  const manager = createFontLoadManager(async () => { calls++; await gate; }, async font => { writes.push(font); }, () => {});
  await manager.hydrate('system');
  const first = manager.select('nunito'), duplicate = manager.select('nunito');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls, 1); assert.equal(manager.getState().resolvedFont, 'system');
  finish(); await Promise.all([first, duplicate]);
  assert.equal(manager.getState().resolvedFont, 'nunito');
  await manager.select('system'); await manager.select('nunito');
  assert.equal(calls, 1); assert.deepEqual(writes, ['nunito', 'system', 'nunito']);
});
