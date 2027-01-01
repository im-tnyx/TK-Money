// Executed as the disposable build identity, before either Gradle invocation.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, realpathSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { removeTemplateSigning } from './compile-mobile-qa-apk.mjs';
import { verifyInstalledNativeBaseline, verifyNativeTemplate } from './mobile-qa-native-baseline.mjs';
import { downloadPinnedGradleWrapper, pinGradleWrapper, planGradleWrapperRepair } from './prepare-mobile-qa-native.mjs';
import { validateLock } from './prepare-mobile-qa-workspace.mjs';

export function disableAndroidBackup(manifest) {
  if (manifest.match(/<application\b/g)?.length !== 1 ||
      manifest.match(/android:allowBackup=/g)?.length !== 1 ||
      !/<application\s[^>]*android:allowBackup="(?:true|false)"/.test(manifest) ||
      /android:backupAgent=/.test(manifest)) throw Error('Unexpected backup policy.');
  return manifest.replace('android:allowBackup="true"', 'android:allowBackup="false"');
}

const sha = bytes => createHash('sha256').update(bytes).digest('hex');

async function prepare() {
  const root = realpathSync('.');
  const regular = path => {
    const file = join(root, path);
    if (!lstatSync(file).isFile() || realpathSync(file) !== file || !file.startsWith(root + sep)) {
      throw Error('Expected regular build input.');
    }
    return file;
  };
  const read = path => readFileSync(regular(path));
  const lock = JSON.parse(read('package-lock.json'));
  validateLock(JSON.parse(read('package.json')), lock);
  const baseline = verifyInstalledNativeBaseline(lock, read);
  const template = regular('node_modules/expo/template.tgz');
  verifyNativeTemplate(baseline, readFileSync(template));
  if (existsSync('android') || existsSync('ios') || process.env.TANIK_BACKUP_GOOGLE_NATIVE !== '1' ||
      process.env.EXPO_NO_DOTENV !== '1' || process.env.TANIK_EXPO_GO_PREVIEW !== '0') {
    throw Error('Fresh dedicated development checkout required.');
  }
  const expo = regular('node_modules/expo/bin/cli');
  const run = args => execFileSync(process.execPath, [expo, ...args], { stdio: 'inherit', timeout: 600000 });
  run(['install', '--check']);
  run(['prebuild', '--platform', 'android', '--no-install', '--template', template]);

  const prefix = 'android/gradle/wrapper/gradle-wrapper.';
  const jar = regular(prefix + 'jar'), props = regular(prefix + 'properties');
  const plan = planGradleWrapperRepair(readFileSync(props, 'utf8'), sha(readFileSync(jar)));
  if (plan.replace) writeFileSync(jar, await downloadPinnedGradleWrapper());
  writeFileSync(props, pinGradleWrapper(plan.properties, sha(readFileSync(jar))));
  const gradle = regular('android/app/build.gradle');
  writeFileSync(gradle, removeTemplateSigning(readFileSync(gradle, 'utf8')));
  if (existsSync('android/app/debug.keystore')) unlinkSync(regular('android/app/debug.keystore'));
  const manifest = regular('android/app/src/main/AndroidManifest.xml');
  writeFileSync(manifest, disableAndroidBackup(readFileSync(manifest, 'utf8')));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await prepare();
