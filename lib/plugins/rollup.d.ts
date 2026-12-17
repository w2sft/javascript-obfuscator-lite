import type { PluginOptions } from './types';

declare function createRollupPlugin(options?: PluginOptions): any;

export default createRollupPlugin;
export { createRollupPlugin };
