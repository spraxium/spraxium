export interface ActiveExecution {
  task: Promise<boolean>;
  readonly isCurrent?: () => boolean;
  started: boolean;
}
