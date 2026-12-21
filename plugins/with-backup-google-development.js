const { withAndroidManifest, withInfoPlist, AndroidConfig } = require('expo/config-plugins');
const identity = require('../config/expo-project.json');
const client = value => typeof value === 'string' && /^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(value);

/** Public owner-supplied configuration only. No default/mock ID, client secret or signing key access. */
module.exports = (config, options = {}) => {
  if (options.enabled !== true) return config;
  if (config.android?.package !== identity.androidPackage || config.ios?.bundleIdentifier !== identity.iosBundleIdentifier ||
    !client(options.audience) || !client(options.androidClientId) || !client(options.iosClientId) || Object.keys(options).some(k => !['enabled', 'audience', 'androidClientId', 'iosClientId'].includes(k))) {
    throw new Error('Owner-supplied Google development client configuration required');
  }
  config = withAndroidManifest(config, next => {
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(next.modResults);
    const values = { 'com.tanik.backup.GOOGLE_DEVELOPMENT': 'true', 'com.tanik.backup.GOOGLE_AUDIENCE': options.audience, 'com.tanik.backup.GOOGLE_CLIENT': options.androidClientId };
    for (const [name, value] of Object.entries(values)) {
      application['meta-data'] ??= [];
      if (application['meta-data'].some(row => row.$?.['android:name'] === name)) throw new Error('Google native configuration collision');
      application['meta-data'].push({ $: { 'android:name': name, 'android:value': value } });
    }
    return next;
  });
  return withInfoPlist(config, next => {
    const plist = next.modResults, scheme = options.iosClientId.split('.').reverse().join('.');
    for (const key of ['GIDClientID', 'GIDServerClientID', 'TanikBackupGoogleDevelopment']) if (plist[key] !== undefined) throw new Error('Google native configuration collision');
    if ((plist.CFBundleURLTypes ?? []).some(row => (row.CFBundleURLSchemes ?? []).includes(scheme))) throw new Error('Google callback configuration collision');
    plist.GIDClientID = options.iosClientId; plist.GIDServerClientID = options.audience; plist.TanikBackupGoogleDevelopment = true;
    plist.CFBundleURLTypes = [...(plist.CFBundleURLTypes ?? []), { CFBundleURLName: 'Google development backup', CFBundleURLSchemes: [scheme] }];
    return next;
  });
};
