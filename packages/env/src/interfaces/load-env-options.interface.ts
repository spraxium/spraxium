export interface LoadEnvOptions {
  /** Explicit path to a `.env` file. Skips `.env.local` → `.env` auto-discovery. */
  path?: string;
  /** When `true`, existing values in `process.env` are overwritten. */
  override?: boolean;
}
