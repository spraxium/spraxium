import { MESSAGES } from '../../constants/messages.constant';
import { ValidatorErrorFormatter } from './format-error-value.util';

export class StringValueValidator {
  validateNonEmpty(value: unknown): string | null {
    if (typeof value !== 'string') return MESSAGES.EXPECTED_STRING;
    if (value.length === 0) return MESSAGES.EXPECTED_NON_EMPTY_STRING;
    return null;
  }

  validateMinLength(value: unknown, min: number): string | null {
    if (typeof value !== 'string') return MESSAGES.EXPECTED_STRING;
    if (value.length < min) return MESSAGES.MIN_LENGTH(min, value.length);
    return null;
  }

  validateMaxLength(value: unknown, max: number): string | null {
    if (typeof value !== 'string') return MESSAGES.EXPECTED_STRING;
    if (value.length > max) return MESSAGES.MAX_LENGTH(max, value.length);
    return null;
  }

  validatePattern(
    value: unknown,
    compiled: RegExp,
    patternLabel: string,
    message: string | undefined,
    secret?: boolean,
  ): string | null {
    if (typeof value !== 'string') return MESSAGES.EXPECTED_STRING;

    compiled.lastIndex = 0;
    if (!compiled.test(value)) {
      if (secret && message !== undefined) {
        return MESSAGES.SECRET_VALIDATION_FAILED;
      }

      return message ?? MESSAGES.MATCHES(patternLabel, ValidatorErrorFormatter.formatValue(value, secret));
    }

    return null;
  }
}
