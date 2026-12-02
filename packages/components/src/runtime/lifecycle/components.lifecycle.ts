import { Inject, Injectable, Optional } from '@spraxium/common';
import type { SpraxiumOnBoot } from '@spraxium/common';
import { Client } from 'discord.js';

import { COMPONENTS_CONFIG } from '../../components-config.token';
import type { ComponentsConfig } from './interfaces/components-config.interface';
import { ModalFieldCache } from '../../components/modal/cache';
import { ComponentDispatcher } from '../dispatcher';
import { ContextAdapterFactory } from './context-adapter.factory';

/**
 * Lifecycle hook that initializes the component dispatcher on application boot.
 * Processes pending instances and binds interaction listeners to the Discord client.
 */
@Injectable()
export class ComponentLifecycle implements SpraxiumOnBoot {
  private readonly dispatcher = new ComponentDispatcher();

  constructor(
    @Inject(Client) private readonly client: Client,
    @Optional() @Inject(COMPONENTS_CONFIG) private readonly options?: Readonly<ComponentsConfig>,
  ) {}

  async onBoot(): Promise<void> {
    const config = this.options;
    if (config) this.dispatcher.setConfig(config);

    await ContextAdapterFactory.init(config?.context?.storage, config?.context?.defaultTtl);

    // Modal validation prefill cache shares the component context adapter so
    // half-submitted modals survive restarts. Hydrate before processing
    // pending instances so the first buildFor() call after boot sees the
    // persisted entries.
    ModalFieldCache.bindStore();
    await ModalFieldCache.hydrate();

    this.dispatcher.processPending();

    if (this.dispatcher.size > 0) {
      this.dispatcher.bind(this.client);
    }
  }
}
