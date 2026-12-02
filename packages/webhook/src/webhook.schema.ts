import { type PluginSchema, PluginSchemaType as Type } from '@spraxium/core';

const mentions: PluginSchema = {
  type: Type.Object,

  properties: {
    parse: { type: Type.Array, items: { enum: ['users', 'roles', 'everyone'] } },
    users: { type: Type.Array, items: { type: Type.String } },
    roles: { type: Type.Array, items: { type: Type.String } },
    repliedUser: { type: Type.Boolean },
  },

  additionalProperties: false,
};
const url = { type: Type.String, minLength: 1 } satisfies PluginSchema;

export const webhookSchema: PluginSchema = {
  type: Type.Object,

  properties: {
    webhooks: {
      type: Type.Object,
      additionalProperties: {
        anyOf: [
          url,
          {
            type: Type.Object,
            properties: {
              url,
              allowedMentions: mentions,
            },
            required: ['url'],
            additionalProperties: false,
          },
        ],
      },
    },

    globalUsername: { type: Type.String },
    globalAvatarUrl: { type: Type.String },
    onError: { type: Type.Function },
    allowedMentions: mentions,
  },

  required: ['webhooks'],
  additionalProperties: false,
};
