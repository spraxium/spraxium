import type { EnumLike } from '../../types/enum-like.type';
import { MetadataHelper } from '../../utils/metadata.util';
import { BuiltInValidationRule } from '../../validator/built-in-validation.rule';
import { DataValueValidator } from './data-value.validator';

const validator = new DataValueValidator();

/** Validates that the environment variable is valid JSON and parses it. */
export function IsJson(): PropertyDecorator {
  return (target: object, propertyKey: string | symbol): void => {
    const meta = MetadataHelper.getOrCreateFieldMeta(target, String(propertyKey));
    meta.rules.unshift(
      new BuiltInValidationRule({
        name: 'IsJson',
        type: 'json',
        transform: (value) => validator.parseJson(value),
        validate: (value) => validator.validateJson(value),
      }),
    );
  };
}

/**
 * Validates that the environment variable is one of the allowed values.
 * Numeric enum values accept decimal numeric strings.
 *
 * Accepts either an explicit value array or a TypeScript enum object:
 * @example
 * enum LogLevel { Debug = 'debug', Info = 'info', Warn = 'warn' }
 *
 * @IsEnum(LogLevel)
 * logLevel!: LogLevel;
 *
 * @IsEnum(['debug', 'info', 'warn'])
 * logLevel!: string;
 */
export function IsEnum(allowedValues: ReadonlyArray<unknown> | EnumLike): PropertyDecorator {
  const values = validator.resolveEnumValues(allowedValues);
  const hasNumericValues = validator.hasNumericValues(values);

  return (target: object, propertyKey: string | symbol): void => {
    const meta = MetadataHelper.getOrCreateFieldMeta(target, String(propertyKey));
    meta.rules.unshift(
      new BuiltInValidationRule({
        name: 'IsEnum',
        transform: (value) => validator.coerceEnumValue(value, values, hasNumericValues),
        validate: (value, context) => validator.validateEnumValue(value, values, context?.secret),
      }),
    );
  };
}
