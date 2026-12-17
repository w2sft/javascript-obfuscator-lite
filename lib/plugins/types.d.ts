import type { ObfuscatorOptions } from '../index';

export type PluginMatcher = RegExp | string | ((id: string) => boolean);

export interface PluginOptions {
  /** Assets/chunks to process. Defaults to `.js`, `.mjs`, and `.cjs` files. */
  include?: PluginMatcher | PluginMatcher[];
  /** Assets/chunks to skip. */
  exclude?: PluginMatcher | PluginMatcher[];
  /** Obfuscator options passed to `obfuscate()`. */
  options?: ObfuscatorOptions;
  /** Emit a source map for each obfuscated chunk/asset. Defaults to false. */
  sourceMap?: boolean;
  /** Vite only: also obfuscate SSR output. Defaults to false. */
  ssr?: boolean;
}
