const project = require('./config/expo-project.json');

module.exports = ({ config }) => {
  // Preserve the foundation until the existing project's public identity is supplied.
  if (!project.owner || !project.projectId) return config;
  return {
    ...config,
    owner: project.owner,
    slug: project.slug,
    runtimeVersion: { policy: process.env.TANIK_EXPO_GO_PREVIEW === '1' ? 'sdkVersion' : 'fingerprint' },
    updates: { url: `https://u.expo.dev/${project.projectId}` },
    extra: { ...config.extra, eas: { projectId: project.projectId } },
    android: { ...config.android, ...(project.androidPackage ? { package: project.androidPackage } : {}) },
    ios: { ...config.ios, ...(project.iosBundleIdentifier ? { bundleIdentifier: project.iosBundleIdentifier } : {}) },
  };
};
