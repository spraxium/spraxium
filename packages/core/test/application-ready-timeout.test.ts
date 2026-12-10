import 'reflect-metadata';
import { EventEmitter } from 'node:events';

import { Injectable, Module, type SpraxiumOnReady, type SpraxiumOnShutdown } from '@spraxium/common';
import { Logger, logger } from '@spraxium/logger';
import type { Client } from 'discord.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ProcessLock } from '../src/application/lock';
import { ShutdownHandler } from '../src/application/shutdown.handler';
import { SpraxiumApplication } from '../src/application/spraxium.application';
import { UpgradeChecker } from '../src/application/upgrade';
import { ModuleLoader } from '../src/bootstrap/module.loader';
import { ClientFactory, PresenceManager } from '../src/client';
import { ConfigLoader, ConfigStore } from '../src/config';

interface Deferred {
  promise: Promise<void>;
  resolve: () => void;
}

function createDeferred(): Deferred {
  let resolve: () => void = () => {};
  const promise = new Promise<void>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

class FakeDiscordClient extends EventEmitter {
  readonly user = { id: '123456789012345678', tag: 'SpraxiumTest#0001' };
  readonly guilds = { cache: { size: 2 } };
  readonly options = { intents: { has: () => true } };
  readonly login = vi.fn<(token?: string) => Promise<string>>();
  readonly destroy = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
}

describe('SpraxiumApplication READY timeout', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    ConfigStore.reset();
    vi.spyOn(ConfigLoader, 'load').mockResolvedValue({});
    vi.spyOn(ProcessLock, 'acquire').mockResolvedValue(undefined);
    vi.spyOn(UpgradeChecker, 'check').mockImplementation(() => {});
    vi.spyOn(ShutdownHandler, 'register').mockImplementation(() => {});
    vi.spyOn(ModuleLoader.prototype, 'printBootTables').mockImplementation(() => {});
    vi.spyOn(Logger, 'setClient').mockImplementation(() => {});
    vi.spyOn(logger, 'success').mockImplementation(() => {});
    vi.spyOn(logger, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    ConfigStore.reset();
  });

  function setupApp(onReadyImpl: () => Promise<void> | void, onShutdownImpl: () => Promise<void> | void) {
    const loginCalled = createDeferred();
    const client = new FakeDiscordClient();
    client.login.mockImplementation(async () => {
      loginCalled.resolve();
      return 'mock-token';
    });

    vi.spyOn(ClientFactory, 'create').mockReturnValue(client as unknown as Client);
    const releaseLock = vi.spyOn(ProcessLock, 'release').mockImplementation(() => {});
    const initPresence = vi.spyOn(PresenceManager, 'initialize').mockImplementation(() => {});

    const onReady = vi.fn(onReadyImpl);
    const onShutdown = vi.fn(onShutdownImpl);

    class LifecycleService implements SpraxiumOnReady, SpraxiumOnShutdown {
      async onReady(): Promise<void> {
        await onReady();
      }

      async onShutdown(): Promise<void> {
        await onShutdown();
      }
    }
    Injectable()(LifecycleService);

    class TestModule {}
    Module({ providers: [LifecycleService] })(TestModule);

    const app = new SpraxiumApplication({ token: 'mock-token' }, Date.now()).useModule(TestModule);
    return { app, client, loginCalled, releaseLock, initPresence, onReady, onShutdown };
  }

  it('resolves initialization when clientReady arrives within the timeout window', async () => {
    const { app, client, loginCalled, releaseLock, initPresence, onReady, onShutdown } = setupApp(
      () => {},
      () => {},
    );

    const listenPromise = app.listen();
    await loginCalled.promise;

    await vi.advanceTimersByTimeAsync(1_000);
    client.emit('clientReady', client);
    await listenPromise;

    expect(initPresence).toHaveBeenCalledTimes(1);
    expect(onReady).toHaveBeenCalledTimes(1);
    expect(onShutdown).not.toHaveBeenCalled();
    expect(client.destroy).not.toHaveBeenCalled();
    expect(releaseLock).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(35_000);
    expect(onShutdown).not.toHaveBeenCalled();
    expect(client.destroy).not.toHaveBeenCalled();
    expect(releaseLock).not.toHaveBeenCalled();
  });

  it('rejects and runs cleanup once when READY times out', async () => {
    const { app, client, loginCalled, releaseLock, initPresence, onReady, onShutdown } = setupApp(
      () => {},
      () => {},
    );

    const listenPromise = app.listen();
    const outcome = listenPromise.then(() => null).catch((error: unknown) => error);
    await loginCalled.promise;

    await vi.advanceTimersByTimeAsync(30_000);
    const caught = await outcome;

    expect(caught).toBeInstanceOf(Error);
    expect((caught as Error).message).toContain('Client did not receive READY within 30s');
    expect(initPresence).not.toHaveBeenCalled();
    expect(onReady).not.toHaveBeenCalled();
    expect(onShutdown).toHaveBeenCalledTimes(1);
    expect(client.destroy).toHaveBeenCalledTimes(1);
    expect(releaseLock).toHaveBeenCalledTimes(1);
  });

  it('ignores a late clientReady while a shutdown hook is still pending after timeout', async () => {
    const shutdownStarted = createDeferred();
    const releaseShutdown = createDeferred();

    const { app, client, loginCalled, releaseLock, initPresence, onReady, onShutdown } = setupApp(
      () => {},
      async () => {
        shutdownStarted.resolve();
        await releaseShutdown.promise;
      },
    );

    const listenPromise = app.listen();
    const outcome = listenPromise.then(() => null).catch((error: unknown) => error);
    await loginCalled.promise;

    await vi.advanceTimersByTimeAsync(30_000);
    await shutdownStarted.promise;

    expect(client.listenerCount('clientReady')).toBe(0);
    client.emit('clientReady', client);
    await Promise.resolve();

    expect(initPresence).not.toHaveBeenCalled();
    expect(onReady).not.toHaveBeenCalled();
    expect(client.destroy).not.toHaveBeenCalled();
    expect(releaseLock).not.toHaveBeenCalled();

    releaseShutdown.resolve();
    const caught = await outcome;

    expect(caught).toBeInstanceOf(Error);
    expect((caught as Error).message).toContain('Client did not receive READY within 30s');
    expect(initPresence).not.toHaveBeenCalled();
    expect(onReady).not.toHaveBeenCalled();
    expect(onShutdown).toHaveBeenCalledTimes(1);
    expect(client.destroy).toHaveBeenCalledTimes(1);
    expect(releaseLock).toHaveBeenCalledTimes(1);
  });
});
