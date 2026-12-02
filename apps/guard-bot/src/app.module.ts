import { Module } from '@spraxium/common';

import { VipModule } from './modules/vip/vip.module';

@Module({
  imports: [VipModule],
})
export class AppModule {}
