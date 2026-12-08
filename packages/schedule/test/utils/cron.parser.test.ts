import { describe, expect, it } from 'vitest';
import { CronExpression } from '../../src/enums/cron-expression.enum';
import { getNextRunDate, validateCronExpression } from '../../src/utils/cron.parser';

describe('validateCronExpression', () => {
  it('accepts a valid 5-field expression', () => {
    expect(() => validateCronExpression('* * * * *')).not.toThrow();
  });

  it('accepts a valid 6-field expression with seconds', () => {
    expect(() => validateCronExpression('* * * * * *')).not.toThrow();
  });

  it('accepts a specific schedule expression', () => {
    expect(() => validateCronExpression('0 9 * * 1-5')).not.toThrow();
  });

  it('throws ConfigurationException for an invalid expression', () => {
    expect(() => validateCronExpression('invalid')).toThrow();
  });

  it('throws for an out-of-range value', () => {
    expect(() => validateCronExpression('99 * * * *')).toThrow();
  });

  it('rejects expressions without 5 or 6 fields', () => {
    const invalid = ['', '   ', '5', '1 1', '* * *', '* * * *', '* * * * * * *', '@daily', '@hourly'];
    for (const expression of invalid) {
      expect(() => validateCronExpression(expression)).toThrow();
    }
  });

  it('rejects invalid or whitespace-only timezones', () => {
    expect(() => validateCronExpression('* * * * *', '   ')).toThrow();
    expect(() => validateCronExpression('* * * * *', 'Invalid/Timezone')).toThrow();
  });

  it('accepts leap-day and last-day-of-month expressions', () => {
    expect(() => validateCronExpression('0 0 29 2 *')).not.toThrow();
    expect(() => validateCronExpression('0 0 L * *')).not.toThrow();
  });

  it('accepts every built-in CronExpression preset', () => {
    for (const expression of Object.values(CronExpression)) {
      expect(() => validateCronExpression(expression)).not.toThrow();
      expect(getNextRunDate(expression)).toBeInstanceOf(Date);
    }
  });
});

describe('getNextRunDate', () => {
  it('returns a Date in the future for a wildcard expression', () => {
    const next = getNextRunDate('* * * * *');
    expect(next).toBeInstanceOf(Date);
    expect(next.getTime()).toBeGreaterThan(Date.now());
  });

  it('returns a Date in the future for a 6-field expression', () => {
    const next = getNextRunDate('* * * * * *');
    expect(next).toBeInstanceOf(Date);
    expect(next.getTime()).toBeGreaterThan(Date.now());
  });

  it('returns a Date in the future for a specific hour', () => {
    const next = getNextRunDate('0 0 * * *');
    expect(next).toBeInstanceOf(Date);
    expect(next.getTime()).toBeGreaterThan(Date.now());
  });

  it('respects timezone option without throwing', () => {
    expect(() => getNextRunDate('0 9 * * *', 'America/New_York')).not.toThrow();
  });

  it('returns different results for different expressions', () => {
    const everyMinute = getNextRunDate('* * * * *');
    const everyHour = getNextRunDate('0 * * * *');
    expect(everyMinute.getTime()).not.toBe(everyHour.getTime());
  });
});
