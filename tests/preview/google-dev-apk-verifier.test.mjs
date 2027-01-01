import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { removeTemplateSigning } from '../../scripts/native/compile-mobile-qa-apk.mjs';

const script = fileURLToPath(new URL('../../scripts/native/verify-google-dev-apk.py', import.meta.url));
const android = 'http://schemas.android.com/apk/res/android';
const client = '335172208695-7n63krdhf85vrqlml9pogkt03naea6l1.apps.googleusercontent.com';
const audience = '335172208695-0uvkeflqk4g8rc9mrfsi41vdrt5rj45q.apps.googleusercontent.com';
test('both generated signing references must be removed before unsigned builds',()=>{
  const template=`android {
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            signingConfig signingConfigs.debug
        }
    }
}`;
  const output=removeTemplateSigning(template);
  assert.equal(output.match(/signingConfig null/g)?.length,2);
  assert.doesNotMatch(output,/signingConfigs|storePassword|keystore/);
  for(const invalid of [output,template.replace('debug.keystore','other'),template.replace('signingConfig signingConfigs.debug',''),
    template+'\nstoreFile file("other")',template+'\nsigningConfig null']) assert.throws(()=>removeTemplateSigning(invalid));
});
test('unsigned input, complete payload comparison and single V2 certificate admission use no signing keys',()=>{
  const check=spawnSync('python3',['-I','-B','-c',String.raw`
import runpy,sys,tempfile,zipfile
from pathlib import Path
v=runpy.run_path(sys.argv[1])
sign=runpy.run_path(str(Path(sys.argv[1]).with_name('sign-google-dev-apk.py')))
def denied(fn,value):
    try: fn(value)
    except ValueError: return
    raise AssertionError('accepted an invalid fixture')
report='\n'.join(['Verified using v1 scheme (JAR signing): false',
 'Verified using v2 scheme (APK Signature Scheme v2): true',
 'Verified using v3 scheme (APK Signature Scheme v3): false',
 'Number of signers: 1','V2 Signer: certificate SHA-1 digest: '+v['CERT_SHA1'],
 'V2 Signer: certificate SHA-256 digest: '+v['CERT_SHA256']])
verify=v['verify_dedicated_signature']
verify(report)
for changed in [report.replace('signers: 1','signers: 2'), report.replace('false','true'),
                report.replace(v['CERT_SHA256'],'a'*64), report+'\n'+report]:
    denied(verify,changed)
with tempfile.TemporaryDirectory() as temp:
    def apk(name,entry,content):
        path=Path(temp)/name
        with zipfile.ZipFile(path,'x') as z:
            z.writestr('classes.dex','synthetic')
            z.writestr(entry,content)
        return path
    original=apk('first.apk','META-INF/module','original')
    changed=apk('second.apk','META-INF/module','changed')
    v['verify_unsigned'](original)
    assert sign['payload'](original)!=sign['payload'](changed)
    denied(v['verify_unsigned'],apk('signed.apk','META-INF/T.SF','entry'))
    denied(v['verify_unsigned'],apk('block.apk','last','APK Sig Block 42'))
    with zipfile.ZipFile(original) as clean:
        v['verify_sensitive_entries'](clean)
    for i,name in enumerate(['assets/expo-root.pem','asset/local.sqlite3','app/.env.local','test.pkcs12','google-services.json']):
        with zipfile.ZipFile(apk(str(i)+'.apk',name,'synthetic')) as blocked:
            denied(v['verify_sensitive_entries'],blocked)
`,script],{encoding:'utf8',timeout:10000});
  assert.equal(check.status,0,check.stderr);
});
const valid = `<?xml version="1.0"?><manifest xmlns:android="${android}" package="com.tanik">
  <application android:debuggable="true" android:allowBackup="false" android:fullBackupContent="@xml/secure_store_backup_rules"
    android:dataExtractionRules="@xml/secure_store_data_extraction_rules">
    <meta-data android:name="com.tanik.backup.GOOGLE_CLIENT" android:value="${client}" />
    <meta-data android:name="com.tanik.backup.GOOGLE_AUDIENCE" android:value="${audience}" />
    <meta-data android:name="com.tanik.backup.GOOGLE_DEVELOPMENT" android:value="true" />
  </application></manifest>`;
const resources = '    resource 0x7f140006 xml/secure_store_backup_rules\n' +
  '      () (file) res/xml/secure_store_backup_rules.xml type=XML\n' +
  '    resource 0x7f140007 xml/secure_store_data_extraction_rules\n' +
  '      () (file) res/xml/secure_store_data_extraction_rules.xml type=XML\n';
const code = `import importlib.util,sys
spec=importlib.util.spec_from_file_location('verifier',sys.argv[1])
module=importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
module.verify_manifest(sys.stdin.readline(),sys.stdin.read())`;
function check(xml, table = resources) {
  return spawnSync('python3', ['-B', '-c', code, script],
    { input: xml.replace(/\n/g, '') + '\n' + table, encoding: 'utf8', timeout: 5000 });
}
const secureCode = `import importlib.util,json,sys
spec=importlib.util.spec_from_file_location('verifier',sys.argv[1])
module=importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
module.verify_securestore_xml(*json.load(sys.stdin))`;
function checkSecure(backup, transfer) {
  return spawnSync('python3', ['-B', '-c', secureCode, script],
    { input: JSON.stringify([backup, transfer]), encoding: 'utf8', timeout: 5000 });
}

test('Google manifest verification binds each exact public value to one metadata name', () => {
  assert.equal(check(valid).status, 0);
  for (const invalid of [
    valid.replace('android:allowBackup="false"', ''),
    valid.replace('android:allowBackup="false"', 'android:allowBackup="true"'),
    valid.replace('<application ', '<application android:backupAgent="test.Agent" '),
    valid.replace(client, 'wrong.apps.googleusercontent.com'),
    valid.replace(audience, 'wrong.apps.googleusercontent.com'),
    valid.replace('android:debuggable="true"', 'android:debuggable="false"'),
    valid.replace('android:fullBackupContent=', 'android:otherBackup='),
    valid.replace('@xml/secure_store_backup_rules', '@xml/unrelated_backup_rules'),
    valid.replace('@xml/secure_store_data_extraction_rules', '@xml/unrelated_transfer_rules'),
    valid.replace('package="com.tanik"', 'package="other.app"'),
    valid.replace('</application>', `<meta-data android:name="com.tanik.backup.GOOGLE_CLIENT" android:value="${client}" /></application>`),
    valid.replace(client, 'wrong.apps.googleusercontent.com').replace('</application>',
      `<meta-data android:name="unrelated" android:value="${client}" /></application>`),
  ]) assert.notEqual(check(invalid).status, 0);
});

test('compiled manifest references resolve to the exact packaged SecureStore resources', () => {
  const compiled = valid.replace('@xml/secure_store_backup_rules', '@ref/0x7f140006')
    .replace('@xml/secure_store_data_extraction_rules', '@ref/0x7f140007');
  const checkCompiled = check;
  assert.equal(checkCompiled(compiled, resources).status, 0);
  assert.notEqual(checkCompiled(compiled, resources.replace('xml/secure_store_backup_rules', 'xml/unrelated_backup_rules')).status, 0);
  assert.notEqual(checkCompiled(compiled, resources.replace('xml/secure_store_data_extraction_rules', 'xml/unrelated_transfer_rules')).status, 0);
  assert.notEqual(checkCompiled(compiled.replace('0x7f140006', '0x7f140008'), resources).status, 0);
  assert.notEqual(checkCompiled(compiled, resources.replace('    resource 0x7f140007',
    '      (v31) (file) res/xml-v31/secure_store_backup_rules.xml type=XML\n    resource 0x7f140007')).status, 0);
  assert.notEqual(checkCompiled(compiled, resources.replace('res/xml/secure_store_data_extraction_rules.xml type=XML',
    'res/xml-v31/secure_store_data_extraction_rules.xml type=XML')).status, 0);
  assert.notEqual(check(valid, resources.replace('    resource 0x7f140007',
    '      (v31) (file) res/xml-v31/secure_store_backup_rules.xml type=XML\n    resource 0x7f140007')).status, 0);
});

test('Release Google SDK isolation rejects a prohibited coordinate at another version', () => {
  const withGraphs = `import importlib.util,sys\nspec=importlib.util.spec_from_file_location('verifier',sys.argv[1])\nmodule=importlib.util.module_from_spec(spec)\nspec.loader.exec_module(module)\nmodule.verify_google_dependency_isolation(sys.argv[2],sys.argv[3])`;
  const release = 'releaseRuntimeClasspath - Runtime\n+--- project :expo\nBUILD SUCCESSFUL\n';
  const debug = 'debugRuntimeClasspath - Runtime\n+--- project :expo\n' +
    'androidx.credentials:credentials:1.6.0\n' +
    'androidx.credentials:credentials-play-services-auth:1.6.0\n' +
    'com.google.android.libraries.identity.googleid:googleid:1.2.0\n' +
    'com.google.android.gms:play-services-auth:21.1.1 -> 22.0.0\nBUILD SUCCESSFUL\n';
  const checkGraphs = (release, candidate = debug) => spawnSync('python3', ['-B', '-c', withGraphs, script, candidate, release],
    { encoding: 'utf8', timeout: 5000 });
  assert.equal(checkGraphs(release).status, 0);
  for (const invalid of ['BUILD SUCCESSFUL\n', release + 'some:other:1 FAILED\n', release + release]) {
    assert.notEqual(checkGraphs(invalid).status, 0);
  }
  for (const invalid of [debug + 'other:library:1 FAILED\n', debug.replace('22.0.0', '22.0.1'),
    debug.replace('1.2.0', '1.2.0 -> 1.2.1'), debug.replace('1.6.0', '1.6.01')]) {
    assert.notEqual(checkGraphs(release, invalid).status, 0);
  }
  assert.notEqual(checkGraphs(release + 'com.google.android.gms:play-services-auth:22.0.1\n').status, 0);
  assert.notEqual(checkGraphs(release + 'com.google.android.gms:play-services-auth -> 22.0.1\n').status, 0);
});

test('SecureStore exclusion must occur in full backup, cloud backup and device transfer separately', () => {
  const excluded = '<exclude domain="sharedpref" path="SecureStore" />';
  const backup = `<full-backup-content>${excluded}</full-backup-content>`;
  const transfer = `<data-extraction-rules><cloud-backup>${excluded}</cloud-backup>
    <device-transfer>${excluded}</device-transfer></data-extraction-rules>`;
  assert.equal(checkSecure(backup, transfer).status, 0);
  for (const [badBackup, badTransfer] of [
    [backup.replace('sharedpref', 'file'), transfer],
    [backup, transfer.replaceAll('device-transfer', 'other-transfer')],
    [backup, transfer.replace('<cloud-backup>', '<cloud-backup><include domain="sharedpref" path="SecureStore" />')],
    [backup, transfer.replace('<device-transfer>', `<device-transfer>${excluded}`)],
    [backup.replace(excluded, `<include domain="sharedpref" path="SecureStore" />`), transfer],
  ]) assert.notEqual(checkSecure(badBackup, badTransfer).status, 0);
});
