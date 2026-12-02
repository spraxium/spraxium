import { Module } from '@spraxium/common';

import { ProfileModule } from './modules/profile/profile.module';
import { ShowcaseModule } from './modules/showcase/showcase.module';
import { StatsModule } from './modules/stats/stats.module';

@Module({
  imports: [ProfileModule, StatsModule, ShowcaseModule],
})
export class AppModule {}
