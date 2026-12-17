'use strict';

const {
  createFilter,
  normalizePluginOptions,
  obfuscateAsset,
  obfuscateAssetWithMap,
} = require('./shared');

const PLUGIN_NAME = 'JavaScriptObfuscatorLitePlugin';

class JavaScriptObfuscatorLitePlugin {
  constructor(options) {
    this.pluginOptions = normalizePluginOptions(options);
  }

  apply(compiler) {
    const webpack = compiler.webpack;
    if (!webpack || !webpack.Compilation || !webpack.sources) {
      throw new Error('javascript-obfuscator-lite/webpack requires Webpack 5 or newer.');
    }

    const { Compilation, sources } = webpack;
    const filter = createFilter(
      this.pluginOptions.include,
      this.pluginOptions.exclude
    );

    compiler.hooks.thisCompilation.tap(PLUGIN_NAME, (compilation) => {
      compilation.hooks.processAssets.tap(
        {
          name: PLUGIN_NAME,
          stage: Compilation.PROCESS_ASSETS_STAGE_OPTIMIZE_INLINE,
        },
        () => {
          for (const name of Object.keys(compilation.assets)) {
            if (/\.map$/i.test(name)) continue;
            if (!filter(name)) continue;

            const asset = compilation.getAsset(name);
            if (!asset) continue;

            let code;
            try {
              code = asset.source.source();
              if (this.pluginOptions.sourceMap) {
                const result = obfuscateAssetWithMap(code, name, this.pluginOptions);
                const mapName = name.split('/').pop() + '.map';
                const mapAssetName = name + '.map';
                const mapSource = new sources.RawSource(JSON.stringify(result.map));
                const withComment = `${result.code}${result.code.endsWith('\n') ? '' : '\n'}//# sourceMappingURL=${mapName}`;
                compilation.updateAsset(name, new sources.RawSource(withComment));
                if (compilation.getAsset(mapAssetName)) {
                  compilation.updateAsset(mapAssetName, mapSource);
                } else {
                  compilation.emitAsset(mapAssetName, mapSource);
                }
              } else {
                const result = obfuscateAsset(code, name, this.pluginOptions);
                compilation.updateAsset(name, new sources.RawSource(result));
              }
            } catch (error) {
              compilation.errors.push(
                new Error(`[javascript-obfuscator-lite] ${error.message}`)
              );
              continue;
            }

            if (!this.pluginOptions.sourceMap && compilation.getAsset(name + '.map')) {
              compilation.deleteAsset(name + '.map');
            }
          }
        }
      );
    });
  }
}

module.exports = JavaScriptObfuscatorLitePlugin;
module.exports.default = JavaScriptObfuscatorLitePlugin;
module.exports.JavaScriptObfuscatorLitePlugin = JavaScriptObfuscatorLitePlugin;
