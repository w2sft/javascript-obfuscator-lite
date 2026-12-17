'use strict';

const createRollupPlugin = require('./rollup');
const { normalizePluginOptions } = require('./shared');

function createVitePlugin(pluginOptions) {
  const normalized = normalizePluginOptions(pluginOptions);
  const plugin = createRollupPlugin(pluginOptions);
  const generateBundle = plugin.generateBundle;

  plugin.name = 'javascript-obfuscator-lite-vite';
  plugin.apply = 'build';
  plugin.enforce = 'post';

  plugin.configResolved = function configResolved(config) {
    plugin.ssrBuild = Boolean(config && config.build && config.build.ssr);
  };

  plugin.generateBundle = function viteGenerateBundle(outputOptions, bundle) {
    if (plugin.ssrBuild && !normalized.ssr) return;
    return generateBundle.call(this, outputOptions, bundle);
  };

  return plugin;
}

module.exports = createVitePlugin;
module.exports.default = createVitePlugin;
module.exports.createVitePlugin = createVitePlugin;
