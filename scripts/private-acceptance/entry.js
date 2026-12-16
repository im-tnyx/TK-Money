// Never run consent, storage, network or enrollment at entry evaluation.
if (__DEV__ && process.env.EXPO_PUBLIC_TANIK_DBR07C_PRIVATE === '1') {
  require('./runner').registerPrivateAcceptance();
}
require('expo-router/entry');
