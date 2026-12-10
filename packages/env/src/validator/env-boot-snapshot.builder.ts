import type { EnvFieldMeta } from '../interfaces/env-field-meta.interface';
import type { FieldValidationResult } from '../interfaces/field-validation-result.interface';
import type { ValidationRule } from '../interfaces/validation-rule.interface';

export class EnvBootSnapshotBuilder {
  buildAll(results: ReadonlyArray<FieldValidationResult>): Array<FieldValidationResult> {
    const snapshots: Array<FieldValidationResult> = [];
    for (const result of results) {
      snapshots.push(this.buildField(result));
    }
    return snapshots;
  }

  buildField(result: FieldValidationResult): FieldValidationResult {
    const isSecret = result.meta.secret;
    return Object.freeze({
      meta: this.buildSafeMeta(result.meta),
      raw: isSecret ? undefined : result.raw,
      parsed: isSecret ? undefined : this.cloneForSnapshot(result.parsed),
      error: result.error,
      source: result.source,
    });
  }

  private buildSafeMeta(meta: EnvFieldMeta): EnvFieldMeta {
    const publicDefault = meta.secret ? undefined : meta.defaultValue;
    return Object.freeze({
      envKey: meta.envKey,
      propertyKey: meta.propertyKey,
      optional: meta.optional,
      secret: meta.secret,
      ...(meta.secretLocked !== undefined ? { secretLocked: meta.secretLocked } : {}),
      ...(publicDefault !== undefined ? { defaultValue: publicDefault } : {}),
      ...(meta.defaultExplicit !== undefined ? { defaultExplicit: meta.defaultExplicit } : {}),
      rules: this.buildDiagnosticRules(meta.rules),
    });
  }

  private buildDiagnosticRules(rules: ReadonlyArray<ValidationRule>): Array<ValidationRule> {
    const summaries: Array<ValidationRule> = [];
    for (const rule of rules) {
      summaries.push(
        Object.freeze({
          name: rule.name,
          ...(rule.type !== undefined ? { type: rule.type } : {}),
        }),
      );
    }
    Object.freeze(summaries);
    return summaries;
  }

  private cloneForSnapshot(value: unknown, seen = new WeakMap<object, unknown>()): unknown {
    if (typeof value === 'function') {
      return this.formatFunctionForSnapshot(value);
    }

    if (value === null || typeof value !== 'object') {
      return value;
    }

    const existing = seen.get(value);
    if (existing !== undefined) {
      return existing;
    }

    try {
      if (value instanceof Date) {
        return new Date(value.getTime());
      }

      if (value instanceof RegExp) {
        return new RegExp(value.source, value.flags);
      }

      if (Array.isArray(value)) {
        const clone: Array<unknown> = [];
        seen.set(value, clone);
        for (let i = 0; i < value.length; i++) {
          clone.push(this.cloneForSnapshot(value[i], seen));
        }
        return Object.freeze(clone);
      }

      const proto = Object.getPrototypeOf(value) as object | null;
      if (proto === Object.prototype || proto === null) {
        const clone: Record<string, unknown> = proto === null ? Object.create(null) : {};
        seen.set(value, clone);
        for (const key of Object.keys(value)) {
          const propValue = (value as Record<string, unknown>)[key];
          Object.defineProperty(clone, key, {
            value: this.cloneForSnapshot(propValue, seen),
            enumerable: true,
            writable: true,
            configurable: true,
          });
        }
        return Object.freeze(clone);
      }

      return Object.freeze(structuredClone(value));
    } catch {
      return undefined;
    }
  }

  private formatFunctionForSnapshot(fn: { readonly name?: unknown }): string {
    try {
      return typeof fn.name === 'string' && fn.name.length > 0 ? `[Function: ${fn.name}]` : '[Function]';
    } catch {
      return '[Function]';
    }
  }
}
