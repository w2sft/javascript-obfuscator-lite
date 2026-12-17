'use strict';

const { obfuscate, obfuscateWithSourceMap } = require('../core');

const DEFAULT_INCLUDE = /\.(?:m?js|cjs)$/i;

function normalizeMatchers(value) {
  if (value == null) return [];
  return Array.isArray(value) ? value : [value];
}

function matches(matcher, id) {
  if (typeof matcher === 'function') {
    return Boolean(matcher(id));
  }
  if (matcher instanceof RegExp) {
    matcher.lastIndex = 0;
    return matcher.test(id);
  }
  if (typeof matcher === 'string') {
    return id.indexOf(matcher) !== -1;
  }
  throw new TypeError('Plugin include/exclude entries must be a RegExp, string, or function.');
}

function createFilter(include, exclude) {
  const includes = normalizeMatchers(include);
  const excludes = normalizeMatchers(exclude);

  return function filter(id) {
    const included = includes.length === 0 || includes.some((matcher) => matches(matcher, id));
    if (!included) return false;
    return !excludes.some((matcher) => matches(matcher, id));
  };
}

function normalizePluginOptions(options) {
  if (options == null) options = {};
  if (typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError('Plugin options must be an object.');
  }
  if (
    options.options != null &&
    (typeof options.options !== 'object' || Array.isArray(options.options))
  ) {
    throw new TypeError('Plugin "options" must be an obfuscator options object.');
  }

  return {
    include: options.include === undefined ? DEFAULT_INCLUDE : options.include,
    exclude: options.exclude,
    options: options.options || {},
    ssr: options.ssr === true,
    sourceMap: options.sourceMap === true,
  };
}

function stripSourceMapComment(code) {
  return code
    .replace(/\n?\/\/[#@]\s*sourceMappingURL=[^\n]*\s*$/, '')
    .replace(/\n?\/\*[#@]\s*sourceMappingURL=[\s\S]*?\*\/\s*$/, '');
}

function obfuscateAsset(code, fileName, pluginOptions) {
  if (Buffer.isBuffer(code)) code = code.toString('utf8');
  if (typeof code !== 'string') {
    throw new TypeError('Asset source must be a string or Buffer.');
  }

  try {
    return obfuscate(stripSourceMapComment(code), pluginOptions.options);
  } catch (error) {
    const wrapped = new Error(`Failed to obfuscate ${fileName}: ${error.message}`);
    wrapped.cause = error;
    throw wrapped;
  }
}

function obfuscateAssetWithMap(code, fileName, pluginOptions) {
  if (Buffer.isBuffer(code)) code = code.toString('utf8');
  if (typeof code !== 'string') {
    throw new TypeError('Asset source must be a string or Buffer.');
  }

  try {
    return obfuscateWithSourceMap(
      stripSourceMapComment(code),
      pluginOptions.options,
      {
        sourceFileName: fileName,
        file: fileName,
      }
    );
  } catch (error) {
    const wrapped = new Error(`Failed to obfuscate ${fileName}: ${error.message}`);
    wrapped.cause = error;
    throw wrapped;
  }
}

function removeSourceMapAsset(bundle, fileName) {
  delete bundle[fileName + '.map'];
}

module.exports = {
  createFilter,
  normalizePluginOptions,
  obfuscateAsset,
  obfuscateAssetWithMap,
  removeSourceMapAsset,
  stripSourceMapComment,
};
