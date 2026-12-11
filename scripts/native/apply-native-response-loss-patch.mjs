import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const NRL_MODE = 'android-native-response-loss-v1';
export const SQLITE_PIN = Object.freeze({
  version: '58.0.18',
  integrity: 'sha512-EbRG/tb4Q+M28sZUY+58TSRrj/bK3RBOoGG8xXeobOJnMuBCMhstoKZlTJpu79ydzqURO5TXdbVhqk9suh39rQ==',
  nativeDatabaseBlob: '9772139ed2052ce4b310f3d3666e995e37b82514',
  sqliteModuleBlob: '249241b4ea04f8c799e7168148412b1490ea8d25',
});
export const CORE_PIN = Object.freeze({
  version: '58.2.1',
  integrity: 'sha512-OxjaJ0/v+PbnAY0UDNa5MY2WOSt+y/ma1ctQZYxJIGnAEi5AJahZ353mlLoblCNbJDENbcxEwFRkXcqal5qGkw==',
});
const sha256 = data => createHash('sha256').update(data).digest('hex');
const blobSha = data => createHash('sha1').update('blob ' + data.length + '\0').update(data).digest('hex');
function requireState(value) { if (!value) throw new Error('NRL patch admission blocked'); }
function replaceOnce(source, anchor, replacement) {
  requireState(source.split(anchor).length === 2);
  return source.replace(anchor, replacement);
}
export function patchInputDigest(template, runner) {
  return sha256(JSON.stringify({ mode: NRL_MODE, pin: SQLITE_PIN, core: CORE_PIN, template: sha256(template), runner: sha256(runner) }));
}
/** Pure exact-anchor transformation; applyNativeResponseLossPatch separately
 * requires the whole-file upstream blob hashes before any write. */
export function patchNativeSources(native, module, template, manifest) {
  let db = native;
  let mod = module;
  db = replaceOnce(db, '  suspend fun execAsync(source: String): Unit = io { exec(source) }', `  suspend fun execAsync(source: String) {
    if (!NrlDiagnostic.claimCommit(connection, source)) {
      io { exec(source) }
      return
    }
    try {
      io { NrlDiagnostic.commitAndWitness(connection) }
      // No lock or SQLite dispatcher is held while awaiting process death.
      // This is the original native async call, not a substituted JS promise.
      kotlinx.coroutines.awaitCancellation()
    } finally {
      NrlDiagnostic.invalidate()
    }
  }`);
  db = replaceOnce(db, '  suspend fun closeAsync(): Unit = io { module.closeDatabaseIfNeeded(connection) }',
    '  suspend fun closeAsync(): Unit = io { nrlClose() }');
  db = replaceOnce(db, '  fun closeSync(): Unit = module.closeDatabaseIfNeeded(connection)', `  fun closeSync(): Unit = nrlClose()

  private fun nrlClose() {
    NrlDiagnostic.beginClose(connection)
    try {
      module.closeDatabaseIfNeeded(connection)
      NrlDiagnostic.endClose(connection)
    } catch (error: Throwable) {
      NrlDiagnostic.invalidate()
      throw error
    }
  }`);
  db = replaceOnce(db, '  fun interruptSync() {', '  fun interruptSync() {\n    NrlDiagnostic.normalOperation(connection)');
  for (const signature of [
    'private fun isInTransaction(): Boolean {',
    'private fun exec(source: String) {',
    'private fun serialize(databaseName: String): ByteArray {',
    'private fun prepare(statement: NativeStatement, source: String) {',
    'private fun loadExtension(libPath: String, entryPoint: String?) {',
  ]) db = replaceOnce(db, signature, signature + '\n    NrlDiagnostic.normalOperation(connection)');
  // Existing session and extension entrypoints are not needed by this APK.
  db = replaceOnce(db, 'io { session.create(connection, dbName) }', 'io { NrlDiagnostic.forbidDestructiveOperation() }');
  db = replaceOnce(db, 'fun createSessionSync(session: NativeSession, dbName: String): Unit =\n    session.create(connection, dbName)',
    'fun createSessionSync(session: NativeSession, dbName: String): Unit = NrlDiagnostic.forbidDestructiveOperation()');

  mod = replaceOnce(mod, '  override fun onDestroy() {\n    for (connection in removeAllCachedDatabases()) {',
    '  override fun onDestroy() {\n    NrlDiagnostic.invalidate()\n    for (connection in removeAllCachedDatabases()) {\n      if (NrlDiagnostic.holdOnDestroy(connection)) continue');
  mod = replaceOnce(mod, '  // region JavaScript members', `  // NRL debug-only native control/status. No caller-provided paths.
  @JS
  fun nrlStatusSync(): String = NrlDiagnostic.status(androidContext)

  @JS
  suspend fun nrlReserveAsync(): String = io { NrlDiagnostic.reserve(androidContext) }

  @JS
  suspend fun nrlArmAsync(): Unit = io { NrlDiagnostic.arm(androidContext) }

  @JS
  suspend fun nrlConfirmObservedAsync(): Unit = io { NrlDiagnostic.confirmObserved(androidContext) }

  @JS
  suspend fun nrlInvalidateAsync(): Unit = io { NrlDiagnostic.status(androidContext); NrlDiagnostic.invalidate() }

  @JS
  suspend fun nrlLocateAsync(): String = io { NrlDiagnostic.locate(androidContext) }

  // region JavaScript members`);
  mod = replaceOnce(mod, '  ): DatabaseConnection {\n    val connection: DatabaseConnection',
    '  ): DatabaseConnection {\n    NrlDiagnostic.beforeOpen(androidContext, databasePath, options, serializedData)\n    val connection: DatabaseConnection');
  mod = replaceOnce(mod, '    addCachedDatabase(connection)\n    return connection',
    '    NrlDiagnostic.afterOpen(connection)\n    addCachedDatabase(connection)\n    return connection');
  mod = replaceOnce(mod, '  private fun ensureDatabasePathExists(databasePath: String): String {',
    '  private fun ensureDatabasePathExists(databasePath: String): String {\n    NrlDiagnostic.ensurePath(androidContext, databasePath)');
  mod = replaceOnce(mod, '  private fun deleteDatabase(databasePath: String) {',
    '  private fun deleteDatabase(databasePath: String) {\n    NrlDiagnostic.forbidDestructiveOperation()');
  mod = replaceOnce(mod, '      val dbFile = File(ensureDatabasePathExists(databasePath))',
    '      NrlDiagnostic.forbidDestructiveOperation()\n      val dbFile = File(ensureDatabasePathExists(databasePath))');
  mod = replaceOnce(mod, '    destDatabase.maybeThrowForClosed()\n    sourceDatabase.maybeThrowForClosed()',
    '    NrlDiagnostic.forbidDestructiveOperation()\n    destDatabase.maybeThrowForClosed()\n    sourceDatabase.maybeThrowForClosed()');
  let helper = template;
  for (const [key, value] of [['__NRL_SOURCE__', manifest.source], ['__NRL_APP_ID__', manifest.appId], ['__NRL_PATCH__', manifest.patchDigest]]) {
    helper = replaceOnce(helper, key, value);
  }
  requireState(!/__NRL_[A-Z_]+__/u.test(helper));
  return { nativeDatabase: db, sqliteModule: mod, helper };
}
function exactFile(root, relative) {
  const file = join(root, relative);
  requireState(realpathSync(file) === file && file.startsWith(root + '/'));
  return file;
}
function json(file) { return JSON.parse(readFileSync(file, 'utf8')); }
function ensureOutsideGit(root) {
  // Fail closed if Git is unavailable or if the target is inside a checkout.
  execFileSync('git', ['--version'], { stdio: 'ignore' });
  let inside = false;
  try { execFileSync('git', ['-C', root, 'rev-parse', '--is-inside-work-tree'], { stdio: 'ignore' }); inside = true; }
  catch (error) { requireState(error.status === 128); }
  requireState(!inside);
}
function readInputs(project) {
  const root = realpathSync(project);
  requireState(basename(root).startsWith('tk-money-native-response-loss-'));
  ensureOutsideGit(root);
  const manifest = json(exactFile(root, 'native-response-loss-manifest.json'));
  const pkg = json(exactFile(root, 'package.json'));
  const app = json(exactFile(root, 'app.json')).expo;
  const lock = json(exactFile(root, 'package-lock.json'));
  requireState(manifest.schema === 1 && manifest.mode === NRL_MODE && /^[a-f0-9]{40}$/u.test(manifest.source) &&
    manifest.appId === 'com.tanik.tkstoragediagnostic.r' + manifest.source.slice(0,12));
  requireState(pkg.name === 'tk-money-native-response-loss-diagnostic' && pkg.dependencies['expo-sqlite'] === SQLITE_PIN.version &&
    app.android.package === manifest.appId && JSON.stringify(app.platforms) === '["android"]' && app.updates.enabled === false &&
    JSON.stringify(app.plugins) === '[["expo-sqlite",{"useSQLCipher":true}]]');
  const dep = lock.packages['node_modules/expo-sqlite'];
  requireState(dep?.version === SQLITE_PIN.version && dep?.integrity === SQLITE_PIN.integrity &&
    json(exactFile(root, 'node_modules/expo-sqlite/package.json')).version === SQLITE_PIN.version);
  const core = lock.packages['node_modules/expo-modules-core'];
  requireState(core?.version === CORE_PIN.version && core?.integrity === CORE_PIN.integrity &&
    json(exactFile(root, 'node_modules/expo-modules-core/package.json')).version === CORE_PIN.version);
  const template = readFileSync(exactFile(root, 'native-response-loss-android.kt.txt'));
  const runner = readFileSync(exactFile(root, 'apply-native-response-loss-patch.mjs'));
  requireState(manifest.patchDigest === patchInputDigest(template, runner));
  const generated = readFileSync(exactFile(root, 'build-source.ts'), 'utf8');
  requireState(generated === 'export const SOURCE_SHA = ' + JSON.stringify(manifest.source) + ';\nexport const DIAGNOSTIC_ID = ' +
    JSON.stringify(manifest.appId) + ';\nexport const PATCH_DIGEST = ' + JSON.stringify(manifest.patchDigest) + ';\n');
  const kotlin = 'node_modules/expo-sqlite/android/src/main/java/expo/modules/sqlite/';
  const nativeFile = exactFile(root, kotlin + 'NativeDatabase.kt');
  const moduleFile = exactFile(root, kotlin + 'SQLiteModule.kt');
  const helperFile = join(root, kotlin + 'NrlDiagnostic.kt');
  const reportFile = join(root, 'native-response-loss-patch-receipt.json');
  return { root, manifest, template, nativeFile, moduleFile, helperFile, reportFile, preimages: join(root,'native-response-loss-preimages') };
}
function expectedChanges(inputs, native, module) {
  requireState(blobSha(native) === SQLITE_PIN.nativeDatabaseBlob && blobSha(module) === SQLITE_PIN.sqliteModuleBlob);
  const result = patchNativeSources(native.toString('utf8'), module.toString('utf8'), inputs.template.toString('utf8'), inputs.manifest);
  return [
    { file: inputs.nativeFile, before: native, after: result.nativeDatabase },
    { file: inputs.moduleFile, before: module, after: result.sqliteModule },
    { file: inputs.helperFile, before: null, after: result.helper },
  ];
}
function expectedReceipt(inputs, changes) {
  const { root, manifest } = inputs;
  return { schema: 1, mode: NRL_MODE, source: manifest.source, appId: manifest.appId, patchDigest: manifest.patchDigest,
    pin: SQLITE_PIN, core: CORE_PIN, lockSha256: sha256(readFileSync(exactFile(root,'package-lock.json'))),
    files: changes.map(c => ({ path: c.file.slice(root.length + 1), beforeSha256: c.before ? sha256(c.before) : null, afterSha256: sha256(c.after) })) };
}
export function applyNativeResponseLossPatch(project) {
  const inputs = readInputs(project);
  requireState(!existsSync(inputs.helperFile) && !existsSync(inputs.reportFile) && !existsSync(inputs.preimages));
  const native = readFileSync(inputs.nativeFile), module = readFileSync(inputs.moduleFile);
  const changes = expectedChanges(inputs,native,module);
  // Validate every preimage/anchor before mutating any file. Preserve the exact
  // stock bytes for independent pre-build verification; never reapply a patch.
  mkdirSync(inputs.preimages);
  writeFileSync(join(inputs.preimages,'NativeDatabase.kt.orig'),native,{flag:'wx'});
  writeFileSync(join(inputs.preimages,'SQLiteModule.kt.orig'),module,{flag:'wx'});
  for (const change of changes) {
    writeFileSync(change.file,change.after,{flag:change.before?'w':'wx'});
    requireState(readFileSync(change.file,'utf8') === change.after);
  }
  const receipt = expectedReceipt(inputs,changes);
  writeFileSync(inputs.reportFile,JSON.stringify(receipt,null,2)+'\n',{flag:'wx'});
  return verifyNativeResponseLossPatch(project);
}
export function verifyNativeResponseLossPatch(project) {
  const inputs = readInputs(project);
  const native = readFileSync(exactFile(inputs.root,'native-response-loss-preimages/NativeDatabase.kt.orig'));
  const module = readFileSync(exactFile(inputs.root,'native-response-loss-preimages/SQLiteModule.kt.orig'));
  const changes = expectedChanges(inputs,native,module);
  for (const change of changes) {
    requireState(realpathSync(change.file) === change.file && readFileSync(change.file,'utf8') === change.after);
  }
  const expected = expectedReceipt(inputs,changes);
  requireState(readFileSync(exactFile(inputs.root,'native-response-loss-patch-receipt.json'),'utf8') === JSON.stringify(expected,null,2)+'\n');
  return expected;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    requireState(process.argv.length === 2 || (process.argv.length === 3 && process.argv[2] === '--verify'));
    const project = fileURLToPath(new URL('.',import.meta.url));
    console.log(JSON.stringify(process.argv[2] === '--verify' ? verifyNativeResponseLossPatch(project) : applyNativeResponseLossPatch(project)));
  } catch { console.error('NRL patch blocked; preserve generated scratch, do not build or retry.'); process.exitCode = 1; }
}
