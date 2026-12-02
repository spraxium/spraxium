import type { PluginDefinition } from '../interfaces/plugin-definition.interface';

export type PluginOptionsFromDefinition<Definition> =
  Definition extends PluginDefinition<infer Options> ? Options : never;
