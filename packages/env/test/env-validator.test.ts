import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { nativeError, nativeLog, nativeWarn } from '@spraxium/logger';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SpraxiumBaseEnv } from '../src/base/spraxium-base.env';
import { ICONS } from '../src/constants/icons.constant';
import { Env } from '../src/decorators/env.decorator';
import { EnvSchema } from '../src/decorators/env-schema.decorator';
import { Default, Transform } from '../src/decorators/validators/common.validator';
import { IsJson } from '../src/decorators/validators/data.validator';
import { IsPort } from '../src/decorators/validators/number.validator';
import { IsString, MinLength } from '../src/decorators/validators/string.validator';
import type { EnvFileSystem } from '../src/interfaces/env-file-system.interface';
import { EnvPrinter } from '../src/printer/env.printer';
import { DotEnvFileReader } from '../src/utils/dotenv-files.util';
import { EnvFileLoader } from '../src/utils/env-file.loader';
import { EnvOriginTracker } from '../src/utils/env-origin.tracker';
import { loadEnv } from '../src/utils/load-env';
import { EnvValidator } from '../src/validator/env.validator';
import { EnvFieldError } from '../src/validator/env-field.error';
import { EnvValidationError } from '../src/validator/env-validation.error';

vi.mock('@spraxium/logger', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@spraxium/logger')>();
  return {
    ...actual,
    nativeLog: vi.fn(),
    nativeWarn: vi.fn(),
    nativeError: vi.fn(),
  };
});

class TestEnv {
  value!: string;
}

Env('SPRAXIUM_TEST_REQUIRED_VALUE')(TestEnv.prototype, 'value');
MinLength(1)(TestEnv.prototype, 'value');
EnvSchema()(TestEnv);

const originalCwd = process.cwd();
const tempDirs: Array<string> = [];
const touchedEnvKeys = new Set<string>();

function createTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spraxium-env-test-'));
  tempDirs.push(dir);
  return dir;
}

function trackEnvKeys(...keys: Array<string>): void {
  for (const key of keys) {
    touchedEnvKeys.add(key);
    delete process.env[key];
  }
}

afterEach(() => {
  process.chdir(originalCwd);
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllEnvs();

  for (const key of touchedEnvKeys) {
    delete process.env[key];
  }
  touchedEnvKeys.clear();

  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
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

describe('EnvValidator — throwOnError, bootFields & warnings', () => {
  it('throws EnvValidationError when throwOnError is true', () => {
    vi.stubEnv('NODE_ENV', 'production');
    delete process.env.SPRAXIUM_TEST_REQUIRED_VALUE;

    let caught: unknown;
    try {
      EnvValidator.validate(TestEnv, { silent: true, throwOnError: true });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(EnvValidationError);
    if (caught instanceof EnvValidationError) {
      expect(caught.fieldErrors).toHaveLength(1);
      expect(caught.fieldErrors[0].key).toBe('SPRAXIUM_TEST_REQUIRED_VALUE');
    }
  });

  it('redacts secrets (including defaultValue) and isolates mutable references in getBootFields()', () => {
    @EnvSchema()
    class SecretEnv {
      @Env('SPRAXIUM_TEST_SECRET_API_KEY')
      @Default('dev-secret-default')
      @IsString()
      apiKey!: string;

      @Env('SPRAXIUM_TEST_PUBLIC_JSON', { secret: false })
      @IsJson()
      payload!: { nested: { count: number } };
    }

    vi.stubEnv('SPRAXIUM_TEST_PUBLIC_JSON', '{"nested":{"count":1}}');

    const env = EnvValidator.validate(SecretEnv, { silent: true, throwOnError: true });
    expect(env.apiKey).toBe('dev-secret-default');
    expect(env.payload).toEqual({ nested: { count: 1 } });

    const bootFields = EnvValidator.getBootFields();
    const secretField = bootFields.find((f) => f.meta.envKey === 'SPRAXIUM_TEST_SECRET_API_KEY');
    const jsonField = bootFields.find((f) => f.meta.envKey === 'SPRAXIUM_TEST_PUBLIC_JSON');

    expect(secretField?.raw).toBeUndefined();
    expect(secretField?.parsed).toBeUndefined();
    expect(secretField?.meta.defaultValue).toBeUndefined();
    expect(secretField?.meta.rules[0]).toEqual({ name: 'IsString', type: 'string' });
    expect(secretField?.meta.rules[0].validate).toBeUndefined();
    expect(Object.isFrozen(secretField?.meta.rules)).toBe(true);

    env.payload.nested.count = 999;
    expect(jsonField).toBeDefined();
    if (jsonField) {
      expect(jsonField.parsed).toEqual({ nested: { count: 1 } });
      expect(Object.isFrozen(jsonField.parsed)).toBe(true);
      const parsedPayload = jsonField.parsed as { nested: object };
      expect(Object.isFrozen(parsedPayload.nested)).toBe(true);
    }
  });

  it('isolates mutable Date snapshots across getBootFields() calls and survives throwing getters', () => {
    const originalTime = Date.UTC(2026, 0, 1);

    @EnvSchema()
    class CustomSnapshotEnv {
      @Env('SPRAXIUM_SNAPSHOT_DATE', { secret: false })
      @Transform(() => new Date(originalTime))
      bootDate!: Date;

      @Env('SPRAXIUM_SNAPSHOT_GETTER', { secret: false })
      @Transform(() => ({
        get unstable(): string {
          throw new Error('getter-exploded');
        },
      }))
      withThrowingGetter!: { readonly unstable: string };
    }

    vi.stubEnv('SPRAXIUM_SNAPSHOT_DATE', 'ignored');
    vi.stubEnv('SPRAXIUM_SNAPSHOT_GETTER', 'ignored');

    const env = EnvValidator.validate(CustomSnapshotEnv, { silent: true, throwOnError: true });
    expect(env.bootDate.getTime()).toBe(originalTime);
    expect(env.withThrowingGetter).toBeDefined();

    const firstRead = EnvValidator.getBootFields();
    const firstDateField = firstRead.find((f) => f.meta.envKey === 'SPRAXIUM_SNAPSHOT_DATE');
    const getterField = firstRead.find((f) => f.meta.envKey === 'SPRAXIUM_SNAPSHOT_GETTER');

    expect(firstDateField?.parsed).toBeInstanceOf(Date);
    expect(getterField?.parsed).toBeUndefined();

    if (firstDateField?.parsed instanceof Date) {
      firstDateField.parsed.setTime(0);
    }

    const secondRead = EnvValidator.getBootFields();
    const secondDateField = secondRead.find((f) => f.meta.envKey === 'SPRAXIUM_SNAPSHOT_DATE');
    expect(secondDateField?.parsed).toBeInstanceOf(Date);
    if (secondDateField?.parsed instanceof Date) {
      expect(secondDateField.parsed.getTime()).toBe(originalTime);
    }
    expect(env.bootDate.getTime()).toBe(originalTime);
  });

  it('preserves own __proto__ from JSON and isolates transformed functions in getBootFields()', () => {
    function formatTag(value: string): string {
      return `tag:${value}`;
    }
    const createAnonymousFn = () => (): string => 'anon';

    @EnvSchema()
    class IsolatedBootSnapshotEnv {
      @Env('SPRAXIUM_PROTO_JSON', { secret: false })
      @IsJson()
      protoPayload!: Record<string, unknown>;

      @Env('SPRAXIUM_TRANSFORM_FN', { secret: false })
      @Transform(() => formatTag)
      formatter!: (value: string) => string;

      @Env('SPRAXIUM_TRANSFORM_ANON_FN', { secret: false })
      @Transform(() => createAnonymousFn())
      anonymousFn!: () => string;

      @Env('SPRAXIUM_TRANSFORM_NESTED_FN', { secret: false })
      @Transform(() => ({ callback: () => 'live' }))
      nestedHandler!: { callback: () => string };

      @Env('SPRAXIUM_SECRET_FN')
      @Transform(() => formatTag)
      secretFormatter!: (value: string) => string;
    }

    vi.stubEnv('SPRAXIUM_PROTO_JSON', '{"__proto__":{"polluted":true},"safe":1}');
    vi.stubEnv('SPRAXIUM_TRANSFORM_FN', 'ignored');
    vi.stubEnv('SPRAXIUM_TRANSFORM_ANON_FN', 'ignored');
    vi.stubEnv('SPRAXIUM_TRANSFORM_NESTED_FN', 'ignored');
    vi.stubEnv('SPRAXIUM_SECRET_FN', 'secret-value');

    const env = EnvValidator.validate(IsolatedBootSnapshotEnv, { silent: true, throwOnError: true });

    expect(env.formatter).toBe(formatTag);
    expect(env.formatter('ok')).toBe('tag:ok');
    expect(env.anonymousFn()).toBe('anon');
    expect(env.nestedHandler.callback()).toBe('live');
    expect(env.secretFormatter).toBe(formatTag);

    const bootFields = EnvValidator.getBootFields();
    const protoField = bootFields.find((f) => f.meta.envKey === 'SPRAXIUM_PROTO_JSON');
    const fnField = bootFields.find((f) => f.meta.envKey === 'SPRAXIUM_TRANSFORM_FN');
    const anonFnField = bootFields.find((f) => f.meta.envKey === 'SPRAXIUM_TRANSFORM_ANON_FN');
    const nestedFnField = bootFields.find((f) => f.meta.envKey === 'SPRAXIUM_TRANSFORM_NESTED_FN');
    const secretFnField = bootFields.find((f) => f.meta.envKey === 'SPRAXIUM_SECRET_FN');

    expect(protoField?.parsed).toBeDefined();
    if (protoField?.parsed && typeof protoField.parsed === 'object') {
      const snapshot = protoField.parsed as Record<string, unknown>;
      expect(Object.getPrototypeOf(snapshot)).toBe(Object.prototype);
      expect(Object.hasOwn(snapshot, '__proto__')).toBe(true);
      expect('polluted' in snapshot).toBe(false);
      const descriptor = Object.getOwnPropertyDescriptor(snapshot, '__proto__');
      expect(descriptor?.value).toEqual({ polluted: true });
      expect(Object.isFrozen(snapshot)).toBe(true);
      expect(Object.isFrozen(descriptor?.value)).toBe(true);
    }

    expect(fnField?.parsed).toBe('[Function: formatTag]');
    expect(fnField?.parsed).not.toBe(formatTag);
    expect(anonFnField?.parsed).toBe('[Function]');
    expect(nestedFnField?.parsed).toEqual({ callback: '[Function: callback]' });
    expect(secretFnField?.parsed).toBeUndefined();
  });

  it('warns when a subclass of SpraxiumBaseEnv omits @EnvSchema()', () => {
    class UnmarkedSubclass extends SpraxiumBaseEnv {}

    const validToken = 'MTAwMDAwMDAwMDAwMDAwMDAwMA.GhIjKl.abcdefghijklmnopqrstuvwxyz0123456789';
    vi.stubEnv('DISCORD_TOKEN', validToken);
    vi.stubEnv('SHARDS', '0');

    EnvValidator.validate(UnmarkedSubclass, { throwOnError: true });

    expect(vi.mocked(nativeWarn)).toHaveBeenCalledWith(expect.stringContaining('UnmarkedSubclass'));
  });
});

describe('loadEnv & EnvFileLoader — .env.local precedence & isolation', () => {
  it('preserves published .env.local -> .env single-file precedence and skips non-file directories', () => {
    const dir = createTempDir();
    fs.writeFileSync(path.join(dir, '.env'), 'SPRAXIUM_ONLY_ENV=from-env\nSPRAXIUM_SHARED=from-env\n');
    fs.writeFileSync(path.join(dir, '.env.local'), 'SPRAXIUM_SHARED=from-local\nSPRAXIUM_SHELL=from-local\n');

    trackEnvKeys('SPRAXIUM_ONLY_ENV', 'SPRAXIUM_SHARED', 'SPRAXIUM_SHELL');
    process.env.SPRAXIUM_SHELL = 'from-shell';

    process.chdir(dir);
    loadEnv();

    expect(process.env.SPRAXIUM_ONLY_ENV).toBeUndefined();
    expect(process.env.SPRAXIUM_SHARED).toBe('from-local');
    expect(process.env.SPRAXIUM_SHELL).toBe('from-shell');

    fs.rmSync(path.join(dir, '.env.local'));
    fs.mkdirSync(path.join(dir, '.env.local'));
    delete process.env.SPRAXIUM_SHARED;
    loadEnv();

    expect(process.env.SPRAXIUM_ONLY_ENV).toBe('from-env');
    expect(process.env.SPRAXIUM_SHARED).toBe('from-env');
  });

  it('overwrites existing values when loadEnv({ override: true }) is used', () => {
    const dir = createTempDir();
    fs.writeFileSync(path.join(dir, '.env'), 'SPRAXIUM_OVERRIDE_KEY=new-value\n');

    trackEnvKeys('SPRAXIUM_OVERRIDE_KEY');
    process.env.SPRAXIUM_OVERRIDE_KEY = 'old-value';

    process.chdir(dir);
    loadEnv({ override: true });

    expect(process.env.SPRAXIUM_OVERRIDE_KEY).toBe('new-value');
  });

  it('preserves shell overrides across case-insensitive reload on any platform via DI', () => {
    let envContent = 'SPRAXIUM_PORT=bad\nSPRAXIUM_SHELL=from-disk\n';
    const cwd = path.resolve('/virtual-spraxium-app');
    const envFilePath = path.resolve(cwd, '.env');
    const fakeFs: EnvFileSystem = {
      isRegularFile: (filePath) => filePath === envFilePath,
      readFile: () => envContent,
    };
    const fakeEnv: NodeJS.ProcessEnv = { spraxium_shell: 'from-shell' };
    const tracker = new EnvOriginTracker(true);
    const loader = new EnvFileLoader(new DotEnvFileReader(fakeFs), fakeEnv, tracker, () => cwd);

    const session = loader.loadInitialSession();
    expect(fakeEnv.SPRAXIUM_PORT).toBe('bad');
    expect(fakeEnv.spraxium_shell).toBe('from-shell');
    expect(fakeEnv.SPRAXIUM_SHELL).toBeUndefined();

    envContent = 'SPRAXIUM_SHELL=from-disk-2\n';
    loader.reloadSession(session);
    expect(fakeEnv.SPRAXIUM_PORT).toBeUndefined();
    expect(fakeEnv.spraxium_shell).toBe('from-shell');
    expect(fakeEnv.SPRAXIUM_SHELL).toBeUndefined();
  });

  it('keeps case-sensitive lookup semantics for Worker-like plain env objects even on Windows', () => {
    const cwd = path.resolve('/virtual-worker-app');
    const envFilePath = path.resolve(cwd, '.env');
    const fakeFs: EnvFileSystem = {
      isRegularFile: (filePath) => filePath === envFilePath,
      readFile: () => 'SPRAXIUM_WORKER_VAR=from-dotenv\n',
    };
    const workerEnv: NodeJS.ProcessEnv = { spraxium_worker_var: 'lowercase-from-parent' };
    const loader = new EnvFileLoader(new DotEnvFileReader(fakeFs), workerEnv, undefined, () => cwd);

    expect(EnvOriginTracker.detectCaseInsensitive(workerEnv)).toBe(false);
    loader.loadInitialSession();
    expect(workerEnv.SPRAXIUM_WORKER_VAR).toBe('from-dotenv');
    expect(workerEnv.spraxium_worker_var).toBe('lowercase-from-parent');
  });
});

describe('EnvValidator — development reload loop', () => {
  it('reloads .env edits, clears removed keys, keeps shell overrides, and updates errors', () => {
    const dir = createTempDir();
    const envPath = path.join(dir, '.env');
    fs.writeFileSync(envPath, 'SPRAXIUM_WATCH_PORT=abc\nSPRAXIUM_WATCH_SHELL=from-disk\n');

    trackEnvKeys('SPRAXIUM_WATCH_PORT', 'SPRAXIUM_WATCH_SHELL');
    process.env.SPRAXIUM_WATCH_SHELL = 'from-shell';
    vi.stubEnv('NODE_ENV', 'development');

    @EnvSchema()
    class WatchEnv {
      @Env('SPRAXIUM_WATCH_PORT', { default: 3000, secret: false })
      @IsPort()
      port!: number;

      @Env('SPRAXIUM_WATCH_SHELL', { secret: false })
      @IsString()
      shellVal!: string;
    }

    let step = 0;
    vi.spyOn(Atomics, 'wait').mockImplementation(() => {
      step += 1;
      if (step === 1) {
        fs.writeFileSync(envPath, 'SPRAXIUM_WATCH_PORT=99999\nSPRAXIUM_WATCH_SHELL=from-disk-2\n');
      } else if (step === 2) {
        fs.writeFileSync(envPath, 'SPRAXIUM_WATCH_SHELL=from-disk-3\n');
      }
      return 'timed-out';
    });

    const reloadError = vi.spyOn(EnvPrinter, 'printReloadError').mockImplementation(() => {});

    process.chdir(dir);
    const result = EnvValidator.validate(WatchEnv, { silent: true });

    expect(result.port).toBe(3000);
    expect(result.shellVal).toBe('from-shell');
    expect(reloadError).toHaveBeenCalledTimes(2);
    expect(reloadError.mock.calls[1][0][0].message).toContain('99999');
  });

  it('recovers from .env edits even when loadEnv() ran earlier and detects received-only changes', () => {
    const dir = createTempDir();
    const envPath = path.join(dir, '.env');
    fs.writeFileSync(envPath, 'SPRAXIUM_PRELOADED_JSON={bad1\n');

    trackEnvKeys('SPRAXIUM_PRELOADED_JSON');
    vi.stubEnv('NODE_ENV', 'development');

    @EnvSchema()
    class PreloadedJsonEnv {
      @Env('SPRAXIUM_PRELOADED_JSON', { secret: false })
      @IsJson()
      payload!: Record<string, unknown>;
    }

    process.chdir(dir);
    loadEnv();

    let step = 0;
    vi.spyOn(Atomics, 'wait').mockImplementation(() => {
      step += 1;
      if (step === 1) {
        fs.writeFileSync(envPath, 'SPRAXIUM_PRELOADED_JSON={bad2\n');
      } else if (step === 2) {
        fs.writeFileSync(envPath, 'SPRAXIUM_PRELOADED_JSON={"ok":true}\n');
      }
      return 'timed-out';
    });

    const reloadError = vi.spyOn(EnvPrinter, 'printReloadError').mockImplementation(() => {});
    const env = EnvValidator.validate(PreloadedJsonEnv, { silent: true });

    expect(env.payload).toEqual({ ok: true });
    expect(reloadError).toHaveBeenCalledTimes(2);
    expect(reloadError.mock.calls[1][0][0].received).toBe('{bad2');
  });

  it('preserves real Windows process.env shell overrides regardless of key casing', () => {
    if (process.platform !== 'win32') return;

    const dir = createTempDir();
    const envPath = path.join(dir, '.env');
    fs.writeFileSync(envPath, 'SPRAXIUM_CASE_PORT=bad\nSPRAXIUM_CASE_SHELL=from-disk\n');

    trackEnvKeys('SPRAXIUM_CASE_PORT', 'SPRAXIUM_CASE_SHELL', 'spraxium_case_shell');
    process.env.spraxium_case_shell = 'from-shell';
    vi.stubEnv('NODE_ENV', 'development');

    @EnvSchema()
    class CaseEnv {
      @Env('SPRAXIUM_CASE_PORT', { secret: false })
      @IsPort()
      port!: number;

      @Env('SPRAXIUM_CASE_SHELL', { secret: false })
      @IsString()
      shellVal!: string;
    }

    vi.spyOn(Atomics, 'wait').mockImplementation(() => {
      fs.writeFileSync(envPath, 'SPRAXIUM_CASE_PORT=4000\nSPRAXIUM_CASE_SHELL=from-disk-2\n');
      return 'timed-out';
    });
    vi.spyOn(EnvPrinter, 'printReloadError').mockImplementation(() => {});

    process.chdir(dir);
    const result = EnvValidator.validate(CaseEnv, { silent: true });
    expect(result.port).toBe(4000);
    expect(result.shellVal).toBe('from-shell');
  });
});

describe('EnvPrinter — formatting, VT sanitization & stream safety', () => {
  it('detects JSON object changes in printReloadDiff instead of comparing [object Object]', () => {
    @EnvSchema()
    class JsonEnv {
      @Env('SPRAXIUM_PRINTER_JSON', { secret: false })
      @IsJson()
      payload!: Record<string, unknown>;
    }

    vi.stubEnv('SPRAXIUM_PRINTER_JSON', '{"a":1}');
    const prev = EnvValidator.validate(JsonEnv, { silent: true, throwOnError: true });
    expect(prev.payload).toEqual({ a: 1 });

    const prevResults = EnvValidator.getBootFields();

    vi.stubEnv('SPRAXIUM_PRINTER_JSON', '{"a":2}');
    EnvValidator.validate(JsonEnv, { silent: true, throwOnError: true });
    const nextResults = EnvValidator.getBootFields();

    const logMock = vi.mocked(nativeLog);
    logMock.mockClear();
    EnvPrinter.printReloadDiff(prevResults, nextResults);

    const output = logMock.mock.calls.map((args) => String(args[0] ?? '')).join('\n');
    expect(output).toContain('{"a":1}');
    expect(output).toContain('{"a":2}');
  });

  it('tolerates transformed objects whose toJSON() returns undefined and strips C1/OSC controls', () => {
    @EnvSchema()
    class CustomObjEnv {
      @Env('SPRAXIUM_TOJSON_UNDEF', { secret: false })
      @Transform(() => ({
        toJSON: () => undefined,
        toString: () => 'safe\u0085label\u009b31m\x1b]0;evil\x07ok',
      }))
      custom!: object;
    }

    vi.stubEnv('SPRAXIUM_TOJSON_UNDEF', 'trigger');
    const logMock = vi.mocked(nativeLog);
    logMock.mockClear();

    const env = EnvValidator.validate(CustomObjEnv, { throwOnError: true });
    expect(env.custom).toBeDefined();

    const output = logMock.mock.calls.map((args) => String(args[0] ?? '')).join('\n');
    expect(output).toContain('safe');
    expect(output).toContain('label');
    expect(output).toContain('ok');
    expect(output).not.toContain('\u0085');
    expect(output).not.toContain('\u009b');
    expect(output).not.toContain('evil');
  });

  it('writes failure output strictly to stderr and masks secret errors', () => {
    const logMock = vi.mocked(nativeLog);
    const errMock = vi.mocked(nativeError);
    logMock.mockClear();
    errMock.mockClear();

    const exitSpy = vi.spyOn(process, 'exit').mockImplementation((() => {
      throw new Error('EXIT');
    }) as never);

    expect(() =>
      EnvPrinter.printFailureAndExit([
        new EnvFieldError('SECRET_KEY', 'invalid_value', true, 'raw-should-mask', 'bad value'),
      ]),
    ).toThrow('EXIT');

    expect(logMock).not.toHaveBeenCalled();
    expect(exitSpy).toHaveBeenCalledWith(1);
    const stderr = errMock.mock.calls.map((args) => String(args[0] ?? '')).join('\n');
    expect(stderr).not.toContain('raw-should-mask');
    expect(stderr).toContain(ICONS.SECRET_MASK);
  });
});
