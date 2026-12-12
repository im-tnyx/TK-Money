const project = require('./config/expo-project.json');

module.exports = ({ config }) => {
  // Preserve the foundation until the existing project's public identity is supplied.
  if (!project.owner || !project.projectId) return config;
  const preview = process.env.TANIK_EXPO_GO_PREVIEW === '1';
  const { syntheticV10Preview: _discardUntrustedPreview, ...extra } = config.extra ?? {};
  return {
    ...config,
    owner: project.owner,
    slug: project.slug,
    runtimeVersion: { policy: preview ? 'sdkVersion' : 'fingerprint' },
    updates: { url: `https://u.expo.dev/${project.projectId}` },
    extra: { ...extra, eas: { projectId: project.projectId },
      ...(preview ? { syntheticV10Preview: 'tk-money-synthetic-v10-expo-go-v1' } : {}) },
    android: { ...config.android, ...(project.androidPackage ? { package: project.androidPackage } : {}) },
    ios: { ...config.ios, ...(project.iosBundleIdentifier ? { bundleIdentifier: project.iosBundleIdentifier } : {}) },
  };
};
