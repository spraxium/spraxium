import type { IsUrlOptions } from '../../interfaces/is-url-options.interface';
import { MetadataHelper } from '../../utils/metadata.util';
import { BuiltInValidationRule } from '../../validator/built-in-validation.rule';
import { NetworkValueValidator } from './network-value.validator';

export type { IsUrlOptions };

const validator = new NetworkValueValidator();

/** Validates that the environment variable is a valid URL. */
export function IsUrl(options?: IsUrlOptions): PropertyDecorator {
  return (target: object, propertyKey: string | symbol): void => {
    const meta = MetadataHelper.getOrCreateFieldMeta(target, String(propertyKey));
    meta.rules.unshift(
      new BuiltInValidationRule({
        name: 'IsUrl',
        type: 'url',
        validate: (value, context) => validator.validateUrl(value, options, context?.secret),
      }),
    );
  };
}

/** Validates that the environment variable passes a basic email address syntax check. */
export function IsEmail(): PropertyDecorator {
  return (target: object, propertyKey: string | symbol): void => {
    const meta = MetadataHelper.getOrCreateFieldMeta(target, String(propertyKey));
    meta.rules.unshift(
      new BuiltInValidationRule({
        name: 'IsEmail',
        type: 'email',
        validate: (value, context) => validator.validateEmail(value, context?.secret),
      }),
    );
  };
}

/** Validates that the environment variable is a valid hostname or IP address. */
export function IsHost(): PropertyDecorator {
  return (target: object, propertyKey: string | symbol): void => {
    const meta = MetadataHelper.getOrCreateFieldMeta(target, String(propertyKey));
    meta.rules.unshift(
      new BuiltInValidationRule({
        name: 'IsHost',
        type: 'host',
        validate: (value, context) => validator.validateHost(value, context?.secret),
      }),
    );
  };
}

/**
 * Validates that the environment variable is a valid MongoDB connection URI
 * (`mongodb://` including replica sets / IPv6 / Unix sockets, or `mongodb+srv://` without explicit port).
 */
export function IsMongoUri(): PropertyDecorator {
  return (target: object, propertyKey: string | symbol): void => {
    const meta = MetadataHelper.getOrCreateFieldMeta(target, String(propertyKey));
    meta.rules.unshift(
      new BuiltInValidationRule({
        name: 'IsMongoUri',
        type: 'mongodb-uri',
        validate: (value) => validator.validateMongoUri(value),
      }),
    );
  };
}

/** Validates that the environment variable is a valid Redis connection URI. */
export function IsRedisUri(): PropertyDecorator {
  return (target: object, propertyKey: string | symbol): void => {
    const meta = MetadataHelper.getOrCreateFieldMeta(target, String(propertyKey));
    meta.rules.unshift(
      new BuiltInValidationRule({
        name: 'IsRedisUri',
        type: 'redis-uri',
        validate: (value) => validator.validateRedisUri(value),
      }),
    );
  };
}
