import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { prepareNativeResponseLossDiagnostic } from '../../scripts/native/prepare-native-response-loss-diagnostic.mjs';
import { applyNativeResponseLossPatch, verifyNativeResponseLossPatch, patchNativeSources, patchInputDigest, SQLITE_PIN, CORE_PIN, NRL_MODE } from '../../scripts/native/apply-native-response-loss-patch.mjs';

const paths = ['scripts/native/prepare-native-response-loss-diagnostic.mjs','scripts/native/apply-native-response-loss-patch.mjs','scripts/native/native-response-loss-android.kt.txt','scripts/native/native-response-loss-entry.tsx.txt','tests/native/account-native-response-loss-fixture.ts'];
const source = path => readFileSync(new URL('../../' + path,import.meta.url));
function repository(t) {
  const dir = mkdtempSync(join(tmpdir(),'nrl-prep-test-'));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  const root = join(dir,'repo'); mkdirSync(root);
  const git = (...args) => execFileSync('git',['-C',root,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  git('init','-q');
  const write = (path,contents) => { const file = join(root,path); mkdirSync(dirname(file),{recursive:true}); writeFileSync(file,contents); };
  const commit = () => { git('add','.'); git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','-c','commit.gpgsign=false','-c','core.hooksPath=/dev/null','commit','-qm','synthetic NRL source'); return git('rev-parse','HEAD'); };
  for (const path of paths) write(path,source(path));
  const versions = {expo:'58.1.2',react:'19.3.0','react-native':'0.88.2','expo-application':'58.1.2','expo-sqlite':SQLITE_PIN.version,'expo-modules-core':CORE_PIN.version,typescript:'6.0.3','@types/node':'24.19.4','@types/react':'19.3.3'};
  const lock = {packages:Object.fromEntries(Object.entries(versions).map(([name,version])=>['node_modules/'+name,{version}]))};
  lock.packages['node_modules/expo-sqlite'].integrity = SQLITE_PIN.integrity;
  lock.packages['node_modules/expo-modules-core'].integrity = CORE_PIN.integrity;
  write('package-lock.json',JSON.stringify(lock));
  for (const path of ['app.config.js','app.json','eas.json','.env','src/app/index.tsx','scripts/native/storage-diagnostic-entry.tsx.txt']) write(path,'unrelated synthetic input');
  const sha = commit();
  return {dir,root,git,write,commit,sha,lock};
}
test('NRL generator is a separate committed-only Android app; stock files and dirty inputs excluded',t=>{
  const f=repository(t);
  f.write(paths[2],'dirty helper'); f.write(paths[3],'dirty entry');
  const out=prepareNativeResponseLossDiagnostic(f.root,f.sha,f.dir);
  const app=JSON.parse(readFileSync(join(out,'app.json'),'utf8')).expo;
  const manifest=JSON.parse(readFileSync(join(out,'native-response-loss-manifest.json'),'utf8'));
  const pkg=JSON.parse(readFileSync(join(out,'package.json'),'utf8'));
  assert.equal(app.android.package,'com.tanik.tkstoragediagnostic.r'+f.sha.slice(0,12));
  assert.deepEqual(app.platforms,['android']); assert.equal(app.ios,undefined);
  assert.deepEqual(app.updates,{enabled:false});
  assert.deepEqual(app.plugins,[['expo-sqlite',{useSQLCipher:true}]]);
  assert.equal(pkg.name,'tk-money-native-response-loss-diagnostic');
  assert.equal(pkg.dependencies['expo-sqlite'],SQLITE_PIN.version);
  assert.deepEqual(readFileSync(join(out,'index.tsx')),source(paths[3]));
  assert.deepEqual(readFileSync(join(out,'native-response-loss-android.kt.txt')),source(paths[2]));
  assert.deepEqual(readFileSync(join(out,paths[4])),source(paths[4]));
  assert.equal(manifest.source,f.sha); assert.equal(manifest.mode,NRL_MODE);
  assert.equal(manifest.patchDigest,patchInputDigest(source(paths[2]),source(paths[1])));
  assert.match(readFileSync(join(out,'build-source.ts'),'utf8'),new RegExp(manifest.patchDigest));
  for(const path of ['.git','.env','eas.json','app.config.js','src','android','ios','node_modules','package-lock.json','native-response-loss-patch-receipt.json','native-response-loss-preimages']) assert.equal(existsSync(join(out,path)),false,path);
  assert.notEqual(prepareNativeResponseLossDiagnostic(f.root,f.sha,f.dir),out);
});
test('NRL generator rejects wrong SHA, inside-repo scratch, missing inputs and lock drift',t=>{
  const f=repository(t);
  for(const sha of ['main','0'.repeat(40)]) assert.throws(()=>prepareNativeResponseLossDiagnostic(f.root,sha,f.dir));
  assert.throws(()=>prepareNativeResponseLossDiagnostic(f.root,f.sha,f.root));
  const before=readdirSync(f.dir);
  f.lock.packages['node_modules/expo-modules-core'].integrity='wrong';
  f.write('package-lock.json',JSON.stringify(f.lock));
  const bad=f.commit(); assert.throws(()=>prepareNativeResponseLossDiagnostic(f.root,bad,f.dir));
  assert.deepEqual(readdirSync(f.dir),before);
  f.lock.packages['node_modules/expo-modules-core'].integrity=CORE_PIN.integrity;
  f.write('package-lock.json',JSON.stringify(f.lock)); f.git('rm',paths[2]);
  const missing=f.commit(); assert.throws(()=>prepareNativeResponseLossDiagnostic(f.root,missing,f.dir));
  assert.deepEqual(readdirSync(f.dir),before);
});
test('NRL patch rejects non-generated scope and wrong installed preimage without changing native files',t=>{
  const f=repository(t);
  assert.throws(()=>applyNativeResponseLossPatch(f.root));
  const out=prepareNativeResponseLossDiagnostic(f.root,f.sha,f.dir);
  const write=(path,data)=>{const file=join(out,path);mkdirSync(dirname(file),{recursive:true});writeFileSync(file,data);};
  write('package-lock.json',JSON.stringify(f.lock));
  write('node_modules/expo-sqlite/package.json',JSON.stringify({version:SQLITE_PIN.version}));
  write('node_modules/expo-modules-core/package.json',JSON.stringify({version:CORE_PIN.version}));
  const base='node_modules/expo-sqlite/android/src/main/java/expo/modules/sqlite/';
  write(base+'NativeDatabase.kt','wrong installed native source'); write(base+'SQLiteModule.kt','wrong module source');
  assert.throws(()=>applyNativeResponseLossPatch(out),/NRL patch admission blocked/);
  assert.equal(readFileSync(join(out,base+'NativeDatabase.kt'),'utf8'),'wrong installed native source');
  assert.equal(readFileSync(join(out,base+'SQLiteModule.kt'),'utf8'),'wrong module source');
  for(const path of [base+'NrlDiagnostic.kt','native-response-loss-preimages','native-response-loss-patch-receipt.json']) assert.equal(existsSync(join(out,path)),false);
  assert.throws(()=>verifyNativeResponseLossPatch(out));
});
test('pure patch transformation is deterministic and rejects missing/repeated anchors',()=>{
  // Synthetic excerpts exercise the transformer; real whole-file upstream hashes
  // are required by applyNativeResponseLossPatch, not bypassed by this unit test.
  const db=[
    '  suspend fun execAsync(source: String): Unit = io { exec(source) }',
    '  suspend fun closeAsync(): Unit = io { module.closeDatabaseIfNeeded(connection) }',
    '  fun closeSync(): Unit = module.closeDatabaseIfNeeded(connection)',
    '  fun interruptSync() {',
    'private fun isInTransaction(): Boolean {',
    'private fun exec(source: String) {',
    'private fun serialize(databaseName: String): ByteArray {',
    'private fun prepare(statement: NativeStatement, source: String) {',
    'private fun loadExtension(libPath: String, entryPoint: String?) {',
    'io { session.create(connection, dbName) }',
    'fun createSessionSync(session: NativeSession, dbName: String): Unit =\n    session.create(connection, dbName)',
  ].join('\n');
  const mod=[
    '  override fun onDestroy() {\n    for (connection in removeAllCachedDatabases()) {',
    '  // region JavaScript members',
    '  ): DatabaseConnection {\n    val connection: DatabaseConnection',
    '    addCachedDatabase(connection)\n    return connection',
    '  private fun ensureDatabasePathExists(databasePath: String): String {',
    '  private fun deleteDatabase(databasePath: String) {',
    '      val dbFile = File(ensureDatabasePathExists(databasePath))',
    '    destDatabase.maybeThrowForClosed()\n    sourceDatabase.maybeThrowForClosed()',
  ].join('\n');
  const template=source(paths[2]).toString('utf8');
  const manifest={source:'a'.repeat(40),appId:'com.tanik.tkstoragediagnostic.r'+'a'.repeat(12),patchDigest:'b'.repeat(64)};
  const p=patchNativeSources(db,mod,template,manifest);
  assert.deepEqual(p,patchNativeSources(db,mod,template,manifest));
  assert.match(p.nativeDatabase,/io \{ NrlDiagnostic\.commitAndWitness\(connection\) \}[\s\S]*?kotlinx\.coroutines\.awaitCancellation\(\)[\s\S]*?finally \{\s*NrlDiagnostic\.invalidate\(\)/);
  assert.match(p.sqliteModule,/NrlDiagnostic\.beforeOpen/); assert.match(p.sqliteModule,/NrlDiagnostic\.afterOpen/);
  assert.match(p.helper,/val rc = connection\.ref\.sqlite3_exec\("COMMIT;"\)/);
  assert.match(p.helper,/rc == NativeDatabaseBinding\.SQLITE_OK && connection\.ref\.sqlite3_get_autocommit\(\) == 1/);
  assert.match(p.helper,/Os\.link\(temp\.path, dst\.path\)/);
  assert.match(p.helper,/Os\.fsync\(fd\)/);
  assert.doesNotMatch(p.helper,/__NRL_[A-Z_]+__/);
  assert.throws(()=>patchNativeSources(db+'\n'+db,mod,template,manifest));
  assert.throws(()=>patchNativeSources(db,mod.replace('override fun onDestroy()','override fun other()'),template,manifest));
  assert.throws(()=>patchNativeSources(p.nativeDatabase,p.sqliteModule,template,manifest));
  assert.notEqual(patchInputDigest(source(paths[2]),source(paths[1])),patchInputDigest('changed',source(paths[1])));
});
test('stock generator, stock entry and protected build workflow do not select NRL',()=>{
  for(const path of ['scripts/native/prepare-storage-diagnostic.mjs','scripts/native/storage-diagnostic-entry.tsx.txt','.github/workflows/storage-diagnostic-apk.yml'])
    assert.doesNotMatch(source(path).toString('utf8'),/prepare-native-response-loss|apply-native-response-loss|nrlStatusSync|NrlDiagnostic/);
});

test('NRL native witness source explicitly owns and closes each raw descriptor',()=>{
  const helper=source(paths[2]).toString('utf8');
  const publish=helper.slice(helper.indexOf('private fun publish('),helper.indexOf('private fun readExact('));
  const read=helper.slice(helper.indexOf('private fun readExact('),helper.indexOf('fun invalidate()'));
  assert.doesNotMatch(helper,/File(?:Input|Output)Stream/);
  assert.match(publish,/Os\.open\(temp\.path,[\s\S]*?try \{[\s\S]*?Os\.write\(fd,[\s\S]*?Os\.fsync\(fd\)\s*\} finally \{ Os\.close\(fd\) \}[\s\S]*?Os\.link\(temp\.path, dst\.path\)/);
  assert.match(read,/Os\.open\(file\.path,[\s\S]*?try \{[\s\S]*?Os\.fstat\(fd\)[\s\S]*?Os\.read\(fd,[\s\S]*?check\(Os\.read\(fd, ByteArray\(1\), 0, 1\) == 0\)[\s\S]*?\} finally \{ Os\.close\(fd\) \}/);
  assert.match(helper,/private fun syncDirectory[\s\S]*?try \{ Os\.fsync\(fd\) \} finally \{ Os\.close\(fd\) \}/);
});
test('NRL source serializes native witness and observation publication against terminal revocation',()=>{
  const helper=source(paths[2]).toString('utf8');
  const invalidate=helper.slice(helper.indexOf('fun invalidate()'),helper.indexOf('fun reserve('));
  const commit=helper.slice(helper.indexOf('fun commitAndWitness('),helper.indexOf('fun confirmObserved('));
  const confirm=helper.slice(helper.indexOf('fun confirmObserved('),helper.indexOf('fun beginClose('));
  assert.match(invalidate,/invalidated = true\s*phase = "blocked"[\s\S]*?synchronized\(publicationLock\) \{[\s\S]*?publish\(dir, INVALID, "blocked"\)[\s\S]*?Os\.unlink\(File\(dir, OBSERVED\)\.path\)/);
  assert.match(commit,/synchronized\(publicationLock\) \{\s*synchronized\(this\) \{ check\(phase == "committing" && !invalidated\) \}\s*publish\(dir, WITNESS, text\)\s*synchronized\(this\) \{ check\(phase == "committing" && !invalidated\); marker = text; phase = "held" \}/);
  assert.match(confirm,/synchronized\(publicationLock\) \{\s*synchronized\(this\) \{ check\(phase == "held" && !invalidated\) \}[\s\S]*?publish\(dir, OBSERVED, text\)\s*synchronized\(this\) \{ check\(phase == "held" && !invalidated\); phase = "observed" \}/);
  // Source-contract assertions only; Android filesystem and coroutine behavior
  // still require generated-project compilation and native acceptance.
});
