import type { EnvFieldError } from '../validator/env-field.error';
import type { EnvFieldMeta } from './env-field-meta.interface';

export interface FieldValidationResult {
  meta: EnvFieldMeta;
  raw: string | undefined;
  parsed: unknown;
  error: EnvFieldError | null;
  source: 'env' | 'default' | 'absent';
}
