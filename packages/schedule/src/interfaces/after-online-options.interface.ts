export interface AfterOnlineOptions {
  name?: string;
  disabled?: boolean;
  /** When `true`, skips distributed driver locking so every process/shard executes the job locally. */
  local?: boolean;
  description?: string;
}
