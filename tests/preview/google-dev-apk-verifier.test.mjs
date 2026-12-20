import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';

const script = new URL('../../scripts/native/verify-google-dev-apk.py', import.meta.url).pathname;
const android = 'http://schemas.android.com/apk/res/android';
const client = '335172208695-7n63krdhf85vrqlml9pogkt03naea6l1.apps.googleusercontent.com';
const audience = '335172208695-0uvkeflqk4g8rc9mrfsi41vdrt5rj45q.apps.googleusercontent.com';
const valid = `<?xml version="1.0"?><manifest xmlns:android="${android}" package="com.tanik">
  <application android:debuggable="true" android:fullBackupContent="@xml/secure_store_backup_rules"
    android:dataExtractionRules="@xml/secure_store_data_extraction_rules">
    <meta-data android:name="com.tanik.backup.GOOGLE_CLIENT" android:value="${client}" />
    <meta-data android:name="com.tanik.backup.GOOGLE_AUDIENCE" android:value="${audience}" />
    <meta-data android:name="com.tanik.backup.GOOGLE_DEVELOPMENT" android:value="true" />
  </application></manifest>`;
const code = `import importlib.util,sys
spec=importlib.util.spec_from_file_location('verifier',sys.argv[1])
module=importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
module.verify_manifest(sys.stdin.read())`;
function check(xml) {
  return spawnSync('python3', ['-B', '-c', code, script], { input: xml, encoding: 'utf8', timeout: 5000 });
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
  const resources = '    resource 0x7f140006 xml/secure_store_backup_rules\n' +
    '      () (file) res/xml/secure_store_backup_rules.xml type=XML\n' +
    '    resource 0x7f140007 xml/secure_store_data_extraction_rules\n' +
    '      () (file) res/xml/secure_store_data_extraction_rules.xml type=XML\n';
  const withTable = `import importlib.util,sys\nspec=importlib.util.spec_from_file_location('verifier',sys.argv[1])\nmodule=importlib.util.module_from_spec(spec)\nspec.loader.exec_module(module)\nmodule.verify_manifest(sys.stdin.readline(),sys.stdin.read())`;
  const checkCompiled = (xml, table) => spawnSync('python3', ['-B', '-c', withTable, script],
    { input: xml.replace(/\n/g, '') + '\n' + table, encoding: 'utf8', timeout: 5000 });
  assert.equal(checkCompiled(compiled, resources).status, 0);
  assert.notEqual(checkCompiled(compiled, resources.replace('xml/secure_store_backup_rules', 'xml/unrelated_backup_rules')).status, 0);
  assert.notEqual(checkCompiled(compiled, resources.replace('xml/secure_store_data_extraction_rules', 'xml/unrelated_transfer_rules')).status, 0);
  assert.notEqual(checkCompiled(compiled.replace('0x7f140006', '0x7f140008'), resources).status, 0);
  assert.notEqual(checkCompiled(compiled, resources.replace('    resource 0x7f140007',
    '      (v31) (file) res/xml-v31/secure_store_backup_rules.xml type=XML\n    resource 0x7f140007')).status, 0);
  assert.notEqual(checkCompiled(compiled, resources.replace('res/xml/secure_store_data_extraction_rules.xml type=XML',
    'res/xml-v31/secure_store_data_extraction_rules.xml type=XML')).status, 0);
});

test('Release Google SDK isolation rejects a prohibited coordinate at another version', () => {
  const withGraphs = `import importlib.util,sys\nspec=importlib.util.spec_from_file_location('verifier',sys.argv[1])\nmodule=importlib.util.module_from_spec(spec)\nspec.loader.exec_module(module)\nmodule.verify_google_dependency_isolation(sys.argv[2],sys.argv[3])`;
  const debug = 'BUILD SUCCESSFUL\n' +
    'androidx.credentials:credentials:1.6.0\n' +
    'androidx.credentials:credentials-play-services-auth:1.6.0\n' +
    'com.google.android.libraries.identity.googleid:googleid:1.2.0\n' +
    'com.google.android.gms:play-services-auth:22.0.0\n';
  const checkGraphs = release => spawnSync('python3', ['-B', '-c', withGraphs, script, debug, release],
    { encoding: 'utf8', timeout: 5000 });
  assert.equal(checkGraphs('BUILD SUCCESSFUL\n').status, 0);
  assert.notEqual(checkGraphs('BUILD SUCCESSFUL\ncom.google.android.gms:play-services-auth:22.0.1\n').status, 0);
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
