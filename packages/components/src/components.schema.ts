import { type PluginSchema, PluginSchemaType as Type } from '@spraxium/core';

const message: PluginSchema = {
  anyOf: [{ type: Type.String }, { type: Type.Function }],
};
const reply = {
  anyOf: [...(message.anyOf ?? []), { type: Type.Object }],
};
const errors = {
  ephemeralErrors: { type: Type.Boolean },
  onErrorReply: reply,
};
const storage: PluginSchema = {
  anyOf: [
    {
      type: Type.Object,
      properties: {
        type: { const: 'file' },
        dir: { type: Type.String },
      },
      required: ['type'],
      additionalProperties: false,
    },
    {
      type: Type.Object,
      properties: {
        type: { const: 'sqlite' },
        path: { type: Type.String },
      },
      required: ['type'],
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
        keyPrefix: { type: Type.String },
      },

      required: ['type'],
      additionalProperties: false,
    },
  ],
};

export const componentsSchema: PluginSchema = {
  type: Type.Object,

  properties: {
    button: { type: Type.Object, properties: errors, additionalProperties: false },
    select: { type: Type.Object, properties: errors, additionalProperties: false },

    modal: {
      type: Type.Object,
      properties: {
        ...errors,
        validationEmbed: { type: Type.Function },
      },
      additionalProperties: false,
    },

    errorMessages: {
      type: Type.Object,
      properties: {
        expired: message,
        restricted: message,
        payloadExpired: message,
      },
      additionalProperties: false,
    },

    onError: { type: Type.Function },

    context: {
      type: Type.Object,
      properties: {
        storage,
        defaultTtl: { type: Type.Integer, minimum: 0 },
      },
      required: ['storage'],
      additionalProperties: false,
    },
  },

  additionalProperties: false,
};
