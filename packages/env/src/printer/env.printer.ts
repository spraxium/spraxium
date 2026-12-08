import { ANSI, TableBuilder, nativeError, nativeLog } from '@spraxium/logger';
import { ICONS } from '../constants/icons.constant';
import { MESSAGES } from '../constants/messages.constant';
import type { EnvDiffEntry } from '../interfaces/env-diff-entry.interface';
import type { FieldValidationResult } from '../interfaces/field-validation-result.interface';
import type { EnvFieldError } from '../validator/env-field.error';
import { TerminalValueFormatter } from './terminal-value.formatter';

export class EnvPrinter {
  constructor(
    private readonly formatter: TerminalValueFormatter = new TerminalValueFormatter(),
    private readonly env: NodeJS.ProcessEnv = process.env,
  ) {}

  static printSuccess(results: ReadonlyArray<FieldValidationResult>): void {
    new EnvPrinter().printSuccess(results);
  }

  static printFailureAndExit(errors: ReadonlyArray<EnvFieldError>): never {
    return new EnvPrinter().printFailureAndExit(errors);
  }

  static printReloadError(errors: ReadonlyArray<EnvFieldError>): void {
    new EnvPrinter().printReloadError(errors);
  }

  static printReloadDiff(
    prevResults: ReadonlyArray<FieldValidationResult>,
    nextResults: ReadonlyArray<FieldValidationResult>,
  ): void {
    new EnvPrinter().printReloadDiff(prevResults, nextResults);
  }

  printSuccess(results: ReadonlyArray<FieldValidationResult>): void {
    if (results.length === 0) return;
    if (this.env.SHARDS !== undefined) return;

    const table = TableBuilder.create([
      ANSI.bold(ANSI.cyan(MESSAGES.TABLE_VARIABLE)),
      ANSI.bold(ANSI.cyan(MESSAGES.TABLE_VALUE)),
      ANSI.bold(ANSI.cyan(MESSAGES.TABLE_SOURCE)),
    ]);

    for (const { meta, parsed, source } of results) {
      let val: string;
      if (source !== 'absent') {
        val = meta.secret
          ? ANSI.gray(ICONS.SECRET_MASK)
          : ANSI.green(this.formatter.formatForDisplay(parsed));
      } else {
        val = ANSI.gray(MESSAGES.ABSENT_OPTIONAL);
      }
      table.push([ANSI.cyan(meta.envKey), val, ANSI.dim(source)]);
    }

    nativeLog('');
    nativeLog(ANSI.bold(MESSAGES.HEADER_ENVIRONMENT));
    nativeLog(ANSI.dim(MESSAGES.DESC_LOADED_VARS));
    nativeLog(ANSI.dim(MESSAGES.DESC_SECRETS_HINT));
    nativeLog('');
    nativeLog(table.toString());
    nativeLog('');
  }

  printFailureAndExit(errors: ReadonlyArray<EnvFieldError>): never {
    nativeError('');
    nativeError(ANSI.red(ANSI.bold(` ${ICONS.ERROR}  ${MESSAGES.VALIDATION_FAILED}`)));
    nativeError('');
    this.printErrorList(errors);
    nativeError('');
    process.exit(1);
  }

  printReloadError(errors: ReadonlyArray<EnvFieldError>): void {
    nativeError('');
    nativeError(ANSI.red(ANSI.bold(` ${ICONS.ERROR}  ${MESSAGES.RELOAD_FAILED}`)));
    nativeError('');
    this.printErrorList(errors);
    nativeError('');
  }

  printReloadDiff(
    prevResults: ReadonlyArray<FieldValidationResult>,
    nextResults: ReadonlyArray<FieldValidationResult>,
  ): void {
    if (this.env.SHARDS !== undefined) return;

    const prevByKey = new Map<string, FieldValidationResult>();
    for (const result of prevResults) {
      prevByKey.set(result.meta.propertyKey || result.meta.envKey, result);
    }

    const changed: Array<EnvDiffEntry> = [];
    for (const next of nextResults) {
      const prev = prevByKey.get(next.meta.propertyKey || next.meta.envKey);
      const isSecret = next.meta.secret;
      const prevAbsent = !prev || prev.source === 'absent' || prev.parsed === undefined;
      const nextAbsent = next.source === 'absent' || next.parsed === undefined;
      const prevSerialized = prevAbsent ? '' : this.formatter.serialize(prev.parsed);
      const nextSerialized = nextAbsent ? '' : this.formatter.serialize(next.parsed);

      if (prevAbsent === nextAbsent && prevSerialized === nextSerialized) continue;

      const fromLabel = prevAbsent ? MESSAGES.ABSENT : this.formatter.formatForDisplay(prev.parsed);
      const toLabel = nextAbsent ? MESSAGES.ABSENT : this.formatter.formatForDisplay(next.parsed);

      changed.push({
        key: next.meta.envKey,
        from: isSecret ? ANSI.gray(ICONS.SECRET_MASK) : ANSI.dim(fromLabel),
        to: isSecret ? ANSI.gray(ICONS.SECRET_MASK) : ANSI.green(toLabel),
        src: ANSI.dim(next.source),
      });
    }

    if (changed.length === 0) return;

    const table = TableBuilder.create([
      ANSI.bold(ANSI.cyan(MESSAGES.TABLE_VARIABLE)),
      ANSI.bold(ANSI.cyan(MESSAGES.TABLE_FROM)),
      ANSI.bold(ANSI.cyan(MESSAGES.TABLE_TO)),
      ANSI.bold(ANSI.cyan(MESSAGES.TABLE_SOURCE)),
    ]);

    for (const row of changed) {
      table.push([ANSI.cyan(row.key), row.from, row.to, row.src]);
    }

    nativeLog('');
    nativeLog(ANSI.bold(ANSI.cyan(` ${ICONS.RELOAD}  ${MESSAGES.RELOAD_SUCCESS}`)));
    nativeLog('');
    nativeLog(table.toString());
    nativeLog('');
  }

  private printErrorList(errors: ReadonlyArray<EnvFieldError>): void {
    for (const err of errors) {
      const label = this.reasonLabel(err.reason);
      const detail = err.message ? `  ${ANSI.dim(this.formatter.sanitize(err.message))}` : '';
      const receivedValue = err.secret
        ? ANSI.gray(ICONS.SECRET_MASK)
        : ANSI.yellow(this.formatter.formatForDisplay(err.received));
      const received =
        err.received !== undefined ? `  ${ANSI.dim(MESSAGES.LABEL_RECEIVED)} ${receivedValue}` : '';
      nativeError(` ${ANSI.red(ICONS.BULLET)} ${ANSI.cyan(err.key)}  ${label}${received}${detail}`);
    }
  }

  private reasonLabel(reason: EnvFieldError['reason']): string {
    switch (reason) {
      case 'missing':
        return ANSI.red(MESSAGES.REASON_MISSING);
      case 'invalid_value':
        return ANSI.yellow(MESSAGES.REASON_INVALID_VALUE);
    }
  }
}
