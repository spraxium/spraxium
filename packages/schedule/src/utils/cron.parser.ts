import { ConfigurationException } from '@spraxium/core';
import { CronExpressionParser } from 'cron-parser';
import { MESSAGES } from '../constants/messages.constant';
import { ScheduleValidator } from '../validation/schedule.validator';

export class CronParser {
  static validate(expression: string, timezone?: string): void {
    CronParser.next(expression, timezone);
  }

  static next(expression: string, timezone?: string, currentDate = new Date()): Date {
    ScheduleValidator.timezone(timezone);
    try {
      if (typeof expression !== 'string') {
        throw new Error('Expression must be a string');
      }
      const trimmed = expression.trim();
      if (trimmed.length === 0) {
        throw new Error('Expression must not be empty');
      }
      const fields = trimmed.split(/\s+/);
      if (fields.length !== 5 && fields.length !== 6) {
        throw new Error(`Expected 5 or 6 cron fields, got ${fields.length}`);
      }
      return CronExpressionParser.parse(trimmed, { currentDate, tz: timezone }).next().toDate();
    } catch (error) {
      throw new ConfigurationException({
        key: 'cronExpression',
        reason: MESSAGES.CRON_INVALID_EXPRESSION(
          expression,
          error instanceof Error ? error.message : String(error),
        ),
      });
    }
  }
}

/** Validates a 5- or 6-field cron expression, throwing `ConfigurationException` on failure. */
export function validateCronExpression(expression: string, timezone?: string): void {
  CronParser.validate(expression, timezone);
}

/** Computes the next execution `Date` for a 5- or 6-field cron expression in the given timezone. */
export function getNextRunDate(expression: string, timezone?: string): Date {
  return CronParser.next(expression, timezone);
}
