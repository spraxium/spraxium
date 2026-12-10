import { MESSAGES } from '../constants/messages.constant';
import type { EnvFieldMeta } from '../interfaces/env-field-meta.interface';
import type { FieldValidationResult } from '../interfaces/field-validation-result.interface';
import type { ValidationRule } from '../interfaces/validation-rule.interface';
import { BuiltInRuleError } from './built-in-rule.error';
import { BuiltInValidationRule } from './built-in-validation.rule';
import { EnvFieldError } from './env-field.error';

export class FieldValidator {
  constructor(private readonly env: NodeJS.ProcessEnv = process.env) {}

  /** Validates a single field against the current `process.env`. */
  static validate(meta: EnvFieldMeta): FieldValidationResult {
    return new FieldValidator(process.env).validate(meta);
  }

  /** Validates a single field against the injected environment record. */
  validate(meta: EnvFieldMeta): FieldValidationResult {
    const rawFromEnv = this.env[meta.envKey];
    const hasEnvValue = rawFromEnv !== undefined;

    const raw = hasEnvValue ? rawFromEnv : meta.defaultValue;
    const source: FieldValidationResult['source'] = hasEnvValue
      ? 'env'
      : raw !== undefined
        ? 'default'
        : 'absent';

    const exposedRaw = meta.secret ? undefined : raw;

    if (raw === undefined) {
      if (meta.optional) {
        return { meta, raw: undefined, parsed: undefined, error: null, source };
      }

      return {
        meta,
        raw: undefined,
        parsed: undefined,
        error: new EnvFieldError(meta.envKey, 'missing', meta.secret),
        source,
      };
    }

    let parsed: unknown = raw;

    for (const rule of meta.rules) {
      if (!rule.transform) continue;

      try {
        parsed = rule.transform(parsed);
      } catch (err) {
        const safeMsg = this.resolveTransformErrorMessage(err, meta.secret);
        return {
          meta,
          raw: exposedRaw,
          parsed: undefined,
          error: new EnvFieldError(meta.envKey, 'invalid_value', meta.secret, exposedRaw, safeMsg),
          source,
        };
      }
    }

    for (const rule of meta.rules) {
      if (!rule.validate) continue;

      let errorMsg: string | null;

      try {
        errorMsg = rule.validate(parsed, { secret: meta.secret });
      } catch (err) {
        const safeMsg = this.resolveThrownValidationErrorMessage(err, meta.secret);
        return {
          meta,
          raw: exposedRaw,
          parsed: undefined,
          error: new EnvFieldError(meta.envKey, 'invalid_value', meta.secret, exposedRaw, safeMsg),
          source,
        };
      }

      if (errorMsg !== null) {
        const safeMsg = this.resolveValidationErrorMessage(rule, errorMsg, meta.secret);
        return {
          meta,
          raw: exposedRaw,
          parsed: undefined,
          error: new EnvFieldError(meta.envKey, 'invalid_value', meta.secret, exposedRaw, safeMsg),
          source,
        };
      }
    }

    return { meta, raw: exposedRaw, parsed, error: null, source };
  }

  private resolveTransformErrorMessage(err: unknown, isSecret: boolean): string {
    const builtInMessage = this.extractBuiltInRuleMessage(err);
    if (builtInMessage !== null) return builtInMessage;
    if (isSecret) return MESSAGES.SECRET_TRANSFORM_FAILED;
    return this.formatThrownError(err, MESSAGES.CUSTOM_TRANSFORM_FAILED);
  }

  private resolveThrownValidationErrorMessage(err: unknown, isSecret: boolean): string {
    if (isSecret) return MESSAGES.SECRET_VALIDATION_FAILED;
    return this.formatThrownError(err, MESSAGES.CUSTOM_VALIDATION_FAILED);
  }

  private resolveValidationErrorMessage(rule: ValidationRule, errorMsg: string, isSecret: boolean): string {
    if (!isSecret) return errorMsg;
    if (!(rule instanceof BuiltInValidationRule)) {
      return MESSAGES.SECRET_VALIDATION_FAILED;
    }
    return errorMsg;
  }

  private extractBuiltInRuleMessage(err: unknown): string | null {
    try {
      if (err instanceof BuiltInRuleError && typeof err.message === 'string' && err.message.length > 0) {
        return err.message;
      }
    } catch {
      return null;
    }
    return null;
  }

  private formatThrownError(err: unknown, fallback: string): string {
    try {
      if (err instanceof Error) {
        return typeof err.message === 'string' && err.message.length > 0 ? err.message : fallback;
      }

      const formatted = String(err);
      return formatted.length > 0 ? formatted : fallback;
    } catch {
      return fallback;
    }
  }
}
