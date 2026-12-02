export interface ExtraPackage {
  readonly pkg: string;
  readonly label: string;
  readonly pluginOptions: ReadonlyArray<string> | null;
}
