import type { PluginDefinition } from './plugin-definition.interface';

export interface ResolvedPlugin {
  readonly definition: PluginDefinition;
  readonly options: Readonly<object>;
}
