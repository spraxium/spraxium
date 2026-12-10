import { logger } from '@spraxium/logger';
import type { JobEntry } from '../interfaces/job-entry.interface';
import { CronParser } from '../utils/cron.parser';
import { ErrorFormatter } from '../utils/error-formatter.util';
import type { JobExecutor } from './job.executor';

export class JobScheduler {
  private readonly revisions = new WeakMap<JobEntry, number>();
  private readonly invalidations = new WeakMap<JobEntry, number>();
  private readonly consumed = new WeakSet<JobEntry>();
  private timezone?: string;

  constructor(
    private readonly jobs: Map<string, JobEntry>,
    private readonly executor: JobExecutor,
  ) {}

  configure(timezone?: string): void {
    this.timezone = timezone;
  }

  isConsumed(job: JobEntry): boolean {
    return this.consumed.has(job);
  }

  start(job: JobEntry, runOnInit = true): void {
    this.clearSchedule(job);
    if (job.disabled || job.paused || this.consumed.has(job)) return;
    if (job.type === 'run-once' && (job.runAt?.getTime() ?? 0) <= Date.now()) {
      logger.warn(`@RunOnce job "${job.name}" is in the past and will not be scheduled`);
      return;
    }
    job.running = true;
    const revision = this.revision(job);
    const due =
      job.type === 'cron'
        ? CronParser.next(job.expression ?? '', job.timezone ?? this.timezone).getTime()
        : job.type === 'run-once'
          ? (job.runAt?.getTime() ?? Date.now())
          : Date.now() + (job.intervalMs ?? 0);
    this.arm(job, due, revision);
    if (runOnInit && job.runOnInit) {
      void this.executor.execute(job, this.isCurrent.bind(this, job, revision));
    }
  }

  cancel(job: JobEntry): void {
    this.bumpInvalidation(job);
    this.clearSchedule(job);
  }

  async runNow(job: JobEntry): Promise<void> {
    if (this.isRepeating(job)) {
      const invalidation = this.invalidation(job);
      await this.executor.execute(job, this.isManualCurrent.bind(this, job, invalidation));
      return;
    }
    if (job.executing || this.consumed.has(job)) return;

    const wasRunning = job.running;
    const previousDue = job.nextRun?.getTime();
    this.clearTimers(job);
    const revision = this.bumpRevision(job);
    job.running = true;

    const executed = await this.executor.execute(
      job,
      this.isRegistered.bind(this, job, revision),
      this.markConsumed.bind(this, job),
    );

    if (executed) {
      this.removeOneShot(job);
      return;
    }

    if (!this.isRegistered(job, revision)) return;
    job.running = false;
    if (wasRunning && previousDue !== undefined && !job.paused && previousDue > Date.now()) {
      job.running = true;
      this.arm(job, previousDue, revision);
    }
  }

  private clearSchedule(job: JobEntry): void {
    this.bumpRevision(job);
    this.clearTimers(job);
    job.running = false;
  }

  private clearTimers(job: JobEntry): void {
    if (job.timeoutHandle !== undefined) clearTimeout(job.timeoutHandle);
    if (job.intervalHandle !== undefined) clearInterval(job.intervalHandle);
    job.timeoutHandle = undefined;
    job.intervalHandle = undefined;
    job.nextRun = undefined;
  }

  private bumpRevision(job: JobEntry): number {
    const next = this.revision(job) + 1;
    this.revisions.set(job, next);
    return next;
  }

  private revision(job: JobEntry): number {
    return this.revisions.get(job) ?? 0;
  }

  private bumpInvalidation(job: JobEntry): number {
    const next = this.invalidation(job) + 1;
    this.invalidations.set(job, next);
    return next;
  }

  private invalidation(job: JobEntry): number {
    return this.invalidations.get(job) ?? 0;
  }

  private markConsumed(job: JobEntry): void {
    this.consumed.add(job);
  }

  private isRepeating(job: JobEntry): boolean {
    return job.type === 'cron' || job.type === 'interval';
  }

  private isRegistered(job: JobEntry, revision: number): boolean {
    return this.jobs.get(job.name) === job && this.revision(job) === revision;
  }

  private isManualCurrent(job: JobEntry, invalidation: number): boolean {
    return this.jobs.get(job.name) === job && this.invalidation(job) === invalidation;
  }

  private isCurrent(job: JobEntry, revision: number): boolean {
    return job.running && this.isRegistered(job, revision);
  }

  private removeOneShot(job: JobEntry): void {
    if (this.jobs.get(job.name) === job) {
      this.cancel(job);
      this.jobs.delete(job.name);
    }
  }

  private arm(job: JobEntry, due: number, revision: number): void {
    if (!this.isCurrent(job, revision)) return;
    const nextDate = new Date(due);
    if (!Number.isFinite(due) || !Number.isFinite(nextDate.getTime())) {
      this.cancel(job);
      logger.error(`Cannot schedule "${job.name}": computed execution date is out of range`);
      return;
    }
    job.nextRun = nextDate;
    job.timeoutHandle = setTimeout(
      this.fire.bind(this, job, due, revision),
      Math.min(2_147_483_647, Math.max(0, due - Date.now())),
    );
  }

  private fire(job: JobEntry, due: number, revision: number): void {
    if (!this.isCurrent(job, revision)) return;
    job.timeoutHandle = undefined;
    if (Date.now() < due) {
      this.arm(job, due, revision);
      return;
    }
    if (this.isRepeating(job)) {
      try {
        const interval = job.intervalMs ?? 1;
        const next =
          job.type === 'cron'
            ? CronParser.next(job.expression ?? '', job.timezone ?? this.timezone).getTime()
            : due + (Math.floor((Date.now() - due) / interval) + 1) * interval;
        this.arm(job, next, revision);
      } catch (error) {
        this.cancel(job);
        logger.error(`Cannot schedule "${job.name}": ${ErrorFormatter.format(error)}`);
        return;
      }
      void this.executor.execute(job, this.isCurrent.bind(this, job, revision));
    } else void this.runOnce(job, revision);
  }

  private async runOnce(job: JobEntry, revision: number): Promise<void> {
    job.nextRun = undefined;
    const executed = await this.executor.execute(
      job,
      this.isCurrent.bind(this, job, revision),
      this.markConsumed.bind(this, job),
    );
    if (executed || this.isCurrent(job, revision)) {
      this.removeOneShot(job);
    }
  }
}
