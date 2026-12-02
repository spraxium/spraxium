import { type PluginSchema, PluginSchemaType as Type } from '@spraxium/core';

export const scheduleSchema: PluginSchema = {
  type: Type.Object,

  properties: {
    driver: { type: Type.Object },
    timezone: { type: Type.String, minLength: 1 },
    defaultLockTtlMs: { type: Type.Integer, minimum: 1 },
    disableAll: { type: Type.Boolean },
  },

  additionalProperties: false,
};
