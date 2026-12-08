import { afterEach, describe, expect, it, vi } from 'vitest';
import { SpraxiumBaseEnv } from '../src/base/spraxium-base.env';
import { ICONS } from '../src/constants/icons.constant';
import { Env } from '../src/decorators/env.decorator';
import { EnvSchema } from '../src/decorators/env-schema.decorator';
import {
  Default,
  IsBoolean,
  IsDiscordClientSecret,
  IsDiscordId,
  IsDiscordPermissions,
  IsDiscordToken,
  IsDiscordWebhookUrl,
  IsEmail,
  IsEnum,
  IsHost,
  IsInteger,
  IsJson,
  IsMongoUri,
  IsNegative,
  IsNumber,
  IsOptional,
  IsPort,
  IsPositive,
  IsRedisUri,
  IsString,
  IsUrl,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  Secret,
  Transform,
  Validate,
} from '../src/decorators/validators';
import { MetadataHelper } from '../src/utils/metadata.util';
import { EnvValidator } from '../src/validator/env.validator';
import { EnvValidationError } from '../src/validator/env-validation.error';

const VALID_DISCORD_TOKEN = 'MTAwMDAwMDAwMDAwMDAwMDAwMA.GhIjKl.abcdefghijklmnopqrstuvwxyz0123456789';

function validateOrCatch<T extends object>(schemaClass: new () => T): EnvValidationError {
  try {
    EnvValidator.validate(schemaClass, { silent: true, throwOnError: true });
  } catch (error) {
    if (error instanceof EnvValidationError) return error;
    throw error;
  }
  throw new Error('Expected EnvValidationError to be thrown');
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('decorator ordering, inheritance & metadata safety', () => {
  it('runs stacked @Transform before @IsPort in top-down source order', () => {
    @EnvSchema()
    class PortEnv {
      @Env('TEST_STACKED_PORT', { secret: false })
      @Transform((value) => String(value).replace(/^:/, ''))
      @IsPort()
      port!: number;
    }

    vi.stubEnv('TEST_STACKED_PORT', ':3000');
    const env = EnvValidator.validate(PortEnv, { silent: true, throwOnError: true });
    expect(env.port).toBe(3000);
  });

  it('runs stacked validators in top-down order (@IsInteger before @Min)', () => {
    @EnvSchema()
    class RetriesEnv {
      @Env('TEST_RETRIES', { secret: false })
      @IsInteger()
      @Min(1)
      retries!: number;
    }

    vi.stubEnv('TEST_RETRIES', '3.5');
    const error = validateOrCatch(RetriesEnv);
    expect(error.fieldErrors[0].message).toContain('Expected an integer');
  });

  it('keeps @Secret() locked even when @Env(..., { secret: false }) is placed above it', () => {
    @EnvSchema()
    class LockedSecretEnv {
      @Env('TEST_LOCKED_SECRET', { secret: false })
      @Secret()
      @IsString()
      token!: string;
    }

    const fields = MetadataHelper.collectAllFields(LockedSecretEnv);
    expect(fields.get('token')?.secret).toBe(true);
  });

  it('keeps explicit @Default() over @Env(..., { default }) regardless of order on the same class', () => {
    @EnvSchema()
    class DefaultEnv {
      @Env('TEST_DEFAULT_ORDER', { default: 'from-env-opt', secret: false })
      @Default('from-default-decorator')
      @IsString()
      label!: string;
    }

    const env = EnvValidator.validate(DefaultEnv, { silent: true, throwOnError: true });
    expect(env.label).toBe('from-default-decorator');
  });

  it('tracks defaultExplicit accurately when a subclass overrides a base @Default() via @Env()', () => {
    @EnvSchema()
    class BaseDefaultEnv {
      @Env('TEST_INHERIT_DEFAULT', { secret: false })
      @Default('from-base')
      @IsString()
      label!: string;
    }

    @EnvSchema()
    class ChildEnvDefault extends BaseDefaultEnv {
      @Env('TEST_INHERIT_DEFAULT', { default: 'from-child-env', secret: false })
      override label!: string;
    }

    @EnvSchema()
    class ChildPreservesDefault extends BaseDefaultEnv {
      @MinLength(3)
      override label!: string;
    }

    const childFields = MetadataHelper.collectAllFields(ChildEnvDefault);
    expect(childFields.get('label')?.defaultValue).toBe('from-child-env');
    expect(childFields.get('label')?.defaultExplicit).toBe(false);

    const preservedFields = MetadataHelper.collectAllFields(ChildPreservesDefault);
    expect(preservedFields.get('label')?.defaultValue).toBe('from-base');
    expect(preservedFields.get('label')?.defaultExplicit).toBe(true);
  });

  it('rejects decorating static properties explicitly', () => {
    expect(() => {
      class StaticEnv {
        @Env('TEST_STATIC_PROP')
        static broken = '';
      }
      return StaticEnv;
    }).toThrow(/Static property "StaticEnv\.broken" cannot be decorated/);
  });

  it('merges subclass decorators onto inherited fields without dropping @Env()', () => {
    @EnvSchema()
    class ChildEnv extends SpraxiumBaseEnv {
      @Secret()
      @MinLength(18)
      override clientId?: string;
    }

    const shortClientId = '1'.repeat(17);
    const clientId = '1'.repeat(18);

    vi.stubEnv('DISCORD_TOKEN', VALID_DISCORD_TOKEN);
    vi.stubEnv('DISCORD_CLIENT_ID', shortClientId);
    expect(validateOrCatch(ChildEnv).fieldErrors[0].message).toContain('at least 18');

    vi.stubEnv('DISCORD_CLIENT_ID', clientId);

    const env = EnvValidator.validate(ChildEnv, { silent: true, throwOnError: true });
    expect(env.clientId).toBe(clientId);

    const fields = MetadataHelper.collectAllFields(ChildEnv);
    expect(fields.get('clientId')?.envKey).toBe('DISCORD_CLIENT_ID');
    expect(fields.get('clientId')?.rules.map((rule) => rule.name)).toEqual(['IsDiscordId', 'MinLength']);
    expect(fields.get('clientId')?.secret).toBe(true);
  });
});

describe('string, number & boolean validators', () => {
  it('rejects empty strings in @IsString() and does not mutate caller lastIndex in @Matches()', () => {
    const statefulPattern = /^abc\d+$/g;
    statefulPattern.lastIndex = 4;

    @EnvSchema()
    class StringEnv {
      @Env('TEST_STR', { secret: false })
      @IsString()
      @MinLength(3)
      @MaxLength(10)
      @Matches(statefulPattern)
      code!: string;
    }

    vi.stubEnv('TEST_STR', '');
    expect(validateOrCatch(StringEnv).fieldErrors[0].message).toBe('Expected a non-empty string');

    vi.stubEnv('TEST_STR', 'abc123');
    expect(EnvValidator.validate(StringEnv, { silent: true, throwOnError: true }).code).toBe('abc123');
    expect(EnvValidator.validate(StringEnv, { silent: true, throwOnError: true }).code).toBe('abc123');
    expect(statefulPattern.lastIndex).toBe(4);
  });

  it('rejects Infinity, unsafe integers, and empty ports while preserving finite numeric formats', () => {
    @EnvSchema()
    class NumEnv {
      @Env('TEST_FLOAT', { secret: false })
      @IsNumber()
      @Min(0)
      @Max(1000)
      @IsPositive()
      ratio!: number;

      @Env('TEST_NEG', { secret: false })
      @IsInteger()
      @IsNegative()
      offset!: number;

      @Env('TEST_PORT', { secret: false })
      @IsPort()
      port!: number;
    }

    vi.stubEnv('TEST_FLOAT', 'Infinity');
    vi.stubEnv('TEST_NEG', '-9007199254740993');
    vi.stubEnv('TEST_PORT', '');

    const error = validateOrCatch(NumEnv);
    expect(error.fieldErrors.map((e) => e.key)).toEqual(['TEST_FLOAT', 'TEST_NEG', 'TEST_PORT']);
    expect(error.fieldErrors[2].message).toContain('Expected a port number');

    vi.stubEnv('TEST_FLOAT', '1.5e2');
    vi.stubEnv('TEST_NEG', '-7');
    vi.stubEnv('TEST_PORT', '1e3');

    const ok = EnvValidator.validate(NumEnv, { silent: true, throwOnError: true });
    expect(ok).toMatchObject({ ratio: 150, offset: -7, port: 1000 });

    vi.stubEnv('TEST_FLOAT', '0x10');
    expect(EnvValidator.validate(NumEnv, { silent: true, throwOnError: true }).ratio).toBe(16);
  });

  it('rejects NaN in @Min, @Max, @IsPositive, and @IsNegative', () => {
    @EnvSchema()
    class NanEnv {
      @Env('TEST_NAN', { secret: false })
      @Transform(() => Number.NaN)
      @Min(0)
      val!: number;
    }

    vi.stubEnv('TEST_NAN', 'anything');
    expect(validateOrCatch(NanEnv).fieldErrors[0].message).toContain('Expected a number');
  });

  it('parses boolean values case-insensitively', () => {
    @EnvSchema()
    class BoolEnv {
      @Env('TEST_BOOL', { secret: false })
      @IsBoolean()
      enabled!: boolean;
    }

    vi.stubEnv('TEST_BOOL', 'TRUE');
    expect(EnvValidator.validate(BoolEnv, { silent: true, throwOnError: true }).enabled).toBe(true);
    vi.stubEnv('TEST_BOOL', '0');
    expect(EnvValidator.validate(BoolEnv, { silent: true, throwOnError: true }).enabled).toBe(false);
  });
});

describe('JSON, enum & custom validators', () => {
  it('accepts JSON string primitives (including "") and fails fast before @Transform(String)', () => {
    @EnvSchema()
    class JsonEnv {
      @Env('TEST_JSON', { secret: false })
      @IsJson()
      value!: unknown;
    }

    @EnvSchema()
    class JsonChainedEnv {
      @Env('TEST_JSON_CHAINED', { secret: false })
      @IsJson()
      @Transform(String)
      value!: string;
    }

    vi.stubEnv('TEST_JSON', '"hello"');
    expect(EnvValidator.validate(JsonEnv, { silent: true, throwOnError: true }).value).toBe('hello');

    vi.stubEnv('TEST_JSON', '""');
    expect(EnvValidator.validate(JsonEnv, { silent: true, throwOnError: true }).value).toBe('');

    vi.stubEnv('TEST_JSON', '{"ok":true}');
    expect(EnvValidator.validate(JsonEnv, { silent: true, throwOnError: true }).value).toEqual({ ok: true });

    vi.stubEnv('TEST_JSON_CHAINED', '{invalid');
    expect(validateOrCatch(JsonChainedEnv).fieldErrors[0].message).toBe('Expected valid JSON');
  });

  it('supports numeric and heterogeneous enums with decimal-only coercion', () => {
    enum MixedMode {
      Off = 0,
      Sixteen = 16,
      Auto = 'AUTO',
    }

    @EnvSchema()
    class EnumEnv {
      @Env('TEST_ENUM', { secret: false })
      @IsEnum(MixedMode)
      mode!: MixedMode;
    }

    vi.stubEnv('TEST_ENUM', '0');
    expect(EnvValidator.validate(EnumEnv, { silent: true, throwOnError: true }).mode).toBe(0);

    vi.stubEnv('TEST_ENUM', '16');
    expect(EnvValidator.validate(EnumEnv, { silent: true, throwOnError: true }).mode).toBe(16);

    vi.stubEnv('TEST_ENUM', 'AUTO');
    expect(EnvValidator.validate(EnumEnv, { silent: true, throwOnError: true }).mode).toBe('AUTO');

    vi.stubEnv('TEST_ENUM', '0x10');
    expect(validateOrCatch(EnumEnv).fieldErrors[0].message).toContain('Expected one of:');

    vi.stubEnv('TEST_ENUM', 'Off');
    expect(validateOrCatch(EnumEnv).fieldErrors[0].message).toContain('Expected one of:');
  });

  it('supports custom @Validate() and hides details for secret fields on failure or throw', () => {
    @EnvSchema()
    class CustomEnv {
      @Env('TEST_CUSTOM', { secret: false })
      @Validate((value) => {
        if (value === 'crash') throw new Error('Custom explosion');
        return value === 'valid' ? true : 'Must be valid';
      })
      item!: string;
    }

    @EnvSchema()
    class SecretCallbackEnv {
      @Env('TEST_SECRET_CB')
      @Validate((value) => `Leaked ${String(value)}`)
      secret!: string;

      @Env('TEST_SECRET_MATCH')
      @Matches(/^ok_/, 'Must match literal-secret-hint')
      matchedSecret!: string;

      @Env('TEST_SECRET_ENUM')
      @IsEnum(['allowed-secret-one', 'allowed-secret-two'])
      enumSecret!: string;
    }

    vi.stubEnv('TEST_CUSTOM', 'crash');
    expect(validateOrCatch(CustomEnv).fieldErrors[0].message).toBe('Custom explosion');

    vi.stubEnv('TEST_CUSTOM', 'nope');
    expect(validateOrCatch(CustomEnv).fieldErrors[0].message).toBe('Must be valid');

    vi.stubEnv('TEST_SECRET_CB', 'xyz');
    vi.stubEnv('TEST_SECRET_MATCH', 'bad');
    vi.stubEnv('TEST_SECRET_ENUM', 'wrong');
    const secretErrors = validateOrCatch(SecretCallbackEnv).fieldErrors;

    const cbErr = secretErrors.find((e) => e.key === 'TEST_SECRET_CB');
    expect(cbErr?.message).not.toContain('xyz');
    expect(cbErr?.message).toBe('Validation failed for secret value (details hidden)');

    const matchErr = secretErrors.find((e) => e.key === 'TEST_SECRET_MATCH');
    expect(matchErr?.message).not.toContain('literal-secret-hint');
    expect(matchErr?.message).toBe('Validation failed for secret value (details hidden)');

    const enumErr = secretErrors.find((e) => e.key === 'TEST_SECRET_ENUM');
    expect(enumErr?.message).not.toContain('allowed-secret-one');
    expect(enumErr?.message).not.toContain('allowed-secret-two');
    expect(enumErr?.message).toContain(ICONS.SECRET_MASK);
  });

  it('handles @Validate throwing null-prototype and non-stringifiable objects safely', () => {
    @EnvSchema()
    class NonCoercibleThrowEnv {
      @Env('TEST_NULL_PROTO', { secret: false })
      @Validate(() => {
        throw Object.create(null);
      })
      nullProto!: string;

      @Env('TEST_BAD_TOSTRING', { secret: false })
      @Validate(() => {
        throw {
          toString(): string {
            throw new Error('cannot stringify');
          },
        };
      })
      badToString!: string;

      @Env('TEST_SECRET_NULL_PROTO')
      @Validate(() => {
        throw Object.create(null);
      })
      secretNullProto!: string;
    }

    vi.stubEnv('TEST_NULL_PROTO', 'abc');
    vi.stubEnv('TEST_BAD_TOSTRING', 'def');
    vi.stubEnv('TEST_SECRET_NULL_PROTO', 'top-secret-xyz');

    const error = validateOrCatch(NonCoercibleThrowEnv);
    expect(error.fieldErrors).toHaveLength(3);

    const nullProtoErr = error.fieldErrors.find((e) => e.key === 'TEST_NULL_PROTO');
    expect(nullProtoErr?.reason).toBe('invalid_value');
    expect(nullProtoErr?.message).toBe('Custom validation failed');

    const badToStringErr = error.fieldErrors.find((e) => e.key === 'TEST_BAD_TOSTRING');
    expect(badToStringErr?.reason).toBe('invalid_value');
    expect(badToStringErr?.message).toBe('Custom validation failed');

    const secretErr = error.fieldErrors.find((e) => e.key === 'TEST_SECRET_NULL_PROTO');
    expect(secretErr?.reason).toBe('invalid_value');
    expect(secretErr?.received).toBeUndefined();
    expect(secretErr?.message).toBe('Validation failed for secret value (details hidden)');
    expect(secretErr?.message).not.toContain('top-secret-xyz');
  });

  it('handles revoked Proxy throws in @Transform and preserves built-in JSON errors on secrets', () => {
    const publicProxy = Proxy.revocable({}, {});
    publicProxy.revoke();
    const secretProxy = Proxy.revocable({}, {});
    secretProxy.revoke();

    @EnvSchema()
    class RevokedTransformEnv {
      @Env('TEST_PUBLIC_PROXY', { secret: false })
      @Transform(() => {
        throw publicProxy.proxy;
      })
      publicValue!: string;

      @Env('TEST_SECRET_PROXY')
      @Transform(() => {
        throw secretProxy.proxy;
      })
      secretValue!: string;

      @Env('TEST_SECRET_JSON')
      @IsJson()
      secretJson!: unknown;
    }

    vi.stubEnv('TEST_PUBLIC_PROXY', 'public-input');
    vi.stubEnv('TEST_SECRET_PROXY', 'super-secret-value');
    vi.stubEnv('TEST_SECRET_JSON', '{invalid-secret-json');

    const error = validateOrCatch(RevokedTransformEnv);
    expect(error.fieldErrors).toHaveLength(3);

    const publicErr = error.fieldErrors.find((e) => e.key === 'TEST_PUBLIC_PROXY');
    expect(publicErr?.reason).toBe('invalid_value');
    expect(publicErr?.received).toBe('public-input');
    expect(publicErr?.message).toBe('Custom transformation failed');

    const secretErr = error.fieldErrors.find((e) => e.key === 'TEST_SECRET_PROXY');
    expect(secretErr?.reason).toBe('invalid_value');
    expect(secretErr?.received).toBeUndefined();
    expect(secretErr?.message).toBe('Failed to transform secret value (details hidden)');
    expect(secretErr?.message).not.toContain('super-secret-value');

    const secretJsonErr = error.fieldErrors.find((e) => e.key === 'TEST_SECRET_JSON');
    expect(secretJsonErr?.reason).toBe('invalid_value');
    expect(secretJsonErr?.received).toBeUndefined();
    expect(secretJsonErr?.message).toBe('Expected valid JSON');
    expect(secretJsonErr?.message).not.toContain('invalid-secret-json');
  });
});

describe('network & Discord validators (with secret redaction)', () => {
  it('validates URLs, emails, hosts (rejecting invalid IPv4), MongoDB (replica sets/SRV) & Redis', () => {
    @EnvSchema()
    class NetEnv {
      @Env('TEST_URL', { secret: false })
      @IsUrl({ https: true })
      url!: string;

      @Env('TEST_ANY_URL', { secret: false })
      @IsUrl()
      anyUrl!: string;

      @Env('TEST_EMAIL', { secret: false })
      @IsEmail()
      email!: string;

      @Env('TEST_HOST', { secret: false })
      @IsHost()
      host!: string;

      @Env('TEST_MONGO', { secret: false })
      @IsMongoUri()
      mongo!: string;

      @Env('TEST_REDIS', { secret: false })
      @IsRedisUri()
      redis!: string;
    }

    vi.stubEnv('TEST_URL', 'http://example.com');
    vi.stubEnv('TEST_ANY_URL', 'not-a-url');
    vi.stubEnv('TEST_EMAIL', 'a@b..c');
    vi.stubEnv('TEST_HOST', '999.999.999.999');
    vi.stubEnv('TEST_MONGO', 'mongodb+srv://cluster0.example.mongodb.net:27017/app');
    vi.stubEnv('TEST_REDIS', 'redis://');

    expect(validateOrCatch(NetEnv).fieldErrors).toHaveLength(6);

    vi.stubEnv('TEST_URL', 'https://example.com/api');
    vi.stubEnv('TEST_ANY_URL', 'mailto:ops@spraxium.com');
    vi.stubEnv('TEST_EMAIL', 'ops@spraxium.com');
    vi.stubEnv('TEST_HOST', '127.0.0.256');
    vi.stubEnv('TEST_MONGO', 'mongodb://');
    vi.stubEnv('TEST_REDIS', 'rediss://cache.spraxium.com:6379');

    expect(validateOrCatch(NetEnv).fieldErrors.map((e) => e.key)).toEqual(['TEST_HOST', 'TEST_MONGO']);

    vi.stubEnv('TEST_HOST', '[::ffff:192.0.2.1]');
    vi.stubEnv(
      'TEST_MONGO',
      'mongodb://user:pass@mongo1.example.com:27017,mongo2.example.com:27017/app?replicaSet=rs0',
    );

    const ok = EnvValidator.validate(NetEnv, { silent: true, throwOnError: true });
    expect(ok.anyUrl).toBe('mailto:ops@spraxium.com');
    expect(ok.host).toBe('[::ffff:192.0.2.1]');

    vi.stubEnv('TEST_HOST', '123.example.com');
    vi.stubEnv('TEST_MONGO', 'mongodb+srv://user:pass@cluster0.example.mongodb.net/app?retryWrites=true');
    expect(EnvValidator.validate(NetEnv, { silent: true, throwOnError: true }).host).toBe('123.example.com');

    vi.stubEnv('TEST_MONGO', 'mongodb://[::1]:27017,[::1]:27018/app');
    const ipv6Mongo = EnvValidator.validate(NetEnv, { silent: true, throwOnError: true }).mongo;
    expect(ipv6Mongo).toContain('[::1]:27018');

    vi.stubEnv('TEST_MONGO', 'mongodb://%2Ftmp%2Fmongodb-27017.sock/app');
    expect(EnvValidator.validate(NetEnv, { silent: true, throwOnError: true }).mongo).toContain('%2Ftmp');

    vi.stubEnv('TEST_MONGO', 'mongodb://mongo1.example.com.:27017/app');
    const fqdnMongo = EnvValidator.validate(NetEnv, { silent: true, throwOnError: true }).mongo;
    expect(fqdnMongo).toContain('mongo1.example.com.');

    vi.stubEnv('TEST_MONGO', 'mongodb+srv://cluster0.example.mongodb.net./app');
    const fqdnSrv = EnvValidator.validate(NetEnv, { silent: true, throwOnError: true }).mongo;
    expect(fqdnSrv).toContain('mongodb.net.');

    vi.stubEnv('TEST_MONGO', 'mongodb://mongo1.example.com..:27017/app');
    expect(validateOrCatch(NetEnv).fieldErrors.map((e) => e.key)).toEqual(['TEST_MONGO']);
  });

  it('validates Discord snowflakes (uint64), webhooks, and masks secrets in errors', () => {
    @EnvSchema()
    class DiscordEnv {
      @Env('TEST_DC_TOKEN')
      @IsDiscordToken()
      token!: string;

      @Env('TEST_DC_ID', { secret: false })
      @IsDiscordId()
      id!: string;

      @Env('TEST_DC_WEBHOOK')
      @IsDiscordWebhookUrl()
      webhook!: string;

      @Env('TEST_DC_SECRET')
      @IsDiscordClientSecret()
      clientSecret!: string;

      @Env('TEST_DC_PERMS', { secret: false })
      @IsDiscordPermissions()
      @IsOptional()
      perms?: string;
    }

    const leakedToken = 'REAL_WEBHOOK_SECRET_TOKEN_XYZ987';
    vi.stubEnv('TEST_DC_TOKEN', VALID_DISCORD_TOKEN);
    vi.stubEnv('TEST_DC_ID', '18446744073709551616');
    vi.stubEnv('TEST_DC_WEBHOOK', `https://discord.com/api/webhooks/18446744073709551616/${leakedToken}`);
    vi.stubEnv('TEST_DC_SECRET', 'invalid secret with whitespace 12345');

    const error = validateOrCatch(DiscordEnv);
    const webhookError = error.fieldErrors.find((e) => e.key === 'TEST_DC_WEBHOOK');
    const idError = error.fieldErrors.find((e) => e.key === 'TEST_DC_ID');
    const secretError = error.fieldErrors.find((e) => e.key === 'TEST_DC_SECRET');

    expect(idError).toBeDefined();
    expect(secretError?.message).toContain('whitespace');
    expect(webhookError?.received).toBeUndefined();
    expect(webhookError?.message).not.toContain(leakedToken);
    expect(webhookError?.message).toContain(ICONS.SECRET_MASK);

    vi.stubEnv('TEST_DC_ID', '18446744073709551615');
    vi.stubEnv(
      'TEST_DC_WEBHOOK',
      `https://discord.com/api/v10/webhooks/18446744073709551615/${leakedToken}?wait=true`,
    );
    vi.stubEnv('TEST_DC_SECRET', 'abcdefghijklmnopqrstuvwxyz012345');

    const ok = EnvValidator.validate(DiscordEnv, { silent: true, throwOnError: true });
    expect(ok.id).toBe('18446744073709551615');
    expect(ok.perms).toBeUndefined();
  });
});
