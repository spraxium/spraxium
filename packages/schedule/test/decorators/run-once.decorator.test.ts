import 'reflect-metadata';
import { ConfigurationException } from '@spraxium/core';
import { describe, expect, it } from 'vitest';
import { SCHEDULE_METADATA_KEYS } from '../../src/constants/metadata-keys.constant';
import { AfterOnline } from '../../src/decorators/after-online.decorator';
import { Cron } from '../../src/decorators/cron.decorator';
import { Interval } from '../../src/decorators/interval.decorator';
import { RunOnce } from '../../src/decorators/run-once.decorator';
import { Timeout } from '../../src/decorators/timeout.decorator';
import type { CronJobMetadata } from '../../src/interfaces/cron-job-metadata.interface';
import type { RunOnceJobMetadata } from '../../src/interfaces/run-once-job-metadata.interface';
import { JobMetadataReader } from '../../src/metadata/job-metadata.reader';

function expectConfigurationException(fn: () => unknown, expectedReason: string): void {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(ConfigurationException);
    if (error instanceof ConfigurationException) {
      expect(typeof error.props.reason).toBe('string');
      expect(error.props.reason).toContain(expectedReason);
      return;
    }
  }
  throw new Error(`Expected ConfigurationException with reason containing "${expectedReason}"`);
}

describe('@RunOnce and schedule decorator validation', () => {
  it('stores a defensive Date clone and merges options on @RunOnce', () => {
    const proto = {};
    const date = new Date('2027-03-15T10:30:00Z');
    RunOnce(date, { name: 'once-job', description: 'Run once', disabled: true, local: true })(
      proto,
      'run',
      {} as PropertyDescriptor,
    );
    date.setUTCFullYear(2030);

    const meta = Reflect.getMetadata(SCHEDULE_METADATA_KEYS.RUN_ONCE, proto, 'run') as RunOnceJobMetadata;
    expect(meta.date.toISOString()).toBe('2027-03-15T10:30:00.000Z');
    expect(meta.name).toBe('once-job');
    expect(meta.description).toBe('Run once');
    expect(meta.disabled).toBe(true);
    expect(meta.local).toBe(true);
  });

  it('rejects invalid or non-Date values in @RunOnce', () => {
    expectConfigurationException(
      () => RunOnce(new Date('invalid')),
      '@RunOnce requires a valid Date instance',
    );
    expectConfigurationException(
      () => RunOnce('2027-01-01' as unknown as Date),
      '@RunOnce requires a valid Date instance',
    );
  });

  it('supports the local option across all schedule decorators and rejects non-boolean values', () => {
    const proto = {};
    Cron('* * * * *', { local: true })(proto, 'cronJob', {} as PropertyDescriptor);
    Interval(1_000, { local: true })(proto, 'intervalJob', {} as PropertyDescriptor);
    Timeout(1_000, { local: true })(proto, 'timeoutJob', {} as PropertyDescriptor);
    AfterOnline(1_000, { local: true })(proto, 'afterOnlineJob', {} as PropertyDescriptor);

    const cronMeta = Reflect.getMetadata(SCHEDULE_METADATA_KEYS.CRON, proto, 'cronJob') as CronJobMetadata;
    expect(cronMeta.local).toBe(true);
    expectConfigurationException(
      () => Cron('* * * * *', { local: 'yes' as unknown as boolean }),
      'local must be a boolean',
    );
  });

  it('rejects class fields, accessors, non-functions, static methods and stacked decorators', () => {
    const proto = {};
    const decorator = Interval(1_000);
    const applyWithoutDescriptor = decorator as unknown as (
      target: object,
      key: string | symbol,
      descriptor?: PropertyDescriptor,
    ) => void;

    expectConfigurationException(
      () => applyWithoutDescriptor(proto, 'arrowField', undefined),
      'Schedule decorators require an instance method',
    );
    expectConfigurationException(
      () => decorator(proto, 'getter', { get: () => 1 }),
      'Schedule decorators require an instance method',
    );
    expectConfigurationException(
      () => decorator(proto, 'setter', { set: () => {} }),
      'Schedule decorators require an instance method',
    );
    expectConfigurationException(
      () => decorator(proto, 'prop', { value: 42 }),
      'Schedule decorators require an instance method',
    );

    class StaticHost {}
    expectConfigurationException(
      () => decorator(StaticHost, 'staticMethod', { value: () => {} }),
      'Static scheduled methods are not supported',
    );

    decorator(proto, 'stacked', { value: () => {} });
    expectConfigurationException(
      () => Timeout(500)(proto, 'stacked', { value: () => {} }),
      'Multiple schedule decorators on stacked',
    );
  });

  it('discovers inherited jobs and respects subclass overrides via real decorators', () => {
    class BaseTasks {
      @Interval(1_000, { name: 'base-interval', local: true })
      tick(): void {}
    }

    class InheritedTasks extends BaseTasks {}

    class SuppressedTasks extends BaseTasks {
      override tick(): void {}
    }

    class OverriddenTasks extends BaseTasks {
      @Timeout(2_500, { name: 'sub-timeout' })
      override tick(): void {}
    }

    const reader = new JobMetadataReader();

    const inherited = reader.read(new InheritedTasks());
    expect(inherited).toHaveLength(1);
    expect(inherited[0]?.metadata.type).toBe('interval');
    expect(inherited[0]?.metadata.local).toBe(true);

    expect(reader.read(new SuppressedTasks())).toHaveLength(0);

    const overridden = reader.read(new OverriddenTasks());
    expect(overridden).toHaveLength(1);
    expect(overridden[0]?.metadata.type).toBe('timeout');
    expect(overridden[0]?.metadata.name).toBe('sub-timeout');
  });
});
