import type { PluginOptions } from './types';

export default class JavaScriptObfuscatorLitePlugin {
  constructor(options?: PluginOptions);
  apply(compiler: any): void;
}

export { JavaScriptObfuscatorLitePlugin };
