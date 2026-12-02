import type { PluginSchemaType } from '../plugin-schema-type.enum';

export interface PluginSchema {
  readonly type?: PluginSchemaType;

  readonly properties?: Readonly<Record<string, PluginSchema>>;
  readonly patternProperties?: Readonly<Record<string, PluginSchema>>;
  readonly required?: ReadonlyArray<string>;
  readonly items?: PluginSchema | ReadonlyArray<PluginSchema>;
  readonly additionalProperties?: boolean | PluginSchema;

  readonly anyOf?: ReadonlyArray<PluginSchema>;
  readonly oneOf?: ReadonlyArray<PluginSchema>;
  readonly allOf?: ReadonlyArray<PluginSchema>;
  readonly not?: PluginSchema;

  readonly enum?: ReadonlyArray<unknown>;
  readonly const?: unknown;

  readonly minimum?: number;
  readonly maximum?: number;

  readonly minLength?: number;
  readonly maxLength?: number;
  readonly minItems?: number;
  readonly maxItems?: number;
  readonly minProperties?: number;
  readonly pattern?: string;

  readonly description?: string;

  readonly $ref?: string;
  readonly definitions?: Readonly<Record<string, PluginSchema>>;
}
