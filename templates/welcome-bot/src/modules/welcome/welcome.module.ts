import { Module } from '@spraxium/common';

import { WelcomeListener } from './listeners/welcome.listener';

@Module({
  listeners: [WelcomeListener],
})
export class WelcomeModule {}
