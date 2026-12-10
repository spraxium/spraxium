import type { EnvFieldErrorReason } from '../types/env-field-error-reason.type';

/** Represents a validation failure for a single environment variable field. */
export class EnvFieldError {
  constructor(
    public readonly key: string,
    public readonly reason: EnvFieldErrorReason,
    public readonly secret: boolean = false,
    public readonly received?: string,
    public readonly message?: string,
  ) {}
}
