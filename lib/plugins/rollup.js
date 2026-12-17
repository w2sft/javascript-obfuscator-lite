'use strict';

const {
  createFilter,
  normalizePluginOptions,
  obfuscateAsset,
  obfuscateAssetWithMap,
  removeSourceMapAsset,
} = require('./shared');

const PLUGIN_NAME = 'javascript-obfuscator-lite';

function createRollupPlugin(pluginOptions) {
  const normalized = normalizePluginOptions(pluginOptions);
  const filter = createFilter(normalized.include, normalized.exclude);

  return {
    name: PLUGIN_NAME,
    generateBundle(outputOptions, bundle) {
      for (const fileName of Object.keys(bundle)) {
        const chunk = bundle[fileName];
        if (!chunk || chunk.type !== 'chunk') continue;
        if (!filter(chunk.fileName || fileName)) continue;

        try {
          if (normalized.sourceMap) {
            const result = obfuscateAssetWithMap(chunk.code, fileName, normalized);
            chunk.code = result.code;
            chunk.map = result.map;
            const mapFile = fileName + '.map';
            if (bundle[mapFile]) {
              bundle[mapFile].source = JSON.stringify(result.map);
            }
          } else {
            chunk.code = obfuscateAsset(chunk.code, fileName, normalized);
            chunk.map = null;
            removeSourceMapAsset(bundle, fileName);
          }
        } catch (error) {
          if (this && typeof this.error === 'function') {
            this.error(`[javascript-obfuscator-lite] ${error.message}`);
          }
          throw error;
        }
      }
    },
  };
}

module.exports = createRollupPlugin;
module.exports.default = createRollupPlugin;
module.exports.createRollupPlugin = createRollupPlugin;
