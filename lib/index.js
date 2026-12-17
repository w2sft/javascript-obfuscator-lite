'use strict';

const fs = require('fs');
const path = require('path');

const { obfuscate, obfuscateWithSourceMap } = require('./core');
const { defaultOptions, normalizeOptions } = require('./options');
const { version } = require('../package.json');

/**
 * Obfuscate a file and optionally write the result to disk.
 *
 * `outputPath` may be omitted. If the second argument is an options object,
 * it is treated as options and the result is only returned.
 *
 * @param {string} inputPath
 * @param {string|object|null} [outputPath]
 * @param {object} [options]
 * @returns {string} Obfuscated JavaScript code.
 */
function obfuscateFile(inputPath, outputPath, options) {
  if (outputPath && typeof outputPath === 'object') {
    options = outputPath;
    outputPath = null;
  }

  const source = fs.readFileSync(inputPath, 'utf8');
  const result = obfuscate(source, options);

  if (outputPath) {
    fs.mkdirSync(path.dirname(path.resolve(outputPath)), { recursive: true });
    fs.writeFileSync(outputPath, result, 'utf8');
  }

  return result;
}

module.exports = {
  obfuscate,
  obfuscateWithSourceMap,
  obfuscateFile,
  defaultOptions,
  normalizeOptions,
  version,
};
