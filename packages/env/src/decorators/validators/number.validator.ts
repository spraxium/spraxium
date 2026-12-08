import { MetadataHelper } from '../../utils/metadata.util';
import { BuiltInValidationRule } from '../../validator/built-in-validation.rule';
import { NumericValueValidator } from './numeric-value.validator';

const validator = new NumericValueValidator();

/** Validates that the environment variable is a finite number and parses it as a float. */
export function IsNumber(): PropertyDecorator {
  return (target: object, propertyKey: string | symbol): void => {
    const meta = MetadataHelper.getOrCreateFieldMeta(target, String(propertyKey));
    meta.rules.unshift(
      new BuiltInValidationRule({
        name: 'IsNumber',
        type: 'number',
        transform: (value) => validator.parseNumber(value),
        validate: (value, context) => validator.validateNumber(value, context?.secret),
      }),
    );
  };
}

/** Validates that the environment variable is a valid safe integer and parses it. */
export function IsInteger(): PropertyDecorator {
  return (target: object, propertyKey: string | symbol): void => {
    const meta = MetadataHelper.getOrCreateFieldMeta(target, String(propertyKey));
    meta.rules.unshift(
      new BuiltInValidationRule({
        name: 'IsInteger',
        type: 'integer',
        transform: (value) => validator.parseSafeInteger(value),
        validate: (value, context) => validator.validateInteger(value, context?.secret),
      }),
    );
  };
}

/** Validates that the environment variable is a valid TCP port number (1-65535). */
export function IsPort(): PropertyDecorator {
  return (target: object, propertyKey: string | symbol): void => {
    const meta = MetadataHelper.getOrCreateFieldMeta(target, String(propertyKey));
    meta.rules.unshift(
      new BuiltInValidationRule({
        name: 'IsPort',
        type: 'port',
        transform: (value) => validator.parseSafeInteger(value),
        validate: (value, context) => validator.validatePort(value, context?.secret),
      }),
    );
  };
}

/**
 * Validates that a numeric value is at least `min`.
 * Apply after `@IsNumber()` or `@IsInteger()`.
 */
export function Min(min: number): PropertyDecorator {
  return (target: object, propertyKey: string | symbol): void => {
    const meta = MetadataHelper.getOrCreateFieldMeta(target, String(propertyKey));
    meta.rules.unshift(
      new BuiltInValidationRule({
        name: 'Min',
        validate: (value, context) => validator.validateMin(value, min, context?.secret),
      }),
    );
  };
}

/**
 * Validates that a numeric value is at most `max`.
 * Apply after `@IsNumber()` or `@IsInteger()`.
 */
export function Max(max: number): PropertyDecorator {
  return (target: object, propertyKey: string | symbol): void => {
    const meta = MetadataHelper.getOrCreateFieldMeta(target, String(propertyKey));
    meta.rules.unshift(
      new BuiltInValidationRule({
        name: 'Max',
        validate: (value, context) => validator.validateMax(value, max, context?.secret),
      }),
    );
  };
}

/**
 * Validates that a numeric value is greater than zero.
 * Apply after `@IsNumber()` or `@IsInteger()`.
 */
export function IsPositive(): PropertyDecorator {
  return (target: object, propertyKey: string | symbol): void => {
    const meta = MetadataHelper.getOrCreateFieldMeta(target, String(propertyKey));
    meta.rules.unshift(
      new BuiltInValidationRule({
        name: 'IsPositive',
        validate: (value, context) => validator.validatePositive(value, context?.secret),
      }),
    );
  };
}

/**
 * Validates that a numeric value is less than zero.
 * Apply after `@IsNumber()` or `@IsInteger()`.
 */
export function IsNegative(): PropertyDecorator {
  return (target: object, propertyKey: string | symbol): void => {
    const meta = MetadataHelper.getOrCreateFieldMeta(target, String(propertyKey));
    meta.rules.unshift(
      new BuiltInValidationRule({
        name: 'IsNegative',
        validate: (value, context) => validator.validateNegative(value, context?.secret),
      }),
    );
  };
}
