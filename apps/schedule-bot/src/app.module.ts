import { Module } from '@spraxium/common';

import { JobsModule } from './modules/jobs/jobs.module';

@Module({
  imports: [JobsModule],
})
export class AppModule {}
