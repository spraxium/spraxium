import type { JobType } from '../types/job.type';

export interface JobEntry {
  name: string;
  type: JobType;
  expression?: string;
  intervalMs?: number;
  runAt?: Date;
  timezone?: string;
  fn: () => Promise<void>;
  running: boolean;
  disabled: boolean;
  runOnInit: boolean;
  local?: boolean;
  lastRun?: Date;
  nextRun?: Date;
  runCount: number;
  executing?: boolean;
  paused?: boolean;
  intervalHandle?: ReturnType<typeof setInterval>;
  timeoutHandle?: ReturnType<typeof setTimeout>;
  description?: string;
}
