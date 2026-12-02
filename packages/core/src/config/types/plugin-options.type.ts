import type { PluginOptionsById } from '../interfaces/plugin-options-by-id.interface';

export type PluginOptions<Id extends string> = Id extends keyof PluginOptionsById
  ? PluginOptionsById[Id]
  : object;
