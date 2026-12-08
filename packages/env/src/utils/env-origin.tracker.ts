interface TrackedEnvEntry {
  readonly value: string;
  readonly cwd: string;
}

export class EnvOriginTracker {
  private readonly loadedEntries = new Map<string, TrackedEnvEntry>();

  constructor(
    public readonly isCaseInsensitive: boolean = EnvOriginTracker.detectCaseInsensitive(process.env),
  ) {}

  static detectCaseInsensitive(env: NodeJS.ProcessEnv): boolean {
    const ownKeys = Object.keys(env);
    const keySet = new Set(ownKeys);

    for (const key of ownKeys) {
      if (env[key] === undefined) continue;

      const swapped = key === key.toUpperCase() ? key.toLowerCase() : key.toUpperCase();
      if (swapped === key || keySet.has(swapped)) continue;

      return env[swapped] !== undefined;
    }

    return false;
  }

  normalizeKey(key: string): string {
    return this.isCaseInsensitive ? key.toUpperCase() : key;
  }

  recordLoadedFromDisk(key: string, value: string, cwd: string): void {
    this.loadedEntries.set(this.normalizeKey(key), { value, cwd });
  }

  clearLoadedFromDisk(key: string): void {
    this.loadedEntries.delete(this.normalizeKey(key));
  }

  isLoadedFromDisk(key: string, currentValue: string, cwd: string): boolean {
    const entry = this.loadedEntries.get(this.normalizeKey(key));
    return entry !== undefined && entry.cwd === cwd && entry.value === currentValue;
  }
}
