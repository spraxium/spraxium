import type { Command } from 'commander';

import { BaseCommand } from '../core/base.command';
import type { PluginTypesService } from '../service/plugin-types.service';
import type { CliLogger } from '../ui/cli.logger';

export class PluginCommand extends BaseCommand {
  constructor(
    logger: CliLogger,
    private readonly pluginTypes: PluginTypesService,
  ) {
    super(logger);
  }

  register(program: Command): void {
    program
      .command('plugin')
      .description('Manage installed plugin metadata')
      .command('sync')
      .description('Generate TypeScript options for the installed plugins')
      .action(() => this.run(() => this.sync()));
  }

  private async sync(): Promise<void> {
    const count = await this.pluginTypes.sync();
    this.logger.step(`Synchronized types for ${count} plugin(s).`);
  }
}
