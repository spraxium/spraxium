import { createPluginManifest } from './create-plugin-manifest.helper';
import type { PluginDefinition } from './interfaces/plugin-definition.interface';

/** Declares the default export of a package’s public plugin entry. */
export function definePlugin<Options extends object>(
  definition: Omit<PluginDefinition<Options>, 'apiVersion' | 'manifest'>,
): PluginDefinition<Options> {
  const descriptor = { ...definition, apiVersion: 1 as const };
  return Object.freeze({ ...descriptor, manifest: createPluginManifest(descriptor) });
}
