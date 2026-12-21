// Server-only selector. Production and ordinary startup use Expo's original entry.
exports.selectEntry = (url, env) => {
  if (env.TANIK_DBR07C_PRIVATE !== '1' || env.EXPO_PUBLIC_TANIK_DBR07C_PRIVATE !== '1' || env.NODE_ENV === 'production') return url;
  const u = new URL(url, 'http://localhost');
  if (u.searchParams.get('dev') !== 'true' || u.searchParams.get('platform') !== 'android' ||
      !u.pathname.endsWith('/node_modules/expo-router/entry.bundle')) return url;
  u.pathname = '/scripts/private-acceptance/entry.bundle';
  return url.startsWith('/') ? u.pathname + u.search : u.toString();
};
