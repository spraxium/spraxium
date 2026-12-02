import { Module } from '@spraxium/common';

import { WelcomeModule } from './modules/welcome/welcome.module';

@Module({
  imports: [WelcomeModule],
})
export class AppModule {}
