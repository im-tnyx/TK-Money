import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import cp from 'node:child_process';import {fileURLToPath} from 'node:url';
// Host JVM contract tests only. Tool jars are supplied by the operator, not app dependencies.
const here=path.dirname(fileURLToPath(import.meta.url)),root=path.resolve(here,'../..'),jars=process.env.INVENTORY_TEST_JARS,javaHome=process.env.JAVA_HOME;
if(!jars||!javaHome)throw Error('Set JAVA_HOME and INVENTORY_TEST_JARS (Kotlin compiler/runtime and kxml2 jars).');
const tempRoot=fs.realpathSync(os.tmpdir()),build=fs.mkdtempSync(path.join(tempRoot,'pr47-presence-'));
const exe=n=>path.join(javaHome,'bin',n+(process.platform==='win32'?'.exe':'')),run=(cmd,args)=>cp.execFileSync(cmd,args,{encoding:'utf8',stdio:['ignore','pipe','pipe'],maxBuffer:8e6,cwd:build});
try{
  const files=[];function walk(p){for(const e of fs.readdirSync(p,{withFileTypes:true})){const f=path.join(p,e.name);if(e.isDirectory())walk(f);else if(f.endsWith('.java'))files.push(f);}}
  walk(path.join(here,'stubs'));files.push(path.join(here,'BackupPresenceContract.java'),path.join(here,'InventoryTest.java'));
  run(exe('javac'),['-cp',jars,'-d',build,...files]);
  const source=process.argv[2]||path.join(root,'modules/backup-google/android/src/debug/java/com/tanik/backup/google/BackupPresence.kt');
  run(exe('java'),['-Djava.io.tmpdir='+build,'-cp',jars,'org.jetbrains.kotlin.cli.jvm.K2JVMCompiler','-no-stdlib','-no-reflect','-jvm-target','17','-classpath',build+path.delimiter+jars,'-d',build,source]);
  const runtime=build+path.delimiter+jars;
  process.stdout.write(run(exe('java'),['-Djava.io.tmpdir='+build,'-cp',runtime,'InventoryTest']));
  process.stdout.write(run(exe('java'),['-Djava.io.tmpdir='+build,'-cp',runtime,'BackupPresenceContract',process.argv[3]||'corrected']));
}catch(e){process.stderr.write(e.stdout||'');process.stderr.write(e.stderr||'');throw e;}
finally{
  const target=path.resolve(build);
  if(path.dirname(target)!==tempRoot||!path.basename(target).startsWith('pr47-presence-'))throw Error('Unexpected fixture cleanup target');
  fs.rmSync(target,{recursive:true,force:true});
}
