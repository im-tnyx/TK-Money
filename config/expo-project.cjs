// Public deployment identity only. Never fall back to a checked-in account/project.
function resolveExpoProject(env = process.env) {
  const required = key => {
    const value = env[key];
    if (typeof value !== 'string' || !value.trim()) throw Error(`Missing environment variable: ${key}`);
    return value.trim();
  };
  const owner = required('EXPO_OWNER');
  const slug = required('EXPO_SLUG');
  const projectId = required('EAS_PROJECT_ID');
  // Keep these values safe as Expo identifiers, URL path segments and packed data.
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}$/.test(owner)) throw Error('Invalid EXPO_OWNER');
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(slug)) throw Error('Invalid EXPO_SLUG');
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(projectId)) throw Error('Invalid EAS_PROJECT_ID');
  return { owner, slug, projectId };
}
function requireExpoProject(project, env = process.env) {
  const expected = resolveExpoProject(env);
  if (Object.keys(expected).some(key => project?.[key] !== expected[key])) throw Error('Unexpected Expo project identity.');
  return expected;
}
module.exports = { resolveExpoProject, requireExpoProject };
