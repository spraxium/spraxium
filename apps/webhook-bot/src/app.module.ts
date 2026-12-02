import { Module } from '@spraxium/common';

import { NotificationsModule } from './modules/notifications/notifications.module';
import { ReportsModule } from './modules/reports/reports.module';

@Module({
  imports: [NotificationsModule, ReportsModule],
})
export class AppModule {}
