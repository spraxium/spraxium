import type { EnvLoadSession } from '../interfaces/env-load-session.interface';
import type { LoadEnvOptions } from '../interfaces/load-env-options.interface';
import { DotEnvFileReader } from './dotenv-files.util';
import { EnvOriginTracker } from './env-origin.tracker';

export class EnvFileLoader {
  private static readonly sharedOriginTracker = new EnvOriginTracker();
  private readonly originTracker: EnvOriginTracker;

  constructor(
    private readonly fileReader: DotEnvFileReader = new DotEnvFileReader(),
    private readonly env: NodeJS.ProcessEnv = process.env,
    originTracker?: EnvOriginTracker,
    private readonly getCwd: () => string = () => process.cwd(),
  ) {
    this.originTracker = originTracker ?? EnvFileLoader.resolveOriginTracker(env);
  }

  static createDefault(): EnvFileLoader {
    return new EnvFileLoader();
  }

  private static resolveOriginTracker(env: NodeJS.ProcessEnv): EnvOriginTracker {
    if (env === process.env) return EnvFileLoader.sharedOriginTracker;
    return new EnvOriginTracker(EnvOriginTracker.detectCaseInsensitive(env));
  }

  load(options?: LoadEnvOptions): void {
    const cwd = this.getCwd();
    const isAutoDiscovery = !options?.path;
    const vars = options?.path
      ? this.fileReader.readFileVariables(options.path)
      : this.fileReader.readActiveVariables(cwd);

    if (!vars) return;

    const override = options?.override ?? false;

    for (const [key, value] of Object.entries(vars)) {
      if (!override && this.hasExistingKey(key)) continue;

      this.env[key] = value;
      if (isAutoDiscovery) {
        this.originTracker.recordLoadedFromDisk(key, value, cwd);
      }
    }
  }

  loadInitialSession(): EnvLoadSession {
    const cwd = this.getCwd();
    const shellKeys = new Set<string>();
    const diskLoadedKeys = new Map<string, string>();

    for (const [key, value] of Object.entries(this.env)) {
      if (value === undefined) continue;

      const normKey = this.originTracker.normalizeKey(key);
      if (this.originTracker.isLoadedFromDisk(key, value, cwd)) {
        diskLoadedKeys.set(normKey, key);
      } else {
        shellKeys.add(normKey);
      }
    }

    const session: EnvLoadSession = { cwd, shellKeys, diskLoadedKeys };
    this.syncSessionWithDisk(session);
    return session;
  }

  reloadSession(session: EnvLoadSession): void {
    this.syncSessionWithDisk(session);
  }

  private syncSessionWithDisk(session: EnvLoadSession): void {
    const vars = this.fileReader.readActiveVariables(session.cwd);
    const nextByNormKey = new Map<string, { key: string; value: string }>();

    for (const [key, value] of Object.entries(vars)) {
      nextByNormKey.set(this.originTracker.normalizeKey(key), { key, value });
    }

    for (const [normKey, originalKey] of Array.from(session.diskLoadedKeys.entries())) {
      if (!nextByNormKey.has(normKey)) {
        delete this.env[originalKey];
        session.diskLoadedKeys.delete(normKey);
        this.originTracker.clearLoadedFromDisk(originalKey);
      }
    }

    for (const [normKey, entry] of nextByNormKey) {
      if (session.shellKeys.has(normKey)) continue;

      const prevKey = session.diskLoadedKeys.get(normKey);
      if (prevKey !== undefined && prevKey !== entry.key) {
        delete this.env[prevKey];
      }

      this.env[entry.key] = entry.value;
      session.diskLoadedKeys.set(normKey, entry.key);
      this.originTracker.recordLoadedFromDisk(entry.key, entry.value, session.cwd);
    }
  }

  private hasExistingKey(key: string): boolean {
    if (this.env[key] !== undefined) return true;
    if (!this.originTracker.isCaseInsensitive) return false;

    const targetNorm = this.originTracker.normalizeKey(key);
    for (const [existingKey, existingValue] of Object.entries(this.env)) {
      if (existingValue !== undefined && this.originTracker.normalizeKey(existingKey) === targetNorm) {
        return true;
      }
    }

    return false;
  }
}
