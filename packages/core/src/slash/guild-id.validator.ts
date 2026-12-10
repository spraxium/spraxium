export class GuildIdValidator {
  private static readonly SNOWFLAKE_PATTERN = /^[1-9]\d{16,19}$/;
  private static readonly MAX_SNOWFLAKE_ID = 18_446_744_073_709_551_615n;

  /** Validates that `value` is a 64-bit unsigned Discord snowflake string. */
  isValid(value: unknown): value is string {
    if (typeof value !== 'string' || !GuildIdValidator.SNOWFLAKE_PATTERN.test(value)) {
      return false;
    }

    const parsed = BigInt(value);
    return parsed > 0n && parsed <= GuildIdValidator.MAX_SNOWFLAKE_ID;
  }
}
