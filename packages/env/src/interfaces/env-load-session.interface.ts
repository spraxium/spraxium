export interface EnvLoadSession {
  readonly cwd: string;
  readonly shellKeys: ReadonlySet<string>;
  readonly diskLoadedKeys: Map<string, string>;
}
