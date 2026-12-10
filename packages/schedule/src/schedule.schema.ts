import { type PluginSchema, PluginSchemaType as Type } from '@spraxium/core';

export const scheduleSchema: PluginSchema = {
  type: Type.Object,

  properties: {
    driver: { type: Type.Object },
    timezone: { type: Type.String, minLength: 1, pattern: '\\S' },
    defaultLockTtlMs: { type: Type.Integer, minimum: 1, maximum: 2_147_483_647 },
    disableAll: { type: Type.Boolean },
  },

  additionalProperties: false,
};
