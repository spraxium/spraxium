import { type PluginSchema, PluginSchemaType as Type } from '@spraxium/core';

const id = { type: Type.String, minLength: 1 } satisfies PluginSchema;

export const signalSchema: PluginSchema = {
  type: Type.Object,

  properties: {
    channelId: { anyOf: [id, { type: Type.Array, items: id, minItems: 1 }] },
    allowedWebhookIds: { type: Type.Array, items: id },
    hmacSecret: { type: Type.String, minLength: 1 },
    deleteAfterProcessing: { type: Type.Boolean },
    debug: { type: Type.Boolean },

    persistNonces: {
      anyOf: [
        { type: Type.Boolean },
        {
          type: Type.Object,
          properties: {
            path: { type: Type.String },
            store: { type: Type.Object },
          },
          additionalProperties: false,
        },
        {
          type: Type.Object,

          properties: {
            type: { const: 'redis' },
            host: { type: Type.String },
            port: { type: Type.Integer, minimum: 1, maximum: 65535 },
            username: { type: Type.String },
            password: { type: Type.String },
            db: { type: Type.Integer, minimum: 0 },
            tls: { type: Type.Boolean },
            keyPrefix: { type: Type.String },
          },

          required: ['type'],
          additionalProperties: false,
        },
      ],
    },
  },

  required: ['channelId', 'allowedWebhookIds', 'hmacSecret'],
  additionalProperties: false,
};
