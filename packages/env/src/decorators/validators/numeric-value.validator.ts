import { MESSAGES } from '../../constants/messages.constant';
import { ValidatorErrorFormatter } from './format-error-value.util';

export class NumericValueValidator {
  parseNumber(value: unknown): unknown {
    if (typeof value === 'number') return value;

    const raw = String(value);
    if (raw.trim() === '') return value;

    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : value;
  }

  validateNumber(value: unknown, secret?: boolean): string | null {
    if (typeof value === 'number' && Number.isFinite(value)) return null;
    return MESSAGES.EXPECTED_NUMBER(ValidatorErrorFormatter.formatValue(value, secret));
  }

  parseSafeInteger(value: unknown): unknown {
    if (typeof value === 'number') return value;

    const raw = String(value);
    if (raw.trim() === '') return value;

    const parsed = Number(raw);
    return Number.isSafeInteger(parsed) ? parsed : value;
  }

  validateInteger(value: unknown, secret?: boolean): string | null {
    if (typeof value === 'number' && Number.isSafeInteger(value)) return null;
    return MESSAGES.EXPECTED_INTEGER(ValidatorErrorFormatter.formatValue(value, secret));
  }

  validatePort(value: unknown, secret?: boolean): string | null {
    if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
      return MESSAGES.EXPECTED_PORT(ValidatorErrorFormatter.formatValue(value, secret));
    }

    if (value < 1 || value > 65535) {
      return MESSAGES.PORT_RANGE(ValidatorErrorFormatter.formatValue(value, secret));
    }

    return null;
  }

  validateMin(value: unknown, min: number, secret?: boolean): string | null {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return MESSAGES.EXPECTED_NUMBER(ValidatorErrorFormatter.formatValue(value, secret));
    }

    if (value < min) {
      return MESSAGES.MIN_VALUE(min, ValidatorErrorFormatter.formatValue(value, secret));
    }

    return null;
  }

  validateMax(value: unknown, max: number, secret?: boolean): string | null {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return MESSAGES.EXPECTED_NUMBER(ValidatorErrorFormatter.formatValue(value, secret));
    }

    if (value > max) {
      return MESSAGES.MAX_VALUE(max, ValidatorErrorFormatter.formatValue(value, secret));
    }

    return null;
  }

  validatePositive(value: unknown, secret?: boolean): string | null {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return MESSAGES.EXPECTED_NUMBER(ValidatorErrorFormatter.formatValue(value, secret));
    }

    if (value <= 0) {
      return MESSAGES.IS_POSITIVE(ValidatorErrorFormatter.formatValue(value, secret));
    }

    return null;
  }

  validateNegative(value: unknown, secret?: boolean): string | null {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return MESSAGES.EXPECTED_NUMBER(ValidatorErrorFormatter.formatValue(value, secret));
    }

    if (value >= 0) {
      return MESSAGES.IS_NEGATIVE(ValidatorErrorFormatter.formatValue(value, secret));
    }

    return null;
  }
}
