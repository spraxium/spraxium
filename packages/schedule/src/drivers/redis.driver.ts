import { randomUUID } from 'node:crypto';
import { ConfigurationException } from '@spraxium/core';
import type { RedisScheduleClient } from '../interfaces/redis-schedule-client.interface';
import type { RedisScheduleDriverOptions } from '../interfaces/redis-schedule-driver-options.interface';
import type { ScheduleDriver } from '../interfaces/schedule-driver.interface';
import { ScheduleValidator } from '../validation/schedule.validator';
import { RedisClientFactory } from './redis-client.factory';

const RELEASE_LOCK_SCRIPT =
  "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end";
const RENEW_LOCK_SCRIPT =
  "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('pexpire', KEYS[1], ARGV[2]) else return 0 end";

export class RedisScheduleDriver implements ScheduleDriver {
  private readonly options: RedisScheduleDriverOptions;
  private readonly tokens = new Map<string, string>();
  private client?: RedisScheduleClient;
  private initialization?: Promise<void>;
  private connectionEpoch = 0;
  private initialized = false;
  private destroyed = false;

  constructor(
    options: RedisScheduleDriverOptions = {},
    private readonly factory = new RedisClientFactory(),
  ) {
    if (
      options.keyPrefix !== undefined &&
      (typeof options.keyPrefix !== 'string' || !options.keyPrefix.trim())
    ) {
      throw new ConfigurationException({
        key: 'schedule.redis.keyPrefix',
        reason: 'Redis keyPrefix must not be empty',
      });
    }
    this.factory.validate(options);
    this.options = { ...options };
  }

  async init(): Promise<void> {
    if (this.initialized) return;
    let pending = this.initialization;
    if (!pending) {
      const epoch = ++this.connectionEpoch;
      this.destroyed = false;
      pending = this.connect(epoch);
      this.initialization = pending;
    }
    try {
      await pending;
    } finally {
      if (this.initialization === pending) {
        this.initialization = undefined;
      }
    }
  }

  async acquireLock(jobName: string, ttlMs: number): Promise<boolean> {
    ScheduleValidator.lockTtl(ttlMs, 'schedule.lockTtlMs');
    const client = this.client;
    if (!client || !this.initialized || this.tokens.has(jobName)) return false;
    const token = randomUUID();
    this.tokens.set(jobName, token);
    try {
      const result = await client.set(this.key(jobName), token, 'PX', ttlMs, 'NX');
      if (result === 'OK' && this.initialized && client === this.client) return true;
      if (this.tokens.get(jobName) === token) this.tokens.delete(jobName);
      if (result === 'OK') {
        await this.releaseOrphanedLock(client, jobName, token);
      }
      return false;
    } catch (error) {
      if (this.tokens.get(jobName) === token) this.tokens.delete(jobName);
      throw error;
    }
  }

  async renewLock(jobName: string, ttlMs: number): Promise<boolean> {
    ScheduleValidator.lockTtl(ttlMs, 'schedule.lockTtlMs');
    const token = this.tokens.get(jobName);
    if (!this.initialized || !this.client || !token) return false;
    return (await this.client.eval(RENEW_LOCK_SCRIPT, 1, this.key(jobName), token, ttlMs)) === 1;
  }

  async releaseLock(jobName: string): Promise<void> {
    const token = this.tokens.get(jobName);
    if (!token || !this.client) return;
    this.tokens.delete(jobName);
    await this.client.eval(RELEASE_LOCK_SCRIPT, 1, this.key(jobName), token);
  }

  async destroy(): Promise<void> {
    this.destroyed = true;
    this.initialized = false;
    this.connectionEpoch += 1;
    this.initialization = undefined;
    const client = this.client;
    this.client = undefined;
    this.tokens.clear();
    client?.disconnect();
  }

  private key(jobName: string): string {
    return `${this.options.keyPrefix ?? 'spraxium:schedule:'}lock:${jobName}`;
  }

  private async releaseOrphanedLock(
    client: RedisScheduleClient,
    jobName: string,
    token: string,
  ): Promise<void> {
    try {
      await client.eval(RELEASE_LOCK_SCRIPT, 1, this.key(jobName), token);
    } catch {
      return;
    }
  }

  private async connect(epoch: number): Promise<void> {
    const client = await this.factory.create(this.options);
    try {
      if (this.destroyed || epoch !== this.connectionEpoch) {
        throw new Error('Redis driver was destroyed during initialization');
      }
      this.client = client;
      await client.connect();
      if (this.destroyed || epoch !== this.connectionEpoch) {
        throw new Error('Redis driver was destroyed during initialization');
      }
      this.initialized = true;
    } catch (error) {
      client.disconnect();
      if (this.client === client) this.client = undefined;
      throw error;
    }
  }
}
