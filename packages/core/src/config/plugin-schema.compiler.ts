import type { PluginSchema } from './interfaces/plugin-schema.interface';
import { PluginSchemaType } from './plugin-schema-type.enum';

export class PluginSchemaCompiler {
  static compile(schema: PluginSchema, target: 'runtime' | 'manifest'): Record<string, unknown> {
    const {
      type,
      properties,
      patternProperties,
      definitions,
      items,
      additionalProperties,
      anyOf,
      oneOf,
      allOf,
      not,
      ...keywords
    } = schema;
    const result: Record<string, unknown> = { ...keywords };

    if (type === PluginSchemaType.Function) {
      if (target === 'runtime') result.spraxiumFunction = true;
      else {
        result['x-spraxium-type'] = PluginSchemaType.Function;
        result.not = {};
      }
    } else if (type !== undefined) {
      if (!Object.values(PluginSchemaType).includes(type)) throw new Error('Unknown plugin schema type.');

      result.type = type;
    }

    if (properties) result.properties = PluginSchemaCompiler.compileProperties(properties, target);
    if (patternProperties)
      result.patternProperties = PluginSchemaCompiler.compileProperties(patternProperties, target);
    if (definitions) result.definitions = PluginSchemaCompiler.compileProperties(definitions, target);

    if (items) {
      result.items =
        'length' in items
          ? PluginSchemaCompiler.compileList(items, target)
          : PluginSchemaCompiler.compile(items, target);
    }

    if (additionalProperties !== undefined) {
      result.additionalProperties =
        typeof additionalProperties === 'boolean'
          ? additionalProperties
          : PluginSchemaCompiler.compile(additionalProperties, target);
    }

    if (anyOf) result.anyOf = PluginSchemaCompiler.compileList(anyOf, target);
    if (oneOf) result.oneOf = PluginSchemaCompiler.compileList(oneOf, target);
    if (allOf) result.allOf = PluginSchemaCompiler.compileList(allOf, target);

    if (not && !(type === PluginSchemaType.Function && target === 'manifest')) {
      result.not = PluginSchemaCompiler.compile(not, target);
    }

    return result;
  }

  private static compileProperties(
    properties: Readonly<Record<string, PluginSchema>>,
    target: 'runtime' | 'manifest',
  ): Record<string, unknown> {
    const entries: Array<[string, unknown]> = [];

    for (const [key, schema] of Object.entries(properties)) {
      entries.push([key, PluginSchemaCompiler.compile(schema, target)]);
    }

    return Object.fromEntries(entries);
  }

  private static compileList(
    schemas: ReadonlyArray<PluginSchema>,
    target: 'runtime' | 'manifest',
  ): Array<Record<string, unknown>> {
    const compiled: Array<Record<string, unknown>> = [];

    for (const schema of schemas) compiled.push(PluginSchemaCompiler.compile(schema, target));

    return compiled;
  }
}
