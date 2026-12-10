import { MESSAGES } from '../../constants/messages.constant';
import { MetadataHelper } from '../../utils/metadata.util';

/** Marks the field as optional; absent values will not cause a validation error. */
export function IsOptional(): PropertyDecorator {
  return (target: object, propertyKey: string | symbol): void => {
    const meta = MetadataHelper.getOrCreateFieldMeta(target, String(propertyKey));
    meta.optional = true;
  };
}

/** Masks the value in startup logs and error diagnostics, regardless of `@Env({ secret })`. */
export function Secret(): PropertyDecorator {
  return (target: object, propertyKey: string | symbol): void => {
    const meta = MetadataHelper.getOrCreateFieldMeta(target, String(propertyKey));
    meta.secret = true;
    meta.secretLocked = true;
  };
}

/** Sets a static default value, used when the environment variable is absent. */
export function Default(value: string | number | boolean): PropertyDecorator {
  return (target: object, propertyKey: string | symbol): void => {
    const meta = MetadataHelper.getOrCreateFieldMeta(target, String(propertyKey));
    meta.defaultValue = String(value);
    meta.defaultExplicit = true;
    meta.optional = true;
  };
}

/** Applies a custom transformation function to the value before validation. */
export function Transform(fn: (value: unknown) => unknown): PropertyDecorator {
  return (target: object, propertyKey: string | symbol): void => {
    const meta = MetadataHelper.getOrCreateFieldMeta(target, String(propertyKey));
    meta.rules.unshift({ name: 'Transform', transform: fn });
  };
}

/** Applies a custom validation function; return `true` or a string message on failure. */
export function Validate(fn: (value: unknown) => boolean | string): PropertyDecorator {
  return (target: object, propertyKey: string | symbol): void => {
    const meta = MetadataHelper.getOrCreateFieldMeta(target, String(propertyKey));
    meta.rules.unshift({
      name: 'Validate',
      validate: (value) => {
        const result = fn(value);
        if (result === true) return null;
        return typeof result === 'string' ? result : MESSAGES.CUSTOM_VALIDATION_FAILED;
      },
    });
  };
}
