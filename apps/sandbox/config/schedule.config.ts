import type { ScheduleConfig } from '@spraxium/schedule';

export const scheduleConfig = {
  timezone: 'America/Sao_Paulo',
  defaultLockTtlMs: 60_000,
  disableAll: false,
} satisfies ScheduleConfig;
