import { afterEach, expect, it, vi } from 'vitest';
import { Env } from '../src/decorators/env.decorator';
import { EnvSchema } from '../src/decorators/env-schema.decorator';
import { MinLength } from '../src/decorators/validators/string.validator';
import { EnvPrinter } from '../src/printer/env.printer';
import { EnvValidator } from '../src/validator/env.validator';

class TestEnv {
  value!: string;
}

Env('SPRAXIUM_TEST_REQUIRED_VALUE')(TestEnv.prototype, 'value');
MinLength(1)(TestEnv.prototype, 'value');
EnvSchema()(TestEnv);

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

it('reports invalid development environment values without waiting when requested', () => {
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('SPRAXIUM_TEST_REQUIRED_VALUE', '');
  const wait = vi.spyOn(Atomics, 'wait').mockImplementation(() => {
    throw new Error('Validation entered the wait loop');
  });
  const fail = vi.spyOn(EnvPrinter, 'printFailureAndExit').mockImplementation(() => {
    throw new Error('Validation failed');
  });

  expect(() => EnvValidator.validate(TestEnv, { silent: true, waitForFix: false })).toThrow(
    'Validation failed',
  );
  expect(fail).toHaveBeenCalledWith([
    expect.objectContaining({ key: 'SPRAXIUM_TEST_REQUIRED_VALUE', reason: 'invalid_value' }),
  ]);
  expect(wait).not.toHaveBeenCalled();
});
