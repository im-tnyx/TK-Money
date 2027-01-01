const { getDefaultConfig } = require('expo/metro-config');
const { selectEntry } = require('./scripts/private-acceptance/metro-entry.cjs');
const config = getDefaultConfig(__dirname);
const normal = config.server.rewriteRequestUrl;
config.server.rewriteRequestUrl = url => selectEntry(normal(url), process.env);
module.exports = config;
