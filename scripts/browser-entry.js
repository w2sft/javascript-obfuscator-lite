'use strict';

// Browser entry point for the website build. This file is intentionally kept
// outside `lib/` so it is not included in the published npm package.
//
// Build:
//   npx browserify browser-entry.js -s JavaScriptObfuscatorLite -o javascript-obfuscator-lite.js

const { obfuscate } = require('../lib/core');
const { defaultOptions, normalizeOptions } = require('../lib/options');
const { version } = require('../package.json');

module.exports = {
  obfuscate,
  defaultOptions,
  normalizeOptions,
  version,
};
