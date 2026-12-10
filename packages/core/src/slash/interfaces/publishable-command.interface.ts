import type { Constructor } from '@spraxium/common';
import type { PublishableCommandConfig } from './publishable-command-config.interface';

export interface PublishableCommand {
  ctor: Constructor;
  config: PublishableCommandConfig;
  source?: string;
}
