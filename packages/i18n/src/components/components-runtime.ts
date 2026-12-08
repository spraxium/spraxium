import type { ComponentsRuntimeModule } from './interfaces/components-runtime-module.interface';

const OPTIONAL_PEER_NAME = '@spraxium/components';

/**
 * Loads and caches the optional `@spraxium/components` peer dependency without emitting a
 * top-level static runtime import, so `@spraxium/i18n` can be imported without components installed.
 */
export class ComponentsRuntime {
  private static loaded: ComponentsRuntimeModule | null = null;
  private static loadError: unknown = null;

  /** Returns the loaded `@spraxium/components` runtime or throws an actionable error. */
  static require(): ComponentsRuntimeModule {
    if (ComponentsRuntime.loaded) return ComponentsRuntime.loaded;

    throw new Error(
      `[spraxium/i18n] "${OPTIONAL_PEER_NAME}" is required to use localized component builders. Install "${OPTIONAL_PEER_NAME}" to use this feature.`,
      ComponentsRuntime.loadError !== null ? { cause: ComponentsRuntime.loadError } : undefined,
    );
  }

  /** Returns the currently cached runtime module, or `null` when unavailable. */
  static getLoaded(): ComponentsRuntimeModule | null {
    return ComponentsRuntime.loaded;
  }

  /** Overrides the loaded runtime module (intended for testing). */
  static setModule(mod: ComponentsRuntimeModule | null, error: unknown = null): void {
    ComponentsRuntime.loaded = mod;
    ComponentsRuntime.loadError = error;
  }

  /** Records an initialization failure from the optional peer import. */
  static setLoadError(error: unknown): void {
    ComponentsRuntime.loaded = null;
    ComponentsRuntime.loadError = error;
  }
}

try {
  const mod: ComponentsRuntimeModule = await import('@spraxium/components');
  ComponentsRuntime.setModule(mod);
} catch (error) {
  ComponentsRuntime.setLoadError(error);
}
