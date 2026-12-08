import type { JobType } from '../types/job.type';

export interface JobStatus {
  name: string;
  type: JobType;
  expression?: string;
  intervalMs?: number;
  running: boolean;
  paused?: boolean;
  disabled?: boolean;
  timezone?: string;
  runAt?: Date;
  runOnInit?: boolean;
  local?: boolean;
  lastRun?: Date;
  nextRun?: Date;
  runCount: number;
  executing?: boolean;
  description?: string;
}
