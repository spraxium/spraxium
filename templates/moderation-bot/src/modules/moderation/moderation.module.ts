import { Module } from '@spraxium/common';

import { ModerationCommand } from './commands/moderation.command';
import { TimeoutCommandHandler } from './handlers/timeout-command.handler';
import { UntimeoutCommandHandler } from './handlers/untimeout-command.handler';
import { ModerationService } from './services/moderation.service';

@Module({
  providers: [ModerationService],

  commands: [ModerationCommand],
  handlers: [TimeoutCommandHandler, UntimeoutCommandHandler],
})
export class ModerationModule {}
