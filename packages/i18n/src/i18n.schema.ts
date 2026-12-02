import { type PluginSchema, PluginSchemaType as Type } from '@spraxium/core';

const locale = { type: Type.String, minLength: 1 } satisfies PluginSchema;

export const i18nSchema: PluginSchema = {
  type: Type.Object,

  properties: {
    defaultLocale: locale,

    references: {
      type: Type.Array,
      items: {
        type: Type.Object,
        properties: {
          name: { type: Type.String, minLength: 1 },
          path: { type: Type.String, minLength: 1 },
        },
        required: ['name', 'path'],
        additionalProperties: false,
      },
    },

    pluralRules: { type: Type.Object, additionalProperties: { type: Type.Function } },
    fallbackLocales: {
      type: Type.Object,
      additionalProperties: { type: Type.Array, items: locale },
    },
  },

  required: ['defaultLocale', 'references'],
  additionalProperties: false,
};
