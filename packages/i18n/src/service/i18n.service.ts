import { Injectable } from '@spraxium/common';
import type { I18nStore } from '../interfaces/i18n-store.interface';
import { LocaleRegistry } from '../registry/locale-registry';
import { LocaleInterpolator } from '../resolvers/locale-interpolator';
import { LocaleResolver } from '../resolvers/locale-resolver';
import { PluralResolver } from '../resolvers/plural-resolver';
import { I18nStoreBinding } from '../stores/i18n-store.binding';
import type { InterpolationVars } from '../types/interpolation-vars.type';

@Injectable()
export class I18nService {
  private resolver: LocaleResolver | null = null;
  private binding: I18nStoreBinding | null = null;
  private fallbackLocales: Readonly<Record<string, ReadonlyArray<string>>> = {};
  private readonly closingStores = new Map<I18nStore, Promise<void>>();
  private readonly closeErrors: Array<unknown> = [];

  /** Called by the lifecycle after the store is registered or updated. */
  bind(
    store: I18nStore,
    fallbackLocales: Readonly<Record<string, ReadonlyArray<string>>> = {},
    preInitialized = false,
  ): void {
    this.fallbackLocales = fallbackLocales;
    this.resolver = new LocaleResolver(store, fallbackLocales);

    const previous = this.binding;
    if (!previous || previous.store !== store) {
      this.binding = new I18nStoreBinding(store, this.closingStores.get(store));
      if (previous) this.retire(previous);
    }

    if (preInitialized) {
      this.binding?.markInitialized();
    }
  }

  /** Initializes the active store before the plugin finishes booting. */
  async initializeStore(): Promise<void> {
    await this.getBinding().initialize();
  }

  /** Detaches the active store and closes it after its pending operations finish. */
  unbind(): void {
    const previous = this.binding;
    this.binding = null;
    this.resolver = null;
    this.fallbackLocales = {};
    if (previous) this.retire(previous);
  }

  /** Waits for the active store and all previously replaced stores to close. */
  async shutdown(): Promise<void> {
    this.unbind();
    await Promise.all(this.closingStores.values());

    const errors = this.closeErrors.splice(0);
    if (errors.length === 1) throw errors[0];
    if (errors.length > 1) throw new AggregateError(errors, '[spraxium/i18n] Failed to close stores');
  }

  private retire(binding: I18nStoreBinding): void {
    const task = binding
      .close()
      .catch((error: unknown) => {
        this.closeErrors.push(error);
      })
      .finally(() => {
        if (this.closingStores.get(binding.store) === task) this.closingStores.delete(binding.store);
      });

    this.closingStores.set(binding.store, task);
  }

  private getBinding(): I18nStoreBinding {
    if (!this.binding) throw new Error('[spraxium/i18n] I18nService used before i18n plugin was initialized');
    return this.binding;
  }

  private getResolver(): LocaleResolver {
    if (!this.resolver) {
      throw new Error('[spraxium/i18n] I18nService used before i18n plugin was initialized');
    }
    return this.resolver;
  }

  private assertValidLocale(locale: string): void {
    if (typeof locale !== 'string' || locale.trim().length === 0) {
      throw new Error('[spraxium/i18n] Locale must be a non-empty string.');
    }

    const registered = LocaleRegistry.locales();
    if (registered.length > 0 && !this.isSupported(locale)) {
      throw new Error(
        `[spraxium/i18n] Unknown locale "${locale}". Registered locales: ${registered.join(', ')}.`,
      );
    }
  }

  private normalizeStoredLocale(stored: string | undefined): string {
    if (!stored) return LocaleRegistry.getDefault();

    if (LocaleRegistry.locales().length === 0 || this.isSupported(stored)) {
      return stored;
    }

    return LocaleRegistry.getDefault();
  }

  /**
   * Translate `key` for the given `locale` with optional variable substitution.
   * Synchronous, reads from the in-memory flat map.
   */
  t(key: string, locale: string, vars?: InterpolationVars): string {
    const raw = LocaleRegistry.resolve(key, locale, this.fallbackLocales);
    if (raw !== undefined) {
      return vars ? LocaleInterpolator.interpolate(raw, vars) : raw;
    }

    return key;
  }

  /**
   * Translate with pluralization. Uses `count` to select the correct plural form.
   *
   * @example
   * `tp('items', 'pt-BR', 3)` → uses key `items_other` with `{{count}}` = 3
   */
  tp(key: string, locale: string, count: number, vars?: InterpolationVars): string {
    return PluralResolver.resolve(key, locale, count, vars, this.localeChain(locale));
  }

  /**
   * Translate `key` for a user. Resolves locale via: user > guild > default.
   */
  async tUser(userId: string, key: string, vars?: InterpolationVars, guildId?: string): Promise<string> {
    const locale = await this.resolveLocale(userId, guildId);
    return this.t(key, locale, vars);
  }

  /**
   * Translate with pluralization for a user. Resolves locale via: user > guild > default.
   */
  async tpUser(
    userId: string,
    key: string,
    count: number,
    vars?: InterpolationVars,
    guildId?: string,
  ): Promise<string> {
    const locale = await this.resolveLocale(userId, guildId);
    return this.tp(key, locale, count, vars);
  }

  /** Persist the user's preferred locale. */
  async setUserLocale(userId: string, locale: string): Promise<void> {
    this.assertValidLocale(locale);
    await this.getBinding().run((store) => store.setUser(userId, locale));
  }

  /** Persist the guild's preferred locale. */
  async setGuildLocale(guildId: string, locale: string): Promise<void> {
    this.assertValidLocale(locale);
    await this.getBinding().run((store) => store.setGuild(guildId, locale));
  }

  /** Remove the user's stored locale preference, if supported by the active store. */
  async clearUserLocale(userId: string): Promise<void> {
    await this.getBinding().run(async (store) => {
      if (typeof store.deleteUser !== 'function') {
        throw new Error('[spraxium/i18n] Active I18nStore does not implement deleteUser().');
      }
      await store.deleteUser(userId);
    });
  }

  /** Remove the guild's stored locale preference, if supported by the active store. */
  async clearGuildLocale(guildId: string): Promise<void> {
    await this.getBinding().run(async (store) => {
      if (typeof store.deleteGuild !== 'function') {
        throw new Error('[spraxium/i18n] Active I18nStore does not implement deleteGuild().');
      }
      await store.deleteGuild(guildId);
    });
  }

  /** Retrieve the user's stored locale, or default when unset or no longer supported. */
  async getUserLocale(userId: string): Promise<string> {
    return this.getBinding().run(async (store) => this.normalizeStoredLocale(await store.getUser(userId)));
  }

  /** Retrieve the guild's stored locale, or default when unset or no longer supported. */
  async getGuildLocale(guildId: string): Promise<string> {
    return this.getBinding().run(async (store) => this.normalizeStoredLocale(await store.getGuild(guildId)));
  }

  /**
   * Resolve the effective locale for context.
   * Priority: user preference > guild preference > default.
   */
  async resolveLocale(userId?: string, guildId?: string): Promise<string> {
    const resolver = this.getResolver();
    return this.getBinding().run(() => resolver.resolve(userId, guildId));
  }

  private localeChain(locale: string): Array<string> {
    return LocaleRegistry.buildLocaleChain(locale, this.fallbackLocales);
  }

  /** List all registered locale identifiers. */
  locales(): Array<string> {
    return LocaleRegistry.locales();
  }

  /** Return the default locale identifier. */
  default(): string {
    return LocaleRegistry.getDefault();
  }

  /** True when `locale` has directly registered translations. */
  has(locale: string): boolean {
    return LocaleRegistry.has(locale);
  }

  /** True when `locale` is registered directly or resolves via `fallbackLocales`. */
  isSupported(locale: string): boolean {
    return LocaleRegistry.isSupported(locale, this.fallbackLocales);
  }
}
