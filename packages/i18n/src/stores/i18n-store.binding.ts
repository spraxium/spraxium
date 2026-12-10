import type { I18nStore } from '../interfaces/i18n-store.interface';

export class I18nStoreBinding {
  private readonly operations = new Set<Promise<unknown>>();
  private initialization?: Promise<void>;
  private initializationAttempted = false;

  constructor(
    readonly store: I18nStore,
    private readonly previousClose?: Promise<void>,
  ) {}

  markInitialized(): void {
    if (!this.previousClose && !this.initialization) {
      this.initializationAttempted = true;
      this.initialization = Promise.resolve();
    }
  }

  initialize(): Promise<void> {
    this.initialization ??= this.initializeStore().catch((error: unknown) => {
      this.initialization = undefined;
      throw error;
    });
    return this.initialization;
  }

  run<T>(operation: (store: I18nStore) => Promise<T>): Promise<T> {
    const task = this.initialize().then(() => operation(this.store));
    this.operations.add(task);

    const release = this.operations.delete.bind(this.operations, task);
    void task.then(release, release);
    return task;
  }

  async close(): Promise<void> {
    await this.previousClose;
    await Promise.allSettled([this.initialization, ...this.operations]);

    if (this.initializationAttempted) {
      await this.store.close?.();
    }
  }

  private async initializeStore(): Promise<void> {
    await this.previousClose;
    this.initializationAttempted = true;
    await this.store.init();
  }
}
