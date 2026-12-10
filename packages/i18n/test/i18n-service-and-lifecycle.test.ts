import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SlashLocalizationBridge } from '@spraxium/core';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { I18nLifecycle } from '../src/i18n.lifecycle';
import { i18nSchema } from '../src/i18n.schema';
import type { I18nStore } from '../src/interfaces/i18n-store.interface';
import { LocaleRegistry } from '../src/registry/locale-registry';
import { PluralResolver } from '../src/resolvers/plural-resolver';
import { I18nService } from '../src/service/i18n.service';
import { I18nStoreRegistry } from '../src/stores/i18n-store.registry';
import { MemoryStore } from '../src/stores/memory.store';

const tempDirs: Array<string> = [];

function createTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spraxium-i18n-lifecycle-'));
  tempDirs.push(dir);
  return dir;
}

function createGate() {
  let release = () => {};
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, release };
}

class TrackingStore implements I18nStore {
  initCalls = 0;
  closeCalls = 0;
  private readonly users = new Map<string, string>();
  private readonly guilds = new Map<string, string>();

  async init(): Promise<void> {
    this.initCalls++;
  }

  async getUser(userId: string): Promise<string | undefined> {
    return this.users.get(userId);
  }

  async setUser(userId: string, locale: string): Promise<void> {
    this.users.set(userId, locale);
  }

  async getGuild(guildId: string): Promise<string | undefined> {
    return this.guilds.get(guildId);
  }

  async setGuild(guildId: string, locale: string): Promise<void> {
    this.guilds.set(guildId, locale);
  }

  async close(): Promise<void> {
    this.closeCalls++;
  }
}

describe('I18nService, I18nLifecycle, and I18nStoreRegistry', () => {
  afterEach(() => {
    LocaleRegistry.reset();
    PluralResolver.reset();
    I18nStoreRegistry.reset();
    SlashLocalizationBridge.reset();
    vi.restoreAllMocks();

    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('boots references, wires SlashLocalizationBridge, and cleans everything up on shutdown', async () => {
    const root = createTempDir();
    const refDir = path.join(root, 'commands');
    fs.mkdirSync(refDir, { recursive: true });
    fs.writeFileSync(
      path.join(refDir, 'en-US.json'),
      JSON.stringify({ ping: { name: 'ping', description: 'Check latency' } }),
      'utf-8',
    );
    fs.writeFileSync(
      path.join(refDir, 'pt-BR.json'),
      JSON.stringify({ ping: { name: 'ping', description: 'Ver latência' } }),
      'utf-8',
    );

    const store = new TrackingStore();
    I18nStoreRegistry.set(store);

    const service = new I18nService();
    const lifecycle = new I18nLifecycle(service, {
      defaultLocale: 'en-US',
      references: [{ name: 'commands', path: refDir }],
    });

    await lifecycle.onBoot();

    expect(store.initCalls).toBe(1);
    expect(service.t('commands.ping.description', 'pt-BR')).toBe('Ver latência');
    expect(
      SlashLocalizationBridge.resolve({
        name: 'commands.ping.name',
        description: 'commands.ping.description',
      }),
    ).toEqual({
      name_localizations: { 'pt-BR': 'ping' },
      description_localizations: { 'pt-BR': 'Ver latência' },
    });

    await lifecycle.onShutdown();

    expect(store.closeCalls).toBe(1);
    expect(SlashLocalizationBridge.resolve({ name: 'a', description: 'b' })).toBeNull();
    expect(LocaleRegistry.locales()).toEqual([]);
    await expect(service.resolveLocale('u1')).rejects.toThrow(/before i18n plugin was initialized/);
    expect(I18nStoreRegistry.has()).toBe(false);
    expect(I18nStoreRegistry.isInitialized()).toBe(false);
  });

  it('rebinds I18nService when a user module registers a custom store after I18nLifecycle.onBoot()', async () => {
    const service = new I18nService();
    const lifecycle = new I18nLifecycle(service, {
      defaultLocale: 'en-US',
      references: [],
    });

    await lifecycle.onBoot();

    const lateStore = new TrackingStore();
    I18nStoreRegistry.set(lateStore);

    LocaleRegistry.initialize('en-US', {
      'en-US': { hello: 'Hello' },
      'pt-BR': { hello: 'Olá' },
    });

    await service.setUserLocale('u1', 'pt-BR');
    expect(lateStore.initCalls).toBe(1);
    expect(await lateStore.getUser('u1')).toBe('pt-BR');
    expect(await service.tUser('u1', 'hello')).toBe('Olá');

    const preInitializedStore = new TrackingStore();
    I18nStoreRegistry.set(preInitializedStore, { initialized: true });
    await service.setUserLocale('u2', 'pt-BR');
    expect(preInitializedStore.initCalls).toBe(0);

    await lifecycle.onShutdown();
    expect(lateStore.closeCalls).toBe(1);
    expect(preInitializedStore.closeCalls).toBe(1);
  });

  it('keeps a lookup on its own store when registration changes during initialization', async () => {
    const service = new I18nService();
    const lifecycle = new I18nLifecycle(service, { defaultLocale: 'en-US', references: [] });
    const initStarted = createGate();
    const finishInit = createGate();
    const first = new TrackingStore();
    const firstRead = vi.spyOn(first, 'getUser').mockResolvedValue('pt-BR');
    vi.spyOn(first, 'init').mockImplementation(() => {
      initStarted.release();
      return finishInit.promise;
    });
    const second = new TrackingStore();
    const secondRead = vi.spyOn(second, 'getUser').mockResolvedValue('en-US');

    await lifecycle.onBoot();
    LocaleRegistry.initialize('en-US', { 'en-US': { hello: 'Hello' }, 'pt-BR': { hello: 'Olá' } });

    try {
      I18nStoreRegistry.set(first);
      const pendingLookup = service.resolveLocale('u1');
      await initStarted.promise;

      I18nStoreRegistry.set(second);
      finishInit.release();
      await expect(pendingLookup).resolves.toBe('pt-BR');
      expect(firstRead).toHaveBeenCalledWith('u1');
      expect(secondRead).not.toHaveBeenCalled();

      await expect(service.resolveLocale('u2')).resolves.toBe('en-US');
      expect(second.initCalls).toBe(1);
      expect(secondRead).toHaveBeenCalledWith('u2');
    } finally {
      finishInit.release();
      await lifecycle.onShutdown();
    }

    expect(first.closeCalls).toBe(1);
    expect(second.closeCalls).toBe(1);
  });

  it('drains reads before closing a replaced store and reinitializes it if registered again', async () => {
    const service = new I18nService();
    const lifecycle = new I18nLifecycle(service, { defaultLocale: 'en-US', references: [] });
    const readStarted = createGate();
    const finishRead = createGate();
    const store = new TrackingStore();
    vi.spyOn(store, 'getUser').mockImplementationOnce(async () => {
      readStarted.release();
      await finishRead.promise;
      return 'en-US';
    });
    I18nStoreRegistry.set(store);
    await lifecycle.onBoot();

    try {
      const pendingLookup = service.resolveLocale('u1');
      await readStarted.promise;
      I18nStoreRegistry.set(new MemoryStore());
      I18nStoreRegistry.set(store, { initialized: true });
      const nextLookup = service.resolveLocale('u2');

      expect(store.closeCalls).toBe(0);
      expect(store.initCalls).toBe(1);

      finishRead.release();
      await expect(pendingLookup).resolves.toBe('en-US');
      await expect(nextLookup).resolves.toBe('en-US');
      expect(store.closeCalls).toBe(1);
      expect(store.initCalls).toBe(2);
    } finally {
      finishRead.release();
      await lifecycle.onShutdown();
    }

    expect(store.closeCalls).toBe(2);
  });

  it('clears a preinitialized registration so the next boot can use a fresh store', async () => {
    const service = new I18nService();
    const lifecycle = new I18nLifecycle(service, { defaultLocale: 'en-US', references: [] });
    const store = new TrackingStore();
    await store.init();
    await store.setUser('u1', 'pt-BR');
    I18nStoreRegistry.set(store, { initialized: true });

    await lifecycle.onBoot();
    await expect(service.getUserLocale('u1')).resolves.toBe('pt-BR');
    await lifecycle.onShutdown();
    expect(store.closeCalls).toBe(1);
    expect(I18nStoreRegistry.has()).toBe(false);
    expect(I18nStoreRegistry.isInitialized()).toBe(false);

    await lifecycle.onBoot();
    try {
      await expect(service.getUserLocale('u1')).resolves.toBe('en-US');
    } finally {
      await lifecycle.onShutdown();
    }
    expect(store.closeCalls).toBe(1);
  });

  it('cleans up a store that fails to initialize before the plugin boots', async () => {
    const service = new I18nService();
    const lifecycle = new I18nLifecycle(service, { defaultLocale: 'en-US', references: [] });
    const store = new TrackingStore();
    vi.spyOn(store, 'init').mockRejectedValueOnce(new Error('store unavailable'));
    I18nStoreRegistry.set(store);

    await expect(lifecycle.onBoot()).rejects.toThrow('store unavailable');
    expect(store.closeCalls).toBe(1);
    expect(I18nStoreRegistry.has()).toBe(false);
    expect(SlashLocalizationBridge.resolve({ name: 'a', description: 'b' })).toBeNull();

    await lifecycle.onBoot();
    await lifecycle.onShutdown();
    expect(store.closeCalls).toBe(1);
  });

  it('validates stored locales and keeps getUserLocale/getGuildLocale consistent with resolveLocale', async () => {
    LocaleRegistry.initialize('en-US', {
      'en-US': { ok: 'OK' },
      'pt-BR': { ok: 'Certo' },
    });

    const store = new MemoryStore();
    const service = new I18nService();
    service.bind(store);

    await expect(service.setUserLocale('u1', '')).rejects.toThrow(/non-empty string/);
    await expect(service.setUserLocale('u1', '   ')).rejects.toThrow(/non-empty string/);
    await expect(service.setUserLocale('u1', 'xx-ZZ')).rejects.toThrow(/Unknown locale "xx-ZZ"/);
    await expect(service.setGuildLocale('g1', 'xx-ZZ')).rejects.toThrow(/Unknown locale "xx-ZZ"/);

    await store.setUser('u-stale', 'de');
    expect(await service.getUserLocale('u-stale')).toBe('en-US');
    expect(await service.resolveLocale('u-stale')).toBe('en-US');

    await service.setUserLocale('u1', 'pt-BR');
    expect(await service.getUserLocale('u1')).toBe('pt-BR');

    await service.clearUserLocale('u1');
    expect(await service.getUserLocale('u1')).toBe('en-US');

    const storeWithoutDelete = new TrackingStore();
    service.bind(storeWithoutDelete);
    await expect(service.clearUserLocale('u1')).rejects.toThrow(/does not implement deleteUser/);
    await expect(service.clearGuildLocale('g1')).rejects.toThrow(/does not implement deleteGuild/);
  });

  it('declares non-whitespace pattern validation on string schema fields', () => {
    expect(i18nSchema.properties?.defaultLocale?.pattern).toBe('\\S');
    const refItems = i18nSchema.properties?.references?.items;
    const itemProps = refItems && 'properties' in refItems ? refItems.properties : undefined;
    expect(itemProps?.name?.pattern).toBe('\\S');
    expect(itemProps?.path?.pattern).toBe('\\S');
  });
});
