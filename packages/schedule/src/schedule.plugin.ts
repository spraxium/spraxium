import { definePlugin } from '@spraxium/core';

import type { ScheduleConfig } from './interfaces/schedule-config.interface';
import { SCHEDULE_CONFIG } from './schedule-config.token';
import { ScheduleModule } from './schedule.module';
import { scheduleSchema } from './schedule.schema';

export default definePlugin<ScheduleConfig>({
  id: '@spraxium/schedule',

  module: ScheduleModule,
  configToken: SCHEDULE_CONFIG,

  schema: scheduleSchema,
  defaults: { disableAll: false, defaultLockTtlMs: 60_000 },
});
