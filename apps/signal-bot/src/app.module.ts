import { Module } from '@spraxium/common';

import { SignalsModule } from './modules/signals/signals.module';

@Module({
  imports: [SignalsModule],
})
export class AppModule {}
