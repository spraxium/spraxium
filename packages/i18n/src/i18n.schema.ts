import { type PluginSchema, PluginSchemaType as Type } from '@spraxium/core';

const nonEmptyString = { type: Type.String, minLength: 1, pattern: '\\S' } satisfies PluginSchema;

export const i18nSchema: PluginSchema = {
  type: Type.Object,

  properties: {
    defaultLocale: nonEmptyString,

    references: {
      type: Type.Array,
      items: {
        type: Type.Object,
        properties: {
          name: nonEmptyString,
          path: nonEmptyString,
        },
        required: ['name', 'path'],
        additionalProperties: false,
      },
    },

    pluralRules: { type: Type.Object, additionalProperties: { type: Type.Function } },
    fallbackLocales: {
      type: Type.Object,
      additionalProperties: { type: Type.Array, items: nonEmptyString },
    },
  },

  required: ['defaultLocale', 'references'],
  additionalProperties: false,
};
