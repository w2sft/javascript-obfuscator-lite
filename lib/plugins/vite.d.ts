import type { PluginOptions } from './types';

declare function createVitePlugin(options?: PluginOptions): any;

export default createVitePlugin;
export { createVitePlugin };
