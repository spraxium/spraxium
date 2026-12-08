import type { I18nStore } from '../interfaces/i18n-store.interface';
import { MemoryStore } from './memory.store';

export interface I18nStoreRegistrationOptions {
  /** Set to `true` when `store.init()` has already been awaited by the caller. */
  initialized?: boolean;
}

type StoreChangeListener = (store: I18nStore, options: I18nStoreRegistrationOptions) => void;

/**
 * Global registry for the i18n locale-preference store.
 *
 * Decouples store registration from the plugin config object so that
 * the store can be set before `app.listen()` or inside any module's
 * `SpraxiumOnBoot.onBoot()` hook — even when `@spraxium/i18n` boots
 * before application modules.
 *
 * ## Basic usage
 * ```ts
 * import { I18nStoreRegistry } from '@spraxium/i18n';
 * import { MyDatabaseStore } from './stores/database.store';
 *
 * I18nStoreRegistry.set(new MyDatabaseStore());
 * ```
 *
 * ## Late registration in `onBoot()`
 * If your store depends on services initialized in a module's `onBoot()`,
 * call `I18nStoreRegistry.set(store)` there; the active `I18nLifecycle`
 * automatically rebinds `I18nService` to the new store and runs `store.init()`
 * before first access unless `{ initialized: true }` is passed.
 *
 * ## Fallback
 * When no store is registered, the i18n lifecycle uses `MemoryStore`
 * automatically.
 */
export class I18nStoreRegistry {
  private static instance: I18nStore | null = null;
  private static registrationOptions: I18nStoreRegistrationOptions = {};
  private static readonly listeners = new Set<StoreChangeListener>();

  /** Register a custom store implementation. Replaces any previously registered store. */
  static set(store: I18nStore, options: I18nStoreRegistrationOptions = {}): void {
    I18nStoreRegistry.instance = store;
    I18nStoreRegistry.registrationOptions = { ...options };

    for (const listener of I18nStoreRegistry.listeners) {
      listener(store, I18nStoreRegistry.registrationOptions);
    }
  }

  /**
   * Retrieve the active store.
   * Returns the registered store, or a fresh `MemoryStore` when none has been set.
   */
  static get(): I18nStore {
    return I18nStoreRegistry.instance ?? new MemoryStore();
  }

  /** Returns `true` when the currently registered store was marked as already initialized. */
  static isInitialized(): boolean {
    return I18nStoreRegistry.instance !== null && I18nStoreRegistry.registrationOptions.initialized === true;
  }

  /** Returns `true` if a custom store has been explicitly registered. */
  static has(): boolean {
    return I18nStoreRegistry.instance !== null;
  }

  /** Subscribes to subsequent `set()` calls and returns an unsubscribe callback. */
  static subscribe(listener: StoreChangeListener): () => void {
    I18nStoreRegistry.listeners.add(listener);
    return () => {
      I18nStoreRegistry.listeners.delete(listener);
    };
  }

  /** Clear the registered store and its initialization state. */
  static reset(): void {
    I18nStoreRegistry.instance = null;
    I18nStoreRegistry.registrationOptions = {};
  }
}
