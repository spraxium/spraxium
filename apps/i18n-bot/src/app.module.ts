import { Module } from '@spraxium/common';

import { GreetModule } from './modules/greet/greet.module';
import { LocaleModule } from './modules/locale/locale.module';

@Module({
  imports: [GreetModule, LocaleModule],
})
export class AppModule {}
