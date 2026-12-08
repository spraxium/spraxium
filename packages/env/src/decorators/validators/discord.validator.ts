import { MetadataHelper } from '../../utils/metadata.util';
import { BuiltInValidationRule } from '../../validator/built-in-validation.rule';
import { DiscordValueValidator } from './discord-value.validator';

const validator = new DiscordValueValidator();

/** Validates that the environment variable is a valid Discord bot token (package heuristic). */
export function IsDiscordToken(): PropertyDecorator {
  return (target: object, propertyKey: string | symbol): void => {
    const meta = MetadataHelper.getOrCreateFieldMeta(target, String(propertyKey));
    meta.rules.unshift(
      new BuiltInValidationRule({
        name: 'IsDiscordToken',
        type: 'discord-token',
        validate: (value) => validator.validateToken(value),
      }),
    );
  };
}

/** Validates that the environment variable is a valid Discord snowflake ID (uint64, 17-20 digits). */
export function IsDiscordId(): PropertyDecorator {
  return (target: object, propertyKey: string | symbol): void => {
    const meta = MetadataHelper.getOrCreateFieldMeta(target, String(propertyKey));
    meta.rules.unshift(
      new BuiltInValidationRule({
        name: 'IsDiscordId',
        type: 'discord-id',
        validate: (value, context) => validator.validateSnowflake(value, context?.secret),
      }),
    );
  };
}

/**
 * Validates that the environment variable is a valid Discord webhook URL.
 *
 * Accepted hosts: `discord.com`, `canary.discord.com`, `ptb.discord.com`, `discordapp.com`.
 * The URL must follow `/api/webhooks/{id}/{token}` (optional API version segment and query string),
 * with a valid uint64 snowflake `{id}`.
 *
 * **Mark this field as `secret`** — webhook URLs contain an embedded token.
 */
export function IsDiscordWebhookUrl(): PropertyDecorator {
  return (target: object, propertyKey: string | symbol): void => {
    const meta = MetadataHelper.getOrCreateFieldMeta(target, String(propertyKey));
    meta.rules.unshift(
      new BuiltInValidationRule({
        name: 'IsDiscordWebhookUrl',
        type: 'discord-webhook-url',
        validate: (value, context) => validator.validateWebhookUrl(value, context?.secret),
      }),
    );
  };
}

/**
 * Validates that the environment variable looks like a Discord OAuth2 client secret.
 *
 * Applies a package heuristic accepting non-empty opaque strings of 24–64 characters without whitespace.
 *
 * **Always mark this field as `secret`.**
 */
export function IsDiscordClientSecret(): PropertyDecorator {
  return (target: object, propertyKey: string | symbol): void => {
    const meta = MetadataHelper.getOrCreateFieldMeta(target, String(propertyKey));
    meta.rules.unshift(
      new BuiltInValidationRule({
        name: 'IsDiscordClientSecret',
        type: 'discord-client-secret',
        validate: (value) => validator.validateClientSecret(value),
      }),
    );
  };
}

/**
 * Validates that the environment variable is a valid Discord permission bitfield.
 *
 * Discord permissions are represented as a non-negative decimal integer string
 * that can exceed 32 bits (BigInt range). Examples: `"8"`, `"2147483647"`, `"274877906944"`.
 */
export function IsDiscordPermissions(): PropertyDecorator {
  return (target: object, propertyKey: string | symbol): void => {
    const meta = MetadataHelper.getOrCreateFieldMeta(target, String(propertyKey));
    meta.rules.unshift(
      new BuiltInValidationRule({
        name: 'IsDiscordPermissions',
        type: 'discord-permissions',
        validate: (value, context) => validator.validatePermissions(value, context?.secret),
      }),
    );
  };
}
