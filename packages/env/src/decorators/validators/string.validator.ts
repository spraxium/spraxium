import { MetadataHelper } from '../../utils/metadata.util';
import { BuiltInValidationRule } from '../../validator/built-in-validation.rule';
import { StringValueValidator } from './string-value.validator';

const validator = new StringValueValidator();

/** Validates that the environment variable is a non-empty string. */
export function IsString(): PropertyDecorator {
  return (target: object, propertyKey: string | symbol): void => {
    const meta = MetadataHelper.getOrCreateFieldMeta(target, String(propertyKey));
    meta.rules.unshift(
      new BuiltInValidationRule({
        name: 'IsString',
        type: 'string',
        validate: (value) => validator.validateNonEmpty(value),
      }),
    );
  };
}

/** Validates that the string value has at least `min` characters. */
export function MinLength(min: number): PropertyDecorator {
  return (target: object, propertyKey: string | symbol): void => {
    const meta = MetadataHelper.getOrCreateFieldMeta(target, String(propertyKey));
    meta.rules.unshift(
      new BuiltInValidationRule({
        name: 'MinLength',
        validate: (value) => validator.validateMinLength(value, min),
      }),
    );
  };
}

/** Validates that the string value has at most `max` characters. */
export function MaxLength(max: number): PropertyDecorator {
  return (target: object, propertyKey: string | symbol): void => {
    const meta = MetadataHelper.getOrCreateFieldMeta(target, String(propertyKey));
    meta.rules.unshift(
      new BuiltInValidationRule({
        name: 'MaxLength',
        validate: (value) => validator.validateMaxLength(value, max),
      }),
    );
  };
}

/**
 * Validates that the string value matches the given regular expression.
 * Uses an internal RegExp clone so the caller's `pattern.lastIndex` is never mutated.
 * @param pattern The pattern to test against.
 * @param message Optional custom failure message.
 */
export function Matches(pattern: RegExp, message?: string): PropertyDecorator {
  const compiled = new RegExp(pattern.source, pattern.flags);
  const patternLabel = String(pattern);

  return (target: object, propertyKey: string | symbol): void => {
    const meta = MetadataHelper.getOrCreateFieldMeta(target, String(propertyKey));
    meta.rules.unshift(
      new BuiltInValidationRule({
        name: 'Matches',
        validate: (value, context) =>
          validator.validatePattern(value, compiled, patternLabel, message, context?.secret),
      }),
    );
  };
}
