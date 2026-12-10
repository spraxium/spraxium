import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EnvFieldMeta } from '../src/interfaces/env-field-meta.interface';
import { BuiltInRuleError } from '../src/validator/built-in-rule.error';
import { EnvFieldError } from '../src/validator/env-field.error';
import { FieldValidator } from '../src/validator/field.validator';

afterEach(() => {
  vi.unstubAllEnvs();
});

function buildMeta(overrides: Partial<EnvFieldMeta> = {}): EnvFieldMeta {
  return {
    envKey: 'TEST_VAR',
    propertyKey: 'testVar',
    optional: false,
    secret: false,
    rules: [],
    ...overrides,
  };
}

describe('FieldValidator — missing & empty values', () => {
  it('returns an EnvFieldError for a missing required field', () => {
    const result = FieldValidator.validate(buildMeta());
    expect(result.error).toBeInstanceOf(EnvFieldError);
    expect(result.error?.reason).toBe('missing');
    expect(result.error?.key).toBe('TEST_VAR');
  });

  it('returns no error for a missing optional field', () => {
    const result = FieldValidator.validate(buildMeta({ optional: true }));
    expect(result.error).toBeNull();
    expect(result.parsed).toBeUndefined();
  });

  it('preserves explicit empty env strings as source="env" without falling back to default', () => {
    vi.stubEnv('TEST_VAR', '');

    const optionalResult = FieldValidator.validate(buildMeta({ optional: true }));
    expect(optionalResult.error).toBeNull();
    expect(optionalResult.source).toBe('env');
    expect(optionalResult.parsed).toBe('');

    const defaultMeta = buildMeta({ optional: true, defaultValue: 'development' });
    const defaultedResult = FieldValidator.validate(defaultMeta);
    expect(defaultedResult.error).toBeNull();
    expect(defaultedResult.source).toBe('env');
    expect(defaultedResult.parsed).toBe('');
  });

  it('reports source as "absent" when field is missing entirely', () => {
    const result = FieldValidator.validate(buildMeta({ optional: true }));
    expect(result.source).toBe('absent');
  });
});

describe('FieldValidator — value sources', () => {
  it('uses the value from process.env and marks source as "env"', () => {
    vi.stubEnv('TEST_VAR', 'from-env');
    const result = FieldValidator.validate(buildMeta());
    expect(result.raw).toBe('from-env');
    expect(result.source).toBe('env');
    expect(result.error).toBeNull();
  });

  it('supports isolated validation with an injected environment record', () => {
    const validator = new FieldValidator({ TEST_VAR: 'from-injected' });
    const result = validator.validate(buildMeta());
    expect(result.raw).toBe('from-injected');
    expect(result.source).toBe('env');
    expect(result.error).toBeNull();
  });

  it('falls back to defaultValue when env var is absent and marks source as "default"', () => {
    const result = FieldValidator.validate(buildMeta({ defaultValue: 'fallback' }));
    expect(result.raw).toBe('fallback');
    expect(result.source).toBe('default');
    expect(result.error).toBeNull();
  });

  it('prefers env value over default value', () => {
    vi.stubEnv('TEST_VAR', 'from-env');
    const result = FieldValidator.validate(buildMeta({ defaultValue: 'fallback' }));
    expect(result.raw).toBe('from-env');
    expect(result.source).toBe('env');
  });
});

describe('FieldValidator — transform rules', () => {
  it('applies a transform rule and returns the parsed value', () => {
    vi.stubEnv('TEST_VAR', '42');
    const meta = buildMeta({
      rules: [{ name: 'number', transform: (raw) => Number(raw) }],
    });
    const result = FieldValidator.validate(meta);
    expect(result.error).toBeNull();
    expect(result.parsed).toBe(42);
  });

  it('returns an EnvFieldError with invalid_value when transform throws', () => {
    vi.stubEnv('TEST_VAR', 'not-a-number');
    const meta = buildMeta({
      rules: [
        {
          name: 'number',
          transform: (raw) => {
            const n = Number(raw);
            if (Number.isNaN(n)) throw new Error('Not a valid number');
            return n;
          },
        },
      ],
    });
    const result = FieldValidator.validate(meta);
    expect(result.error).toBeInstanceOf(EnvFieldError);
    expect(result.error?.reason).toBe('invalid_value');
    expect(result.error?.received).toBe('not-a-number');
  });
});

describe('FieldValidator — validate rules', () => {
  it('returns no error when the validate rule passes', () => {
    vi.stubEnv('TEST_VAR', 'hello');
    const meta = buildMeta({
      rules: [{ name: 'minLength', validate: (v) => (String(v).length >= 3 ? null : 'Too short') }],
    });
    expect(FieldValidator.validate(meta).error).toBeNull();
  });

  it('returns an EnvFieldError when the validate rule fails', () => {
    vi.stubEnv('TEST_VAR', 'hi');
    const meta = buildMeta({
      rules: [{ name: 'minLength', validate: (v) => (String(v).length >= 3 ? null : 'Too short') }],
    });
    const result = FieldValidator.validate(meta);
    expect(result.error).toBeInstanceOf(EnvFieldError);
    expect(result.error?.reason).toBe('invalid_value');
    expect(result.error?.message).toBe('Too short');
  });

  it('catches errors thrown inside a validate rule and returns an EnvFieldError', () => {
    vi.stubEnv('TEST_VAR', 'boom');
    const meta = buildMeta({
      rules: [
        {
          name: 'custom',
          validate: () => {
            throw new Error('Validator crashed');
          },
        },
      ],
    });
    const result = FieldValidator.validate(meta);
    expect(result.error).toBeInstanceOf(EnvFieldError);
    expect(result.error?.reason).toBe('invalid_value');
    expect(result.error?.message).toBe('Validator crashed');
  });

  it('skips transform if no transform property on rule', () => {
    vi.stubEnv('TEST_VAR', 'value');
    const meta = buildMeta({
      rules: [{ name: 'presence', validate: () => null }],
    });
    const result = FieldValidator.validate(meta);
    expect(result.error).toBeNull();
    expect(result.parsed).toBe('value');
  });
});

describe('FieldValidator — secret protection', () => {
  it('propagates secret=true into the error', () => {
    const meta = buildMeta({ secret: true });
    const result = FieldValidator.validate(meta);
    expect(result.error).toBeInstanceOf(EnvFieldError);
    expect(result.error?.secret).toBe(true);
  });

  it('hides raw/received and replaces custom callback errors with generic messages for secrets', () => {
    vi.stubEnv('TEST_VAR', 'abc');

    const meta = buildMeta({
      secret: true,
      rules: [
        {
          name: 'custom',
          validate: (v) => `Rejected short secret "${String(v)}"`,
        },
      ],
    });

    const result = FieldValidator.validate(meta);
    expect(result.raw).toBeUndefined();
    expect(result.error?.received).toBeUndefined();
    expect(result.error?.message).not.toContain('abc');
    expect(result.error?.message).toBe('Validation failed for secret value (details hidden)');
  });

  it('never leaks transformed numeric or JSON subfields from secret transform/validate callbacks', () => {
    vi.stubEnv('TEST_VAR', '{"pin":987}');

    const validateResult = FieldValidator.validate(
      buildMeta({
        secret: true,
        rules: [
          { name: 'parse', transform: (v) => JSON.parse(String(v)) as { pin: number } },
          { name: 'check', validate: (v) => `Invalid pin ${(v as { pin: number }).pin}` },
        ],
      }),
    );

    expect(validateResult.error?.message).not.toContain('987');
    expect(validateResult.error?.message).toBe('Validation failed for secret value (details hidden)');

    const transformResult = FieldValidator.validate(
      buildMeta({
        secret: true,
        rules: [
          {
            name: 'badTransform',
            transform: (v) => {
              throw new Error(`Cannot parse ${String(v)}`);
            },
          },
        ],
      }),
    );

    expect(transformResult.error?.message).not.toContain('987');
    expect(transformResult.error?.message).toBe('Failed to transform secret value (details hidden)');
  });

  it('converts non-coercible thrown values into safe field errors and keeps secrets masked', () => {
    vi.stubEnv('TEST_VAR', 'sensitive-value');

    const nullProtoValidate = FieldValidator.validate(
      buildMeta({
        secret: false,
        rules: [
          {
            name: 'nullProto',
            validate: () => {
              throw Object.create(null);
            },
          },
        ],
      }),
    );

    expect(nullProtoValidate.error).toBeInstanceOf(EnvFieldError);
    expect(nullProtoValidate.error?.key).toBe('TEST_VAR');
    expect(nullProtoValidate.error?.message).toBe('Custom validation failed');

    const throwingToStringValidate = FieldValidator.validate(
      buildMeta({
        secret: false,
        rules: [
          {
            name: 'badToString',
            validate: () => {
              throw {
                toString(): string {
                  throw new Error('toString failed');
                },
              };
            },
          },
        ],
      }),
    );

    expect(throwingToStringValidate.error).toBeInstanceOf(EnvFieldError);
    expect(throwingToStringValidate.error?.message).toBe('Custom validation failed');

    const secretNullProto = FieldValidator.validate(
      buildMeta({
        secret: true,
        rules: [
          {
            name: 'secretNullProto',
            validate: () => {
              throw Object.create(null);
            },
          },
        ],
      }),
    );

    expect(secretNullProto.error).toBeInstanceOf(EnvFieldError);
    expect(secretNullProto.error?.received).toBeUndefined();
    expect(secretNullProto.error?.message).toBe('Validation failed for secret value (details hidden)');

    const secretThrowingToString = FieldValidator.validate(
      buildMeta({
        secret: true,
        rules: [
          {
            name: 'secretBadToString',
            validate: () => {
              throw {
                toString(): string {
                  throw new Error('sensitive-value');
                },
              };
            },
          },
        ],
      }),
    );

    expect(secretThrowingToString.error).toBeInstanceOf(EnvFieldError);
    expect(secretThrowingToString.error?.received).toBeUndefined();
    expect(secretThrowingToString.error?.message).not.toContain('sensitive-value');
    expect(secretThrowingToString.error?.message).toBe('Validation failed for secret value (details hidden)');
  });

  it('handles revoked Proxy throws in transform rules and preserves BuiltInRuleError details safely', () => {
    vi.stubEnv('TEST_VAR', 'secret-payload');

    const publicRevoked = Proxy.revocable({}, {});
    publicRevoked.revoke();

    const publicResult = FieldValidator.validate(
      buildMeta({
        secret: false,
        rules: [
          {
            name: 'revokedTransform',
            transform: () => {
              throw publicRevoked.proxy;
            },
          },
        ],
      }),
    );

    expect(publicResult.error).toBeInstanceOf(EnvFieldError);
    expect(publicResult.error?.reason).toBe('invalid_value');
    expect(publicResult.error?.message).toBe('Custom transformation failed');

    const secretRevoked = Proxy.revocable({}, {});
    secretRevoked.revoke();

    const secretResult = FieldValidator.validate(
      buildMeta({
        secret: true,
        rules: [
          {
            name: 'secretRevokedTransform',
            transform: () => {
              throw secretRevoked.proxy;
            },
          },
        ],
      }),
    );

    expect(secretResult.error).toBeInstanceOf(EnvFieldError);
    expect(secretResult.error?.received).toBeUndefined();
    expect(secretResult.error?.message).not.toContain('secret-payload');
    expect(secretResult.error?.message).toBe('Failed to transform secret value (details hidden)');

    const builtInSecretResult = FieldValidator.validate(
      buildMeta({
        secret: true,
        rules: [
          {
            name: 'IsJson',
            transform: () => {
              throw new BuiltInRuleError('Expected valid JSON');
            },
          },
        ],
      }),
    );

    expect(builtInSecretResult.error).toBeInstanceOf(EnvFieldError);
    expect(builtInSecretResult.error?.received).toBeUndefined();
    expect(builtInSecretResult.error?.message).toBe('Expected valid JSON');
  });
});
