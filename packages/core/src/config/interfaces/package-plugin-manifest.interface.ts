import type { PluginManifest } from './plugin-manifest.interface';

export interface PackagePluginManifest extends PluginManifest {
  readonly version: string;
  readonly description?: string;
  readonly compatibility?: string;
}
