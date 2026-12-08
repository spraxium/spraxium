import 'reflect-metadata';
import { ANSI, nativeError, nativeLog, nativeWarn } from '@spraxium/logger';
import { ICONS } from '../constants/icons.constant';
import { MESSAGES } from '../constants/messages.constant';
import { ENV_SCHEMA_METADATA_KEY } from '../constants/metadata-keys.constant';
import type { EnvFieldMeta } from '../interfaces/env-field-meta.interface';
import type { EnvLoadSession } from '../interfaces/env-load-session.interface';
import type { FieldValidationResult } from '../interfaces/field-validation-result.interface';
import type { ValidateOptions } from '../interfaces/validate-options.interface';
import { EnvPrinter } from '../printer/env.printer';
import type { EnvConstructor } from '../types/env-constructor.type';
import { EnvFileLoader } from '../utils/env-file.loader';
import { MetadataHelper } from '../utils/metadata.util';
import { EnvBootSnapshotBuilder } from './env-boot-snapshot.builder';
import type { EnvFieldError } from './env-field.error';
import { EnvValidationError } from './env-validation.error';
import { FieldValidator } from './field.validator';

export class EnvValidator {
  private static readonly POLL_MS = 500;
  private static readonly MAX_WAIT_MS = 5 * 60 * 1000;

  private static readonly bootSnapshotBuilder = new EnvBootSnapshotBuilder();
  private static bootFields: Array<FieldValidationResult> = [];

  constructor(
    private readonly fileLoader: EnvFileLoader = EnvFileLoader.createDefault(),
    private readonly fieldValidator: FieldValidator = new FieldValidator(process.env),
    private readonly snapshotBuilder: EnvBootSnapshotBuilder = EnvValidator.bootSnapshotBuilder,
    private readonly env: NodeJS.ProcessEnv = process.env,
  ) {}

  /** Returns isolated, secret-redacted diagnostic snapshots from the last boot. */
  static getBootFields(): Array<FieldValidationResult> {
    return EnvValidator.bootSnapshotBuilder.buildAll(EnvValidator.bootFields);
  }

  /**
   * Synchronously loads the active `.env` file, validates all decorated fields on `schemaClass`,
   * waits for fixes in development (unless disabled), and returns a hydrated schema instance.
   *
   * @param schemaClass Class decorated with `@EnvSchema()` and `@Env()` field decorators.
   * @param options Optional validation controls (`silent`, `waitForFix`, `throwOnError`).
   * @throws EnvValidationError When `options.throwOnError` is `true` and validation fails.
   */
  static validate<T extends object>(schemaClass: new () => T, options?: ValidateOptions): T {
    return new EnvValidator().validate(schemaClass, options);
  }

  validate<T extends object>(schemaClass: new () => T, options?: ValidateOptions): T {
    const silent = options?.silent ?? false;
    const session = this.fileLoader.loadInitialSession();

    this.warnIfMissingSchema(schemaClass, silent);
    const fields = this.collectValidatedFields(schemaClass, silent);

    let results = this.validateFields(fields);
    const errors = this.extractErrors(results);

    if (errors.length > 0) {
      results = this.handleValidationFailure(fields, results, errors, session, options, silent);
    }

    if (!silent) {
      EnvPrinter.printSuccess(results);
    }

    EnvValidator.bootFields = this.snapshotBuilder.buildAll(results);
    return this.hydrateSchema(schemaClass, results);
  }

  private warnIfMissingSchema(schemaClass: { name: string }, silent: boolean): void {
    const hasOwnSchema = Reflect.getOwnMetadata(ENV_SCHEMA_METADATA_KEY, schemaClass);
    if (!hasOwnSchema && !silent) {
      nativeWarn(MESSAGES.WARN_MISSING_SCHEMA(schemaClass.name));
    }
  }

  private collectValidatedFields<T extends object>(
    schemaClass: new () => T,
    silent: boolean,
  ): Array<EnvFieldMeta> {
    const fieldsMap = MetadataHelper.collectAllFields(schemaClass as unknown as EnvConstructor);
    const fields: Array<EnvFieldMeta> = [];

    for (const field of fieldsMap.values()) {
      if (field.envKey === '') {
        if (field.rules.length > 0 && !silent) {
          nativeWarn(MESSAGES.WARN_MISSING_ENV_KEY(schemaClass.name, field.propertyKey));
        }
        continue;
      }

      fields.push(field);
    }

    return fields;
  }

  private validateFields(fields: ReadonlyArray<EnvFieldMeta>): Array<FieldValidationResult> {
    const results: Array<FieldValidationResult> = [];
    for (const field of fields) {
      results.push(this.fieldValidator.validate(field));
    }
    return results;
  }

  private extractErrors(results: ReadonlyArray<FieldValidationResult>): Array<EnvFieldError> {
    const errors: Array<EnvFieldError> = [];
    for (const result of results) {
      if (result.error !== null) {
        errors.push(result.error);
      }
    }
    return errors;
  }

  private handleValidationFailure(
    fields: ReadonlyArray<EnvFieldMeta>,
    initialResults: Array<FieldValidationResult>,
    initialErrors: Array<EnvFieldError>,
    session: EnvLoadSession,
    options: ValidateOptions | undefined,
    silent: boolean,
  ): Array<FieldValidationResult> {
    const shouldWait =
      this.env.NODE_ENV === 'development' && options?.waitForFix !== false && !options?.throwOnError;

    if (!shouldWait) {
      if (options?.throwOnError) {
        throw new EnvValidationError(initialErrors);
      }

      EnvPrinter.printFailureAndExit(initialErrors);
    }

    return this.waitForEnvFix(fields, initialResults, initialErrors, session, silent);
  }

  private waitForEnvFix(
    fields: ReadonlyArray<EnvFieldMeta>,
    initialResults: Array<FieldValidationResult>,
    initialErrors: Array<EnvFieldError>,
    session: EnvLoadSession,
    silent: boolean,
  ): Array<FieldValidationResult> {
    let errors = initialErrors;
    let errorSig = this.buildErrorSignature(initialErrors);
    let prevResults = initialResults;

    EnvPrinter.printReloadError(errors);
    if (!silent) {
      nativeLog(ANSI.yellow(MESSAGES.WATCHING_ENV) + ANSI.dim(MESSAGES.HINT_SAVE_TO_RETRY));
    }

    const sleepBuffer = new Int32Array(new SharedArrayBuffer(4));
    let elapsed = 0;

    while (errors.length > 0) {
      Atomics.wait(sleepBuffer, 0, 0, EnvValidator.POLL_MS);
      elapsed += EnvValidator.POLL_MS;

      if (elapsed >= EnvValidator.MAX_WAIT_MS) {
        nativeError(ANSI.red(`\n${ICONS.ERROR} ${MESSAGES.TIMED_OUT}\n`));
        EnvPrinter.printFailureAndExit(errors);
      }

      this.fileLoader.reloadSession(session);

      const nextResults = this.validateFields(fields);
      const nextErrors = this.extractErrors(nextResults);

      if (nextErrors.length === 0) {
        if (!silent) {
          nativeLog(ANSI.green(`${ICONS.SUCCESS} ${MESSAGES.ENV_FIXED}`));
          EnvPrinter.printReloadDiff(prevResults, nextResults);
        }
        return nextResults;
      }

      const nextSig = this.buildErrorSignature(nextErrors);
      if (nextSig !== errorSig) {
        EnvPrinter.printReloadError(nextErrors);
        errors = nextErrors;
        errorSig = nextSig;
      }

      prevResults = nextResults;
    }

    return prevResults;
  }

  private buildErrorSignature(errors: ReadonlyArray<EnvFieldError>): string {
    const parts: Array<string> = [];
    for (const err of errors) {
      const received = err.received === undefined ? '<undefined>' : err.received;
      parts.push(`${err.key}:${err.reason}:${received}:${err.message ?? ''}`);
    }
    return parts.join('\n');
  }

  private hydrateSchema<T extends object>(
    schemaClass: new () => T,
    results: ReadonlyArray<FieldValidationResult>,
  ): T {
    const instance = new schemaClass();
    const record = instance as Record<string, unknown>;

    for (const result of results) {
      if (result.parsed !== undefined) {
        record[result.meta.propertyKey] = result.parsed;
      }
    }

    return instance;
  }
}
