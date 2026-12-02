import type {
  Constructor,
  ModuleIntegration,
  ModuleIntegrationInstance,
  ModuleMetadata,
  SpraxiumOnBoot,
  SpraxiumOnReady,
  SpraxiumOnShutdown,
} from '@spraxium/common';
import { METADATA_KEYS } from '@spraxium/common';
import { ReadonlyContainer } from '@spraxium/common';
import { logger } from '@spraxium/logger';
import { Client } from 'discord.js';
import { ContextMenuDispatcher } from '../context-menu';
import { ListenerDispatcher } from '../listeners';
import { PrefixDispatcher } from '../prefix';
import { SlashDispatcher } from '../slash';
import { spraxiumError } from '../utils';
import { printBootTables } from './boot-table.printer';
import type { ModuleRow } from './interfaces';
import { SpraxiumContainer } from './spraxium.container';

export class ModuleLoader {
  static readonly instanceScanners: Set<(instance: unknown, scope?: ModuleLoader) => void> = new Set();
  private readonly log = logger.child('ModuleLoader');
  private readonly rootContainer = new SpraxiumContainer();
  private readonly bootHooks: Array<SpraxiumOnBoot> = [];
  private readonly shutdownHooks: Array<SpraxiumOnShutdown> = [];
  private readonly readyHooks: Array<SpraxiumOnReady> = [];
  private readonly loadedModules = new Set<Constructor>();
  private readonly listenerDispatcher = new ListenerDispatcher();
  private readonly prefixDispatcher = new PrefixDispatcher();
  private readonly slashDispatcher = new SlashDispatcher();
  private readonly contextMenuDispatcher = new ContextMenuDispatcher();
  private readonly moduleRows: Array<ModuleRow> = [];
  private readonly scannedInstances: Array<unknown> = [];
  private readonly activeScanners = new WeakSet<(instance: unknown, scope?: ModuleLoader) => void>();
  private readonly integrations: Array<ModuleIntegrationInstance> = [];

  load(
    rootModule: Constructor | undefined,
    client: Client,
    globalProviders: Map<unknown, unknown> = new Map(),
    pluginModules: ReadonlyArray<Constructor> = [],
  ): void {
    for (const [token, instance] of globalProviders) {
      this.rootContainer.set(token, instance);
    }

    this.rootContainer.set(ListenerDispatcher, this.listenerDispatcher);
    this.rootContainer.set(PrefixDispatcher, this.prefixDispatcher);
    this.rootContainer.set(SlashDispatcher, this.slashDispatcher);
    this.rootContainer.set(ContextMenuDispatcher, this.contextMenuDispatcher);
    this.rootContainer.set(Client, client);
    this.rootContainer.set(ReadonlyContainer, this.rootContainer);
    const roots = [...pluginModules];
    if (rootModule) roots.push(rootModule);
    this.installIntegrations(roots);

    for (const root of roots) this.loadModule(root, this.rootContainer);

    this.log.debug('Module tree loaded');
  }

  private installIntegrations(roots: ReadonlyArray<Constructor>): void {
    const visited = new Set<Constructor>();
    const declarations = new Map<string, ModuleIntegration>();

    const collect = (module: Constructor): void => {
      if (visited.has(module)) return;
      visited.add(module);
      const metadata: ModuleMetadata = Reflect.getOwnMetadata(METADATA_KEYS.MODULE, module) ?? {};

      for (const declaration of metadata.integrations ?? []) {
        const previous = declarations.get(declaration.name);
        if (previous && previous !== declaration) {
          throw new Error(`Declare integration ${declaration.name} once per Spraxium application.`);
        }
        declarations.set(declaration.name, declaration);
      }

      for (const imported of metadata.imports ?? []) collect(imported);
    };

    for (const root of roots) collect(root);

    for (const declaration of declarations.values()) {
      const integration = declaration.setup({ container: this.rootContainer });
      this.integrations.push(integration);
    }
  }

  private loadModule(moduleCtor: Constructor, parentContainer: SpraxiumContainer): void {
    if (this.loadedModules.has(moduleCtor)) return;
    this.loadedModules.add(moduleCtor);

    const metadata: ModuleMetadata = Reflect.getOwnMetadata(METADATA_KEYS.MODULE, moduleCtor) ?? {};
    const isGlobal = Reflect.getOwnMetadata(METADATA_KEYS.GLOBAL, moduleCtor) === true;

    const container = isGlobal ? this.rootContainer : parentContainer.createChild();

    for (const imported of metadata.imports ?? []) {
      this.loadModule(imported, container);
    }

    const sortedProviders = this.sortProviders(metadata.providers ?? [], container);
    for (const provider of sortedProviders) {
      const instance = this.instantiate(provider, container);
      container.set(provider, instance);
      this.registerLifecycle(instance);
    }

    for (const listenerCtor of metadata.listeners ?? []) {
      const instance = this.instantiate(listenerCtor, container);
      container.set(listenerCtor, instance);
      this.listenerDispatcher.registerListener(listenerCtor, instance);
      this.registerLifecycle(instance);
    }

    for (const commandCtor of metadata.commands ?? []) {
      this.prefixDispatcher.registerCommand(commandCtor);
      this.slashDispatcher.registerCommand(commandCtor);
      this.contextMenuDispatcher.registerCommand(commandCtor);
    }

    for (const handlerCtor of metadata.handlers ?? []) {
      const instance = this.instantiate(handlerCtor, container);
      container.set(handlerCtor, instance);
      this.prefixDispatcher.registerHandler(handlerCtor, instance);
      this.slashDispatcher.registerHandler(handlerCtor, instance);
      this.slashDispatcher.registerAutocompleteHandler(handlerCtor, instance);
      this.contextMenuDispatcher.registerHandler(handlerCtor, instance);
      this.registerLifecycle(instance);
    }

    const exportTarget = isGlobal ? this.rootContainer : parentContainer;
    for (const exported of metadata.exports ?? []) {
      const instance = container.get(exported);
      if (instance !== undefined) {
        exportTarget.set(exported, instance);
      }
    }

    this.moduleRows.push({
      name: moduleCtor.name,
      providers: (metadata.providers ?? []).length,
      listeners: (metadata.listeners ?? []).length,
      commands: (metadata.commands ?? []).length,
      handlers: (metadata.handlers ?? []).length,
      exports: (metadata.exports ?? []).length,
      global: isGlobal,
    });

    this.log.debug(`Loaded module: ${moduleCtor.name}`);
  }

  private instantiate<T>(ctor: Constructor<T>, container: SpraxiumContainer): T {
    const tokens = this.constructorTokens(ctor);
    const optionalSet: Set<number> = Reflect.getOwnMetadata(METADATA_KEYS.OPTIONAL, ctor) ?? new Set();
    const args: Array<unknown> = [];

    for (const [i, token] of tokens.entries()) {
      if (!(i in tokens)) {
        args.push(undefined);
        continue;
      }

      const resolved = container.get(token);

      if (resolved === undefined && !optionalSet.has(i)) {
        const name = typeof token === 'function' ? (token as { name: string }).name : String(token);
        spraxiumError(
          'ModuleLoader',
          `cannot resolve dependency for ${ctor.name}`,
          [
            `Could not resolve "${name}" at constructor parameter index ${i}.`,
            'The token is not registered in the DI container at this scope.',
          ],
          [
            `Make sure "${name}" is listed in providers[] of its owning module.`,
            'If it lives in another module, that module must export it and be',
            `imported where ${ctor.name} is declared.`,
            'If it is an optional dependency, add @Optional() to the parameter.',
          ],
        );
      }

      args.push(resolved);
    }

    let instance: T;
    try {
      instance = new ctor(...args);
    } catch (err) {
      spraxiumError(
        'ModuleLoader',
        `failed to instantiate ${ctor.name}`,
        [
          `The constructor of "${ctor.name}" threw an error during DI instantiation.`,
          err instanceof Error ? err.message : String(err),
        ],
        [
          `Check that the constructor of "${ctor.name}" does not throw during initialization.`,
          'Move complex setup logic to the onBoot() lifecycle hook instead.',
        ],
      );
    }
    for (const integration of this.integrations) integration.onInstance?.(instance);
    return instance;
  }

  private constructorTokens(ctor: Constructor): Array<unknown> {
    const paramTypes: Array<unknown> = Reflect.getMetadata('design:paramtypes', ctor) ?? [];
    const tokens = [...paramTypes];
    const explicit: Map<number, unknown> | undefined = Reflect.getOwnMetadata(METADATA_KEYS.INJECT, ctor);

    for (const [index, token] of explicit ?? []) tokens[index] = token;

    return tokens;
  }

  private sortProviders(providers: Array<Constructor>, container: SpraxiumContainer): Array<Constructor> {
    if (providers.length <= 1) return providers;

    const indexMap = new Map<unknown, number>(providers.map((c, i) => [c, i]));
    const dependents: Array<Array<number>> = providers.map(() => []);
    const inDegree = new Array<number>(providers.length).fill(0);

    for (let i = 0; i < providers.length; i++) {
      const ctor = providers[i];

      for (const token of this.constructorTokens(ctor)) {
        const depIdx = indexMap.get(token);

        if (depIdx !== undefined && container.get(token) === undefined) {
          dependents[depIdx].push(i);
          inDegree[i]++;
        }
      }
    }

    const queue: Array<number> = [];
    for (let i = 0; i < providers.length; i++) {
      if (inDegree[i] === 0) queue.push(i);
    }

    const sorted: Array<Constructor> = [];
    while (queue.length > 0) {
      const idx = queue.shift() as number;
      sorted.push(providers[idx]);
      for (const dependentIdx of dependents[idx]) {
        if (--inDegree[dependentIdx] === 0) queue.push(dependentIdx);
      }
    }

    if (sorted.length !== providers.length) {
      const unresolved = providers
        .filter((_, i) => inDegree[i] > 0)
        .map((c) => c.name)
        .join(', ');
      spraxiumError(
        'ModuleLoader',
        'circular dependency detected in providers',
        [`A circular dependency was found among: ${unresolved}`],
        ['Review the constructor dependencies of your providers for circular references.'],
      );
    }

    return sorted;
  }

  private registerLifecycle(instance: unknown): void {
    if (instance && typeof (instance as SpraxiumOnBoot).onBoot === 'function') {
      this.bootHooks.push(instance as SpraxiumOnBoot);
    }
    if (instance && typeof (instance as SpraxiumOnShutdown).onShutdown === 'function') {
      this.shutdownHooks.push(instance as SpraxiumOnShutdown);
    }
    if (instance && typeof (instance as SpraxiumOnReady).onReady === 'function') {
      this.readyHooks.push(instance as SpraxiumOnReady);
    }
    this.scannedInstances.push(instance);
    for (const scanner of ModuleLoader.instanceScanners) {
      if (this.activeScanners.has(scanner)) {
        scanner(instance, this);
      } else {
        this.activeScanners.add(scanner);
        for (const existing of this.scannedInstances) scanner(existing, this);
      }
    }
  }

  async runBootHooks(): Promise<void> {
    for (const integration of this.integrations) await integration.onBoot?.();
    for (const hook of this.bootHooks) {
      await hook.onBoot();
    }
  }

  async runShutdownHooks(): Promise<void> {
    await Promise.allSettled(this.integrations.map(async (integration) => integration.onShutdown?.()));
    await Promise.allSettled(this.shutdownHooks.map(async (hook) => hook.onShutdown()));
    this.scannedInstances.length = 0;
  }

  async runReadyHooks(client: Client<true>): Promise<void> {
    for (const integration of this.integrations) await integration.onReady?.(client);
    for (const hook of this.readyHooks) {
      await hook.onReady(client);
    }
    for (const integration of this.integrations) await integration.onApplicationReady?.();
  }

  getContainer(): SpraxiumContainer {
    return this.rootContainer;
  }

  bindListeners(client: Client): void {
    this.listenerDispatcher.bind(client);
  }

  getPrefixDispatcher(): PrefixDispatcher {
    return this.prefixDispatcher;
  }

  getSlashDispatcher(): SlashDispatcher {
    return this.slashDispatcher;
  }

  getContextMenuDispatcher(): ContextMenuDispatcher {
    return this.contextMenuDispatcher;
  }

  printBootTables(): void {
    printBootTables(
      this.moduleRows,
      this.listenerDispatcher.getResolved(),
      this.prefixDispatcher.getResolved(),
      this.slashDispatcher.getResolved(),
      this.contextMenuDispatcher.getResolved(),
    );
  }
}
