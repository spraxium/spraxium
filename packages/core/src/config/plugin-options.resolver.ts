import { Ajv, type ErrorObject } from 'ajv';

import type { PluginDefinition } from './interfaces/plugin-definition.interface';
import { PluginSchemaCompiler } from './plugin-schema.compiler';

export class PluginOptionsResolver {
  private readonly validator = new Ajv({ allErrors: true, strictTypes: false });

  constructor() {
    this.validator.addKeyword({
      keyword: 'spraxiumFunction',
      schemaType: 'boolean',
      validate: PluginOptionsResolver.validateFunction,
    });
  }

  resolve(definition: Pick<PluginDefinition, 'defaults' | 'schema'>, configured: unknown): Readonly<object> {
    if (!PluginOptionsResolver.isRecord(configured)) throw new Error('Expected an options object.');

    const options = this.merge(definition.defaults ?? {}, configured);
    const validate = this.validator.compile(PluginSchemaCompiler.compile(definition.schema, 'runtime'));
    if (!validate(options)) {
      const issues: Array<string> = [];

      for (const issue of validate.errors ?? []) issues.push(this.formatIssue(issue));

      throw new Error(issues.join('; '));
    }

    return options;
  }

  static isRecord(value: unknown): value is Record<string, unknown> {
    if (typeof value !== 'object' || value === null) return false;

    const prototype: unknown = Object.getPrototypeOf(value);
    return prototype === Object.prototype || prototype === null;
  }

  private static validateFunction(expected: boolean, value: unknown): boolean {
    return !expected || typeof value === 'function';
  }

  private merge(defaults: object, configured: Record<string, unknown>): Readonly<Record<string, unknown>> {
    const entries = new Map(Object.entries(defaults) as Array<[string, unknown]>);

    for (const [key, value] of Object.entries(configured)) {
      if (value === undefined) continue;

      const previous = entries.get(key);
      entries.set(
        key,
        this.isDataRecord(value) && this.isDataRecord(previous) ? this.merge(previous, value) : value,
      );
    }

    for (const [key, value] of entries) entries.set(key, this.copy(value));

    return Object.freeze(Object.fromEntries(entries));
  }

  private copy(value: unknown): unknown {
    if (this.isDataRecord(value)) return this.merge({}, value);
    if (!Array.isArray(value)) return value;

    const result: Array<unknown> = [];

    for (const item of value) result.push(this.copy(item));

    return Object.freeze(result);
  }

  private isDataRecord(value: unknown): value is Record<string, unknown> {
    if (!PluginOptionsResolver.isRecord(value)) return false;

    for (const property of Object.values(Object.getOwnPropertyDescriptors(value))) {
      if (property.get || property.set || typeof property.value === 'function') return false;
    }

    return true;
  }

  private formatIssue(issue: ErrorObject): string {
    const path = issue.instancePath || '/';
    const field: unknown = issue.params.missingProperty ?? issue.params.additionalProperty;
    return typeof field === 'string'
      ? `${path} (${field}): ${issue.message}`
      : `${path}: ${issue.message ?? 'invalid value'}`;
  }
}
