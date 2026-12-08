export interface ValidateOptions {
  silent?: boolean;

  /** Set to false to report invalid values immediately in development. Defaults to waiting in development. */
  waitForFix?: boolean;

  /** Set to true to throw an `EnvValidationError` instead of calling `process.exit(1)` on validation failure. */
  throwOnError?: boolean;
}
