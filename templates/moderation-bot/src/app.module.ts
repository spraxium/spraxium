import { Module } from '@spraxium/common';

import { ModerationModule } from './modules/moderation/moderation.module';

@Module({
  imports: [ModerationModule],
})
export class AppModule {}
