import type { ScheduleConfig } from '@spraxium/schedule';

export const scheduleConfig = {
  timezone: 'UTC',
  defaultLockTtlMs: 30_000,
  disableAll: false,
} satisfies ScheduleConfig;
