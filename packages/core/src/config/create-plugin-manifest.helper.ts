import type { PluginDefinition } from './interfaces/plugin-definition.interface';
import type { PluginManifest } from './interfaces/plugin-manifest.interface';
import { PluginSchemaCompiler } from './plugin-schema.compiler';

/** Creates the serializable part of a plugin definition for package metadata. */
export function createPluginManifest<Options extends object>(
  definition: Omit<PluginDefinition<Options>, 'manifest'>,
): PluginManifest {
  return {
    apiVersion: definition.apiVersion,
    id: definition.id,
    schema: {
      $schema: 'http://json-schema.org/draft-07/schema#',
      ...PluginSchemaCompiler.compile(definition.schema, 'manifest'),
    },
    defaults: definition.defaults ?? {},
  };
}
