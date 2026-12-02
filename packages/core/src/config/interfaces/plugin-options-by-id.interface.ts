declare const pluginOptionsKey: unique symbol;

/** Extended by the declarations generated for installed plugins. */
export interface PluginOptionsById {
  readonly [pluginOptionsKey]?: never;
}
