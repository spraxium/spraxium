import type { Constructor } from '@spraxium/common';
import type { PublishableCommand } from './publishable-command.interface';

export interface CommandPublicationOptions<TCommand extends PublishableCommand> {
  readonly commandLabel: string;
  readonly scopeKey: (command: TCommand) => string;
  readonly knownCommands?: ReadonlySet<Constructor>;
  readonly projectRoot?: string;
}
