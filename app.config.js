const native = require('./config/expo-project.json');
const { resolveExpoProject } = require('./config/expo-project.cjs');

module.exports = ({ config }) => {
  const project = { ...native, ...resolveExpoProject() };
  const preview = process.env.TANIK_EXPO_GO_PREVIEW === '1';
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
  };
};
