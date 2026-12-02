export interface PluginManifest {
  readonly apiVersion: 1;
  readonly id: string;
  readonly schema: Readonly<Record<string, unknown>>;
  readonly defaults: Readonly<object>;
}
