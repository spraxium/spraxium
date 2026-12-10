import { MESSAGES } from '../constants/messages.constant';
import type { EnvFieldError } from './env-field.error';

/** Error thrown when environment schema validation fails with one or more field errors. */
export class EnvValidationError extends Error {
  constructor(public readonly fieldErrors: Array<EnvFieldError>) {
    super(MESSAGES.VALIDATION_ERROR(fieldErrors.length));
    this.name = MESSAGES.VALIDATION_ERROR_NAME;
  }
}
