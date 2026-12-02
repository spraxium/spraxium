import type { SpraxiumCoreConfig } from './interfaces';

export class ConfigStore {
  private static config: SpraxiumCoreConfig = {};

  static load(config: SpraxiumCoreConfig): void {
    ConfigStore.config = config;
  }

  static getCoreConfig(): Omit<SpraxiumCoreConfig, 'plugins'> {
    const { plugins: _plugins, ...core } = ConfigStore.config;
    return core;
  }

  static getRaw(): Readonly<SpraxiumCoreConfig> {
    return ConfigStore.config;
  }

  static reset(): void {
    ConfigStore.config = {};
  }
}
