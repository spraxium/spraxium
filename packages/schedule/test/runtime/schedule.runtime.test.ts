import 'reflect-metadata';
import { ConfigurationException, ModuleLoader } from '@spraxium/core';
import { logger } from '@spraxium/logger';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AfterOnline } from '../../src/decorators/after-online.decorator';
import { Cron } from '../../src/decorators/cron.decorator';
import { Interval } from '../../src/decorators/interval.decorator';
import { RunOnce } from '../../src/decorators/run-once.decorator';
import { Timeout } from '../../src/decorators/timeout.decorator';
import type { ScheduleConfig } from '../../src/interfaces/schedule-config.interface';
import type { ScheduleDriver } from '../../src/interfaces/schedule-driver.interface';
import { JobLeaseService } from '../../src/runtime/job-lease.service';
import { ScheduleRegistry } from '../../src/runtime/schedule.registry';
import { scheduleSchema } from '../../src/schedule.schema';
import { ScheduleValidator } from '../../src/validation/schedule.validator';

interface Deferred<T = void> {
  promise: Promise<T>;
  resolve: (value: T) => void;
}

function createDeferred<T = void>(): Deferred<T> {
  let resolve: (value: T) => void = () => {};
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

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

function createSpyDriver() {
  return {
    init: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
    destroy: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
    acquireLock: vi.fn<(jobName: string, ttlMs: number) => Promise<boolean>>().mockResolvedValue(true),
    releaseLock: vi.fn<(jobName: string) => Promise<void>>().mockResolvedValue(undefined),
    renewLock: vi.fn<(jobName: string, ttlMs: number) => Promise<boolean>>().mockResolvedValue(true),
  } satisfies ScheduleDriver;
}

describe('Schedule runtime', () => {
  const registries: Array<ScheduleRegistry> = [];

  function createRegistry(config?: ScheduleConfig) {
    const before = new Set(ModuleLoader.instanceScanners);
    const registry = new ScheduleRegistry(config);
    registries.push(registry);

    let scanner: ((instance: unknown, scope?: ModuleLoader) => void) | undefined;
    for (const candidate of ModuleLoader.instanceScanners) {
      if (!before.has(candidate)) {
        scanner = candidate;
        break;
      }
    }
    return { registry, scanner };
  }

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-01T12:00:00Z'));
  });

  afterEach(async () => {
    while (registries.length > 0) {
      const registry = registries.pop();
      if (registry) await registry.shutdown();
    }
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('removes its ModuleLoader scanner when pre-boot scanning fails', () => {
    const initialSize = ModuleLoader.instanceScanners.size;
    const { scanner } = createRegistry();
    expect(ModuleLoader.instanceScanners.size).toBe(initialSize + 1);

    class DuplicateTasks {
      @Interval(1_000, { name: 'same-name' })
      first(): void {}

      @Interval(2_000, { name: 'same-name' })
      second(): void {}
    }

    expectConfigurationException(() => scanner?.(new DuplicateTasks()), 'Duplicate job name');
    expect(ModuleLoader.instanceScanners.size).toBe(initialSize);
  });

  it('exposes complete JobStatus fields with defensive Date copies', async () => {
    const runAt = new Date('2026-06-02T00:00:00Z');

    class StatusTasks {
      @Cron('0 9 * * *', {
        name: 'cron-job',
        description: 'Morning report',
        runOnInit: false,
        local: true,
      })
      report(): void {}

      @RunOnce(runAt, { name: 'once-job', disabled: true })
      launch(): void {}
    }

    const { registry, scanner } = createRegistry({ timezone: 'America/Sao_Paulo' });
    scanner?.(new StatusTasks());
    await registry.boot();

    const cronStatus = registry.get('cron-job');
    expect(cronStatus?.running).toBe(true);
    expect(cronStatus?.paused).toBe(false);
    expect(cronStatus?.disabled).toBe(false);
    expect(cronStatus?.timezone).toBe('America/Sao_Paulo');
    expect(cronStatus?.runOnInit).toBe(false);
    expect(cronStatus?.local).toBe(true);
    expect(cronStatus?.description).toBe('Morning report');
    expect(cronStatus?.nextRun).toBeInstanceOf(Date);

    if (cronStatus?.nextRun) {
      const originalTime = cronStatus.nextRun.getTime();
      cronStatus.nextRun.setUTCFullYear(2035);
      expect(registry.get('cron-job')?.nextRun?.getTime()).toBe(originalTime);
    }

    registry.pause('cron-job');
    expect(registry.get('cron-job')?.paused).toBe(true);
    expect(registry.get('cron-job')?.running).toBe(false);

    const onceStatus = registry.get('once-job');
    expect(onceStatus?.disabled).toBe(true);
    expect(onceStatus?.runAt).toEqual(runAt);
    expect(onceStatus?.runAt).not.toBe(runAt);
  });

  it('prevents double execution when pause and resume happen during a one-shot runNow', async () => {
    const started = createDeferred();
    const release = createDeferred();
    let calls = 0;

    class OneShotTasks {
      @Timeout(5_000, { name: 'one-shot' })
      async work(): Promise<void> {
        calls += 1;
        started.resolve();
        await release.promise;
      }
    }

    const { registry, scanner } = createRegistry();
    scanner?.(new OneShotTasks());
    await registry.boot();

    const manualRun = registry.runNow('one-shot');
    await started.promise;

    expect(registry.get('one-shot')?.running).toBe(true);
    expect(registry.get('one-shot')?.executing).toBe(true);

    registry.pause('one-shot');
    registry.resume('one-shot');

    release.resolve();
    await manualRun;

    expect(registry.get('one-shot')).toBeNull();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(calls).toBe(1);
  });

  it('re-arms an active one-shot job when runNow is denied by the lock driver', async () => {
    const driver = createSpyDriver();
    driver.acquireLock.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    let calls = 0;

    class LockDeniedTasks {
      @Timeout(5_000, { name: 'locked-once' })
      work(): void {
        calls += 1;
      }
    }

    const { registry, scanner } = createRegistry({ driver });
    scanner?.(new LockDeniedTasks());
    await registry.boot();

    await registry.runNow('locked-once');
    expect(calls).toBe(0);
    expect(registry.get('locked-once')?.running).toBe(true);

    await vi.advanceTimersByTimeAsync(5_000);
    expect(calls).toBe(1);
    expect(registry.get('locked-once')).toBeNull();
  });

  it('skips distributed locking for local jobs while keeping in-process overlap protection', async () => {
    const driver = createSpyDriver();
    const started = createDeferred();
    const release = createDeferred();
    let localCalls = 0;
    let distributedCalls = 0;

    class MixedScopeTasks {
      @Interval(10_000, { name: 'local-job', local: true })
      async localTask(): Promise<void> {
        localCalls += 1;
        started.resolve();
        await release.promise;
      }

      @Interval(10_000, { name: 'distributed-job' })
      distributedTask(): void {
        distributedCalls += 1;
      }
    }

    const { registry, scanner } = createRegistry({ driver });
    scanner?.(new MixedScopeTasks());
    await registry.boot();

    await registry.runNow('distributed-job');
    expect(distributedCalls).toBe(1);
    expect(driver.acquireLock).toHaveBeenCalledWith('distributed-job', 60_000);
    expect(driver.releaseLock).toHaveBeenCalledWith('distributed-job');

    driver.acquireLock.mockClear();
    driver.releaseLock.mockClear();

    const firstLocal = registry.runNow('local-job');
    await started.promise;
    await registry.runNow('local-job');
    release.resolve();
    await firstLocal;

    expect(localCalls).toBe(1);
    expect(driver.acquireLock).not.toHaveBeenCalled();
    expect(driver.releaseLock).not.toHaveBeenCalled();
  });

  it('gates @AfterOnline on ready and splits delays above 32-bit max', async () => {
    let onlineCalls = 0;
    let longDelayCalls = 0;
    const longDelayMs = 2_147_483_647 + 5_000;

    class LifecycleTasks {
      @AfterOnline(1_000, { name: 'post-ready' })
      onReady(): void {
        onlineCalls += 1;
      }

      @Timeout(longDelayMs, { name: 'long-timeout' })
      afterLongWait(): void {
        longDelayCalls += 1;
      }
    }

    const { registry, scanner } = createRegistry();
    scanner?.(new LifecycleTasks());
    await registry.boot();

    expect(registry.get('post-ready')?.running).toBe(false);
    await registry.runNow('post-ready');
    expect(onlineCalls).toBe(0);

    await registry.ready();
    expect(registry.get('post-ready')?.running).toBe(true);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(onlineCalls).toBe(1);
    expect(registry.get('post-ready')).toBeNull();

    await vi.advanceTimersByTimeAsync(2_147_483_647 - 1_000);
    expect(longDelayCalls).toBe(0);
    expect(registry.get('long-timeout')?.running).toBe(true);

    await vi.advanceTimersByTimeAsync(5_000);
    expect(longDelayCalls).toBe(1);
    expect(registry.get('long-timeout')).toBeNull();
  });

  it('keeps past @RunOnce jobs unscheduled until runNow and honors disableAll', async () => {
    let pastCalls = 0;
    let disabledAllCalls = 0;

    class PastTask {
      @RunOnce(new Date('2026-05-01T00:00:00Z'), { name: 'past-once' })
      run(): void {
        pastCalls += 1;
      }
    }

    const { registry, scanner } = createRegistry();
    scanner?.(new PastTask());
    await registry.boot();

    expect(registry.get('past-once')?.running).toBe(false);
    await registry.runNow('past-once');
    expect(pastCalls).toBe(1);
    expect(registry.get('past-once')).toBeNull();

    class DisabledTask {
      @Interval(1_000, { name: 'blocked' })
      run(): void {
        disabledAllCalls += 1;
      }
    }

    const disabledSetup = createRegistry({ disableAll: true });
    disabledSetup.scanner?.(new DisabledTask());
    await disabledSetup.registry.boot();
    disabledSetup.registry.resume('blocked');
    await disabledSetup.registry.runNow('blocked');
    await vi.advanceTimersByTimeAsync(5_000);
    expect(disabledAllCalls).toBe(0);
  });

  it('drains active handlers before destroying the driver on shutdown', async () => {
    const driver = createSpyDriver();
    const started = createDeferred();
    const release = createDeferred();

    class SlowTask {
      @Interval(10_000, { name: 'slow-job' })
      async work(): Promise<void> {
        started.resolve();
        await release.promise;
      }
    }

    const { registry, scanner } = createRegistry({ driver });
    scanner?.(new SlowTask());
    await registry.boot();

    const runningTask = registry.runNow('slow-job');
    await started.promise;

    const shuttingDown = registry.shutdown();
    await Promise.resolve();
    expect(driver.destroy).not.toHaveBeenCalled();

    release.resolve();
    await Promise.all([runningTask, shuttingDown]);

    expect(driver.releaseLock).toHaveBeenCalledWith('slow-job');
    expect(driver.destroy).toHaveBeenCalledTimes(1);
  });

  it('renews distributed leases periodically and stops on lost ownership', async () => {
    const driver = createSpyDriver();
    driver.renewLock.mockResolvedValueOnce(true).mockResolvedValueOnce(false);

    const lease = new JobLeaseService(driver, 'lease-job', 3_000);
    lease.start();

    await vi.advanceTimersByTimeAsync(1_000);
    expect(driver.renewLock).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1_000);
    expect(driver.renewLock).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(3_000);
    expect(driver.renewLock).toHaveBeenCalledTimes(2);

    await lease.stop();
  });

  it('enforces lock TTL and timezone bounds in scheduleSchema and ScheduleValidator', () => {
    expect(scheduleSchema.properties?.timezone?.pattern).toBe('\\S');
    expect(scheduleSchema.properties?.defaultLockTtlMs?.maximum).toBe(2_147_483_647);

    expectConfigurationException(
      () => ScheduleValidator.config({ defaultLockTtlMs: 2_147_483_648 }),
      'Lock TTL must not exceed 2147483647 milliseconds',
    );
    expectConfigurationException(() => ScheduleValidator.config({ timezone: '   ' }), 'Invalid timezone');
  });

  it('releases an invalidated runNow lock and honors resume after pause while awaiting lock', async () => {
    const oneShotLock = createDeferred<boolean>();
    const intervalLock = createDeferred<boolean>();
    const driver = createSpyDriver();
    let oneShotAttempts = 0;
    let intervalAttempts = 0;

    driver.acquireLock.mockImplementation((jobName: string) => {
      if (jobName === 'queued-once') {
        oneShotAttempts += 1;
        if (oneShotAttempts === 1) return oneShotLock.promise;
      }
      if (jobName === 'queued-interval') {
        intervalAttempts += 1;
        if (intervalAttempts === 1) return intervalLock.promise;
      }
      return Promise.resolve(true);
    });

    let onceCalls = 0;
    let intervalCalls = 0;

    class PendingLockTasks {
      @Timeout(5_000, { name: 'queued-once' })
      runOnceTask(): void {
        onceCalls += 1;
      }

      @Interval(5_000, { name: 'queued-interval' })
      runIntervalTask(): void {
        intervalCalls += 1;
      }
    }

    const { registry, scanner } = createRegistry({ driver });
    scanner?.(new PendingLockTasks());
    await registry.boot();

    const onceManual = registry.runNow('queued-once');
    const intervalManual = registry.runNow('queued-interval');
    await Promise.resolve();

    registry.pause('queued-once');
    registry.resume('queued-once');
    registry.pause('queued-interval');
    registry.resume('queued-interval');

    oneShotLock.resolve(true);
    intervalLock.resolve(true);
    await Promise.all([onceManual, intervalManual]);

    expect(onceCalls).toBe(0);
    expect(intervalCalls).toBe(0);
    expect(driver.releaseLock).toHaveBeenCalledWith('queued-once');
    expect(driver.releaseLock).toHaveBeenCalledWith('queued-interval');

    const onceStatus = registry.get('queued-once');
    expect(onceStatus?.paused).toBe(false);
    expect(onceStatus?.running).toBe(true);
    expect(onceStatus?.nextRun).toBeInstanceOf(Date);

    const intervalStatus = registry.get('queued-interval');
    expect(intervalStatus?.paused).toBe(false);
    expect(intervalStatus?.running).toBe(true);
    expect(intervalStatus?.nextRun).toBeInstanceOf(Date);

    await vi.advanceTimersByTimeAsync(5_000);
    expect(onceCalls).toBe(1);
    expect(intervalCalls).toBe(1);
    expect(registry.get('queued-once')).toBeNull();

    await vi.advanceTimersByTimeAsync(5_000);
    expect(onceCalls).toBe(1);
    expect(intervalCalls).toBe(2);
  });

  it('removes a one-shot job after completion when pause and resume happen during handler', async () => {
    const driver = createSpyDriver();
    const entered = createDeferred();
    const release = createDeferred();
    let calls = 0;

    class ActiveOneShotTasks {
      @Timeout(5_000, { name: 'running-once' })
      async work(): Promise<void> {
        calls += 1;
        entered.resolve();
        await release.promise;
      }
    }

    const { registry, scanner } = createRegistry({ driver });
    scanner?.(new ActiveOneShotTasks());
    await registry.boot();

    await vi.advanceTimersByTimeAsync(5_000);
    await entered.promise;

    registry.pause('running-once');
    registry.resume('running-once');

    release.resolve();
    await vi.advanceTimersByTimeAsync(0);

    expect(registry.get('running-once')).toBeNull();
    expect(driver.releaseLock).toHaveBeenCalledWith('running-once');

    await vi.advanceTimersByTimeAsync(15_000);
    expect(calls).toBe(1);
  });

  it('handles null-prototype errors from local timeout jobs and preserves later tasks', async () => {
    const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});
    const rejections: Array<unknown> = [];
    const onUnhandledRejection = (reason: unknown): void => {
      rejections.push(reason);
    };
    process.on('unhandledRejection', onUnhandledRejection);

    let followUpCalls = 0;

    class LocalErrorTasks {
      @Timeout(1_000, { name: 'local-null-proto', local: true })
      failWithNullProto(): void {
        throw Object.create(null);
      }

      @Timeout(2_000, { name: 'follow-up-local', local: true })
      afterFailure(): void {
        followUpCalls += 1;
      }
    }

    try {
      const { registry, scanner } = createRegistry();
      scanner?.(new LocalErrorTasks());
      await registry.boot();

      await vi.advanceTimersByTimeAsync(1_000);
      expect(rejections).toHaveLength(0);
      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(registry.get('local-null-proto')).toBeNull();

      await vi.advanceTimersByTimeAsync(1_000);
      expect(followUpCalls).toBe(1);
      expect(registry.get('follow-up-local')).toBeNull();
      expect(rejections).toHaveLength(0);
    } finally {
      process.off('unhandledRejection', onUnhandledRejection);
    }
  });
});
