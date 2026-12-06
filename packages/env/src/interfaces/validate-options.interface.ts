export interface ValidateOptions {
  silent?: boolean;

  /** Set to false to report invalid values immediately in development. Defaults to waiting in development. */
  waitForFix?: boolean;
}
