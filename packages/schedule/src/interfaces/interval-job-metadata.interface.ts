export interface IntervalJobMetadata {
  ms: number;
  name?: string;
  runOnInit?: boolean;
  disabled?: boolean;
  local?: boolean;
  description?: string;
}
