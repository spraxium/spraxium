import { MESSAGES } from '../../constants/messages.constant';
import type { EnumLike } from '../../types/enum-like.type';
import { BuiltInRuleError } from '../../validator/built-in-rule.error';
import { ValidatorErrorFormatter } from './format-error-value.util';

export class DataValueValidator {
  private static readonly DECIMAL_NUMBER_PATTERN = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;

  parseJson(value: unknown): unknown {
    if (typeof value !== 'string') return value;

    try {
      return JSON.parse(value) as unknown;
    } catch {
      throw new BuiltInRuleError(MESSAGES.EXPECTED_VALID_JSON);
    }
  }

  validateJson(value: unknown): string | null {
    if (value === undefined || (typeof value === 'number' && Number.isNaN(value))) {
      return MESSAGES.EXPECTED_VALID_JSON;
    }

    return null;
  }

  resolveEnumValues(input: ReadonlyArray<unknown> | EnumLike): Array<unknown> {
    if (Array.isArray(input)) return [...input];

    const record = input as EnumLike;
    const values: Array<unknown> = [];

    for (const [key, value] of Object.entries(record)) {
      if (typeof value === 'string' && typeof record[value] === 'number' && String(record[value]) === key) {
        continue;
      }

      values.push(value);
    }

    return values;
  }

  hasNumericValues(values: ReadonlyArray<unknown>): boolean {
    for (const value of values) {
      if (typeof value === 'number') return true;
    }
    return false;
  }

  coerceEnumValue(value: unknown, allowed: ReadonlyArray<unknown>, hasNumericValues: boolean): unknown {
    if (!hasNumericValues || typeof value !== 'string' || allowed.includes(value)) {
      return value;
    }

    const trimmed = value.trim();
    if (!DataValueValidator.DECIMAL_NUMBER_PATTERN.test(trimmed)) {
      return value;
    }

    const numeric = Number(trimmed);
    if (Number.isFinite(numeric) && allowed.includes(numeric)) {
      return numeric;
    }

    return value;
  }

  validateEnumValue(value: unknown, allowed: ReadonlyArray<unknown>, secret?: boolean): string | null {
    if (!allowed.includes(value)) {
      const displayAllowed = secret ? ValidatorErrorFormatter.formatValue(value, true) : allowed.join(', ');
      return MESSAGES.EXPECTED_ENUM(displayAllowed);
    }

    return null;
  }
}
