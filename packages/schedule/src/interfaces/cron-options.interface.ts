export interface CronOptions {
  name?: string;
  runOnInit?: boolean;
  disabled?: boolean;
  timezone?: string;
  /** When `true`, skips distributed driver locking so every process/shard executes the job locally. */
  local?: boolean;
  description?: string;
}
