import { logger } from '@spraxium/logger';
import { MESSAGES } from '../constants/messages.constant';
import type { ActiveExecution } from '../interfaces/active-execution.interface';
import type { JobEntry } from '../interfaces/job-entry.interface';
import type { ScheduleDriver } from '../interfaces/schedule-driver.interface';
import { ErrorFormatter } from '../utils/error-formatter.util';
import { JobLeaseService } from './job-lease.service';

export class JobExecutor {
  private readonly active = new Map<string, ActiveExecution>();
  private readonly waiting = new Set<string>();
  private readonly pending = new Set<Promise<boolean>>();
  private accepting = false;
  private driver?: ScheduleDriver;
  private ttlMs = 60_000;

  constructor(private readonly isRegistered: (job: JobEntry) => boolean) {}

  start(driver: ScheduleDriver, ttlMs: number): void {
    this.driver = driver;
    this.ttlMs = ttlMs;
    this.accepting = true;
  }

  execute(job: JobEntry, isCurrent?: () => boolean, onStart?: () => void): Promise<boolean> {
    if (!this.accepting || job.disabled || !this.isRegistered(job) || (isCurrent && !isCurrent())) {
      return Promise.resolve(false);
    }

    const existing = this.active.get(job.name);
    if (existing) {
      if (!this.isInvalidatedPendingLock(existing) || this.waiting.has(job.name)) {
        return Promise.resolve(false);
      }
      return this.executeAfterInvalidated(existing.task, job, isCurrent, onStart);
    }

    return this.launch(job, isCurrent, onStart);
  }

  async stop(): Promise<void> {
    this.accepting = false;
    while (this.pending.size > 0) {
      await Promise.allSettled([...this.pending]);
    }
  }

  private isInvalidatedPendingLock(execution: ActiveExecution): boolean {
    return !execution.started && execution.isCurrent !== undefined && !execution.isCurrent();
  }

  private launch(job: JobEntry, isCurrent?: () => boolean, onStart?: () => void): Promise<boolean> {
    const execution: ActiveExecution = {
      task: Promise.resolve(false),
      isCurrent,
      started: false,
    };
    this.active.set(job.name, execution);
    job.executing = true;
    const task = this.runTracked(job, execution, isCurrent, onStart);
    execution.task = task;
    this.pending.add(task);
    return task;
  }

  private executeAfterInvalidated(
    previousTask: Promise<boolean>,
    job: JobEntry,
    isCurrent?: () => boolean,
    onStart?: () => void,
  ): Promise<boolean> {
    this.waiting.add(job.name);
    const task = this.waitAndRun(previousTask, job, isCurrent, onStart).finally(() => {
      this.pending.delete(task);
    });
    this.pending.add(task);
    return task;
  }

  private async waitAndRun(
    previousTask: Promise<boolean>,
    job: JobEntry,
    isCurrent?: () => boolean,
    onStart?: () => void,
  ): Promise<boolean> {
    try {
      await previousTask.catch(this.ignoreRejection);
    } finally {
      this.waiting.delete(job.name);
    }

    if (
      !this.accepting ||
      job.disabled ||
      this.active.has(job.name) ||
      !this.isRegistered(job) ||
      (isCurrent && !isCurrent())
    ) {
      return false;
    }

    const execution: ActiveExecution = {
      task: Promise.resolve(false),
      isCurrent,
      started: false,
    };
    this.active.set(job.name, execution);
    job.executing = true;
    const inner = this.runTracked(job, execution, isCurrent, onStart);
    execution.task = inner;
    return inner;
  }

  private async runTracked(
    job: JobEntry,
    execution: ActiveExecution,
    isCurrent?: () => boolean,
    onStart?: () => void,
  ): Promise<boolean> {
    try {
      return await this.run(job, execution, isCurrent, onStart);
    } finally {
      if (this.active.get(job.name) === execution) {
        this.active.delete(job.name);
        job.executing = false;
      }
      this.pending.delete(execution.task);
    }
  }

  private ignoreRejection(): void {}

  private async run(
    job: JobEntry,
    execution: ActiveExecution,
    isCurrent?: () => boolean,
    onStart?: () => void,
  ): Promise<boolean> {
    if (job.local) {
      return this.runLocal(job, execution, isCurrent, onStart);
    }

    const driver = this.driver;
    if (!driver) return false;
    let acquired = false;
    const lease = new JobLeaseService(driver, job.name, this.ttlMs);
    try {
      acquired = await driver.acquireLock(job.name, this.ttlMs);
      if (!acquired) {
        logger.debug(MESSAGES.JOB_LOCK_SKIPPED(job.name));
        return false;
      }
      if (!this.accepting || !this.isRegistered(job) || (isCurrent && !isCurrent())) return false;
      lease.start();
      return await this.invokeHandler(job, execution, onStart);
    } catch (error) {
      this.logError(job, error);
      return false;
    } finally {
      if (acquired) {
        await lease.stop();
        try {
          await driver.releaseLock(job.name);
        } catch (error) {
          this.logError(job, error);
        }
      }
    }
  }

  private async runLocal(
    job: JobEntry,
    execution: ActiveExecution,
    isCurrent?: () => boolean,
    onStart?: () => void,
  ): Promise<boolean> {
    if (!this.accepting || !this.isRegistered(job) || (isCurrent && !isCurrent())) return false;
    return this.invokeHandler(job, execution, onStart);
  }

  private async invokeHandler(
    job: JobEntry,
    execution: ActiveExecution,
    onStart?: () => void,
  ): Promise<boolean> {
    execution.started = true;
    onStart?.();
    job.lastRun = new Date();
    job.runCount++;
    try {
      await job.fn();
    } catch (error) {
      this.logError(job, error);
    }
    return true;
  }

  private logError(job: JobEntry, error: unknown): void {
    try {
      logger.error(MESSAGES.JOB_ERROR(job.name, job.type, ErrorFormatter.format(error)));
    } catch {
      return;
    }
  }
}
