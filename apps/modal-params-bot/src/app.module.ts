import { Module } from '@spraxium/common';

import { TicketModule } from './modules/ticket/ticket.module';

@Module({
  imports: [TicketModule],
})
export class AppModule {}
