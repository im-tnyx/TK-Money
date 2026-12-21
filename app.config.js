const native = require('./config/expo-project.json');
const { resolveExpoProject } = require('./config/expo-project.cjs');

module.exports = ({ config }) => {
  const project = { ...native, ...resolveExpoProject() };
  const preview = process.env.TANIK_EXPO_GO_PREVIEW === '1';
  const googleDevelopment = process.env.TANIK_BACKUP_GOOGLE_NATIVE === '1';
  if (googleDevelopment && preview) throw new Error('Google native development cannot use Expo Go preview configuration');
  if (googleDevelopment && !['TANIK_GOOGLE_WEB_CLIENT_ID', 'TANIK_GOOGLE_ANDROID_CLIENT_ID', 'TANIK_GOOGLE_IOS_CLIENT_ID']
    .every(key => /^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(process.env[key] ?? ''))) {
    throw new Error('Owner-supplied public Google development client IDs required');
  }
  const { syntheticV10Preview: _discardUntrustedPreview, ...extra } = config.extra ?? {};
  return {
    ...config,
    owner: project.owner,
    slug: project.slug,
    runtimeVersion: { policy: preview ? 'sdkVersion' : 'fingerprint' },
    updates: { ...config.updates, url: `https://u.expo.dev/${project.projectId}` },
    extra: { ...extra, eas: { ...extra.eas, projectId: project.projectId },
      ...(preview ? { syntheticV10Preview: 'tk-money-synthetic-v10-expo-go-v1' } : {}) },
    android: { ...config.android, ...(project.androidPackage ? { package: project.androidPackage } : {}) },
    ios: { ...config.ios, ...(project.iosBundleIdentifier ? { bundleIdentifier: project.iosBundleIdentifier } : {}) },
    plugins: [...(config.plugins ?? []), ['expo-secure-store', { configureAndroidBackup: true, faceIDPermission: false }],
      ...(googleDevelopment ? [['./plugins/with-backup-google-development', { enabled: true,
        audience: process.env.TANIK_GOOGLE_WEB_CLIENT_ID, androidClientId: process.env.TANIK_GOOGLE_ANDROID_CLIENT_ID,
        iosClientId: process.env.TANIK_GOOGLE_IOS_CLIENT_ID }]] : [])],
  };
};
