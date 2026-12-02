import type { Constructor } from '@spraxium/common';
import type { ShardingManager } from 'discord.js';

import type { PluginManifest } from './plugin-manifest.interface';
import type { PluginSchema } from './plugin-schema.interface';

export interface PluginDefinition<Options extends object = object> {
  readonly apiVersion: 1;
  readonly manifest: PluginManifest;

  /** Exact package name used as the key in spraxium.config.ts. */
  readonly id: string;
  readonly module: Constructor;
  /** Token for injecting the resolved options into application providers. */
  readonly configToken: symbol;

  readonly schema: PluginSchema;
  readonly defaults?: Readonly<Partial<Options>>;

  /** Runs in the parent process after its shards are ready. A returned callback runs on shutdown. */
  readonly onShardingManager?: (
    manager: ShardingManager,
    options: Readonly<Options>,
  ) => void | (() => void | Promise<void>) | Promise<void | (() => void | Promise<void>)>;
}
