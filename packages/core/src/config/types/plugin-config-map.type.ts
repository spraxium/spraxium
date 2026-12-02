import type { PluginOptionsById } from '../interfaces/plugin-options-by-id.interface';

export type PluginConfigMap = Readonly<Record<string, object>> & {
  readonly [Id in keyof PluginOptionsById]?: PluginOptionsById[Id];
};
