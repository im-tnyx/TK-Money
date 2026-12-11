import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';

export const LABEL = 'storage-diagnostic-response-loss-apk';
const ROOT = 'im-tnyx/TK-Money';
const MODE = 'android-native-response-loss-v1';
const NRL = 'Lexpo/modules/sqlite/NrlDiagnostic;';
const DB = 'Lexpo/modules/sqlite/NativeDatabase;';
const MODULE = 'Lexpo/modules/sqlite/SQLiteModule;';
const BINDING = 'Lexpo/modules/sqlite/NativeDatabaseBinding;';
const PROVIDER = 'Lexpo/modules/ExpoModulesV2ModuleList;';
const OS = 'Landroid/system/Os;';
const hex40 = /^[a-f0-9]{40}$/u;
function requireState(condition, message) {
  if (!condition) throw new Error('NRL build evidence blocked: ' + message);
}
export function verifyLivePull(pr, source, base) {
  requireState(hex40.test(source) && hex40.test(base), 'invalid source/base');
  requireState(pr?.number === 31 && pr.state === 'open' && pr.draft === true &&
    pr.head?.repo?.full_name === ROOT && pr.base?.repo?.full_name === ROOT &&
    pr.head?.ref === 'feat/finance-domain-foundation' && pr.base?.ref === 'main' &&
    pr.head.sha === source && pr.base.sha === base &&
    Array.isArray(pr.labels) && pr.labels.filter(l => l?.name === LABEL).length === 1,
    'stale or unapproved live PR');
  return { number: 31, source, base, label: LABEL, draft: true };
}
export const PINNED_PACKAGES = Object.freeze([
  'expo', 'react', 'react-native', 'expo-application', 'expo-sqlite',
  'expo-modules-core', 'expo-modules-jsi', 'expo-modules-macros',
]);
/** Lock admission before npm ci and again after the build. Reject alternate
 * nested copies of the reviewed native bridge/compiler dependency chain. */
export function verifyResolvedPins(product, scratch) {
  requireState(product?.lockfileVersion === 3 && scratch?.lockfileVersion === 3 &&
    product.packages && scratch.packages, 'unsupported lock format');
  return Object.fromEntries(PINNED_PACKAGES.map(name => {
    const key = 'node_modules/' + name;
    const expected = product.packages[key];
    const actual = scratch.packages[key];
    const instances = Object.keys(scratch.packages).filter(p => p === key || p.endsWith('/' + key));
    requireState(instances.length === 1 && instances[0] === key &&
      expected && actual && /^\d+\.\d+\.\d+$/u.test(expected.version) &&
      typeof expected.integrity === 'string' && expected.integrity.startsWith('sha512-') &&
      typeof expected.resolved === 'string' && expected.resolved.startsWith('https://registry.npmjs.org/') &&
      actual.version === expected.version && actual.integrity === expected.integrity &&
      actual.resolved === expected.resolved && !actual.link, 'drift or duplicate dependency: ' + name);
    return [name, { version: actual.version, integrity: actual.integrity, resolved: actual.resolved }];
  }));
}
export const REQUIRED_TASKS = Object.freeze([
  ':expo-sqlite:compileDebugKotlin',
  ':expo-sqlite:compileDebugJavaWithJavac',
  ':expo-sqlite:buildCMakeDebug[arm64-v8a]',
  ':expo-sqlite:buildCMakeDebug[x86_64]',
  ':app:assembleDebug',
]);
export function verifyCompileLog(log) {
  const lines = log.split(/\r?\n/u);
  const tasks = REQUIRED_TASKS.map(name => {
    const matches = lines.filter(line => line === '> Task ' + name || line.startsWith('> Task ' + name + ' '));
    requireState(matches.length === 1 && matches[0] === '> Task ' + name,
      'task not freshly executed: ' + name);
    return matches[0];
  });
  const success = lines.filter(line => /^BUILD SUCCESSFUL in \S/u.test(line));
  requireState(success.length === 1 && !lines.some(line => /^BUILD FAILED/u.test(line)), 'missing successful Gradle build');
  return { tasks, result: success[0] };
}
function manifestIdentity(manifest) {
  requireState(manifest?.schema === 1 && manifest.mode === MODE &&
    hex40.test(manifest.source) && /^[a-f0-9]{64}$/u.test(manifest.patchDigest) &&
    manifest.appId === 'com.tanik.tkstoragediagnostic.r' + manifest.source.slice(0,12), 'invalid manifest identity');
  return manifest;
}
function targetClass(name) {
  return [NRL, DB, MODULE, PROVIDER].includes(name) ||
    /^Lexpo\/modules\/sqlite\/(?:NativeDatabase\$execAsync|SQLiteModule\$nrl[A-Za-z]+Async)\$[^;]+;$/u.test(name);
}
/** Parse only the relevant class/method bodies from plain dexdump -d output.
 * Ignore string tables, annotations, unrelated classes and non-instruction
 * text. Unknown output formats are an admission failure, not a fallback. */
export function createDexCollector() {
  const classes = new Map();
  let active, section = false, method, inCode = false;
  function push(line) {
    if (/^Class #\d+\b/u.test(line) || /^Processing /u.test(line) || /^Opened /u.test(line)) {
      active = undefined; section = false; method = undefined; inCode = false;
    }
    const descriptor = /^\s*Class descriptor\s*:\s*'([^']+)'\s*$/u.exec(line);
    if (descriptor) {
      const name = descriptor[1];
      active = undefined; section = false; method = undefined; inCode = false;
      if (targetClass(name)) {
        requireState(!classes.has(name), 'duplicate compiled class: ' + name);
        active = { descriptor: name, methods: [] };
        classes.set(name, active);
      }
      return;
    }
    if (!active) return;
    if (/^\s*(?:Static|Instance) fields\s*-/u.test(line)) {
      section = false; method = undefined; inCode = false; return;
    }
    if (/^\s*(?:Direct|Virtual) methods\s*-/u.test(line)) {
      section = true; method = undefined; inCode = false; return;
    }
    if (!section) return;
    const member = /^\s*#\d+\s*:\s*\(in ([^)]+)\)\s*$/u.exec(line);
    if (member) {
      method = undefined; inCode = false;
      requireState(member[1] === active.descriptor, 'unexpected member owner');
      method = { name: '', type: '', instructions: [] };
      active.methods.push(method); return;
    }
    if (!method) return;
    const name = /^\s*name\s*:\s*'([^']+)'\s*$/u.exec(line);
    const type = /^\s*type\s*:\s*'([^']+)'\s*$/u.exec(line);
    if (name) { method.name = name[1]; return; }
    if (type) { method.type = type[1]; return; }
    if (/^\s*code\s*-\s*$/u.test(line)) { inCode = true; return; }
    if (!inCode) return;
    const insn = /^\s*[0-9a-f]+:\s+[^|]*\|\s*[0-9a-f]+:\s*([a-z][a-z0-9/-]*)\s*(.*?)\s*$/u.exec(line);
    if (insn) {
      // The dump includes comments such as // method@1234. References must
      // be in instruction operands, not comments or arbitrary text.
      method.instructions.push({ op: insn[1], operands: insn[2].replace(/\s+\/\/.*$/u,'') });
      requireState(method.instructions.length <= 20000, 'oversized target method');
    }
  }
  return { push, classes };
}
function getClass(classes, name) {
  const c = classes.get(name);
  requireState(c, 'missing compiled class: ' + name);
  return c;
}
function getMethod(c, name) {
  // A synthetic/default-argument helper cannot replace the original method.
  const found = c.methods.filter(m => m.name === name);
  requireState(found.length === 1 && found[0].type.startsWith('(') &&
    found[0].instructions.length > 0, 'missing or ambiguous method body: ' + c.descriptor + '.' + name);
  return found[0];
}
function call(insn, owner, name) {
  if (!insn.op.startsWith('invoke-')) return false;
  const match = /^\{[^}]*\},\s*(L[^;]+;)\.([^:\s]+):\(/u.exec(insn.operands);
  return !!match && match[1] === owner &&
    (match[2] === name || (owner === NRL && name === 'witnessText' && match[2] === 'witnessText$default'));
}
function requireCall(instructions, owner, name, where) {
  requireState(instructions.some(i => call(i, owner, name)), 'missing call ' + owner + '.' + name + ' in ' + where);
}
function literal(insn, value) {
  return (insn.op === 'const-string' || insn.op === 'const-string/jumbo') &&
    insn.operands.endsWith(', "' + value + '"');
}
function requireLiteral(instructions, value, where) {
  requireState(instructions.some(i => literal(i, value)), 'missing native literal in ' + where);
}
/** Only follow compiler-generated coroutine/lambda classes actually created
 * by the selected entrypoint. Never accept an unrelated helper with a marker. */
function linkedInstructions(classes, c, m) {
  const prefix = c.descriptor.slice(0,-1) + '$' + m.name + '$';
  const result = [...m.instructions];
  const seen = new Set();
  for (let i = 0; i < result.length; i++) {
    const insn = result[i];
    if (insn.op !== 'new-instance') continue;
    const target = /,\s*(L[^;]+;)$/u.exec(insn.operands)?.[1];
    if (!target?.startsWith(prefix) || seen.has(target)) continue;
    seen.add(target);
    const body = getMethod(getClass(classes,target),'invokeSuspend');
    result.push(...body.instructions);
  }
  return result;
}
export function verifyNativeDex(classes, manifest) {
  const { source, appId, patchDigest } = manifestIdentity(manifest);
  const helper = getClass(classes,NRL), db = getClass(classes,DB),
    module = getClass(classes,MODULE), provider = getClass(classes,PROVIDER);
  const identity = getMethod(helper,'processIdentity');
  for (const value of [source,appId,patchDigest,MODE]) requireLiteral(identity.instructions,value,'native processIdentity');
  const commit = getMethod(helper,'commitAndWitness');
  const insns = commit.instructions;
  requireLiteral(insns,'COMMIT;','native commitAndWitness');
  const execute = insns.findIndex(i => call(i,BINDING,'sqlite3_exec'));
  requireState(execute >= 0 && insns.filter(i => call(i,BINDING,'sqlite3_exec')).length === 1 &&
    insns.slice(0,execute).some(i => call(i,BINDING,'sqlite3_get_autocommit')) &&
    insns.slice(execute+1).some(i => call(i,BINDING,'sqlite3_get_autocommit')),
    'missing compiled COMMIT/autocommit boundary');
  requireCall(insns,NRL,'publish','commitAndWitness');
  requireCall(insns,NRL,'witnessText','commitAndWitness');
  const publish = getMethod(helper,'publish');
  for (const name of ['write','fsync','close','link']) requireCall(publish.instructions,OS,name,'publish');
  const read = getMethod(helper,'readExact');
  for (const name of ['read','close']) requireCall(read.instructions,OS,name,'readExact');
  const exec = getMethod(db,'execAsync');
  requireCall(exec.instructions,NRL,'claimCommit','NativeDatabase.execAsync');
  requireCall(exec.instructions,NRL,'invalidate','NativeDatabase.execAsync');
  requireState(exec.instructions.some(i => i.op.startsWith('invoke-') &&
    /^\{[^}]*\},\s*Lkotlinx\/coroutines\/[^;]+;\.awaitCancellation:\(/u.test(i.operands)),
    'missing original async suspension');
  requireCall(linkedInstructions(classes,db,exec),NRL,'commitAndWitness','NativeDatabase.execAsync or its instantiated coroutine');
  const bridges = {
    nrlStatusSync:'status', nrlReserveAsync:'reserve', nrlArmAsync:'arm',
    nrlConfirmObservedAsync:'confirmObserved', nrlInvalidateAsync:'invalidate', nrlLocateAsync:'locate',
  };
  for (const [entry, target] of Object.entries(bridges)) {
    const method = getMethod(module,entry);
    requireCall(linkedInstructions(classes,module,method),NRL,target,'SQLiteModule.' + entry);
  }
  const registration = getMethod(provider,'getModules');
  requireState(registration.instructions.some(i => i.op === 'const-class' && i.operands.endsWith(', ' + MODULE)),
    'missing compiled v2 SQLite module provider reference');
  return {
    mode:MODE,source,appId,patchDigest,
    classes:[NRL,DB,MODULE,PROVIDER],
    methods:['processIdentity','commitAndWitness','publish','readExact','NativeDatabase.execAsync',...Object.keys(bridges),'ExpoModulesV2ModuleList.getModules'],
    evidence:'Compiled method bodies, native identity literals, COMMIT/autocommit call sites, original async suspension, native witness I/O, bridge methods and provider reference. Runtime binding, branch execution, cancellation and actual reply loss NOT RUN.',
  };
}
export function verifyDexDump(text, manifest) {
  const collector = createDexCollector();
  for (const line of text.split(/\r?\n/u)) collector.push(line);
  return verifyNativeDex(collector.classes,manifest);
}
function json(file) { return JSON.parse(readFileSync(file,'utf8')); }
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [command,...args] = process.argv.slice(2);
    let result;
    if (command === 'live' && args.length === 3) result = verifyLivePull(json(args[0]),args[1],args[2]);
    else if (command === 'pins' && args.length === 2) result = verifyResolvedPins(json(args[0]),json(args[1]));
    else if (command === 'compile' && args.length === 1) result = verifyCompileLog(readFileSync(args[0],'utf8'));
    else if (command === 'dex' && args.length === 1) {
      const collector = createDexCollector();
      for await (const line of createInterface({input:process.stdin,crlfDelay:Infinity})) collector.push(line);
      result = verifyNativeDex(collector.classes,json(args[0]));
    } else throw new Error('invalid NRL verification arguments');
    console.log(JSON.stringify(result,null,2));
  } catch(error) { console.error(error instanceof Error ? error.message : 'NRL build verification blocked'); process.exitCode = 1; }
}
