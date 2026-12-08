import { MESSAGES } from '../../constants/messages.constant';
import { ValidatorErrorFormatter } from './format-error-value.util';

export class DiscordValueValidator {
  private static readonly SNOWFLAKE_PATTERN = /^\d{17,20}$/;
  private static readonly MAX_UINT64 = 18_446_744_073_709_551_615n;
  private static readonly BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;
  private static readonly PERMISSIONS_PATTERN = /^\d+$/;
  private static readonly WEBHOOK_HOSTS = new Set([
    'discord.com',
    'canary.discord.com',
    'ptb.discord.com',
    'discordapp.com',
  ]);
  private static readonly WEBHOOK_PATH_PATTERN =
    /^\/api(?:\/v\d+)?\/webhooks\/(\d{17,20})\/([A-Za-z0-9_-]+)\/?$/;

  validateToken(value: unknown): string | null {
    if (typeof value !== 'string') return MESSAGES.EXPECTED_STRING;

    const segments = value.split('.');
    if (segments.length !== 3) {
      return MESSAGES.EXPECTED_DISCORD_TOKEN_SEGMENTS(segments.length);
    }

    for (const segment of segments) {
      if (segment.length === 0 || !DiscordValueValidator.BASE64URL_PATTERN.test(segment)) {
        return MESSAGES.DISCORD_TOKEN_INVALID_CHARS;
      }
    }

    if (value.length < 59 || value.length > 100) {
      return MESSAGES.DISCORD_TOKEN_LENGTH(value.length);
    }

    return null;
  }

  validateSnowflake(value: unknown, secret?: boolean): string | null {
    if (typeof value !== 'string') return MESSAGES.EXPECTED_STRING;
    if (!this.isValidSnowflake(value)) {
      return MESSAGES.EXPECTED_DISCORD_ID(ValidatorErrorFormatter.formatValue(value, secret));
    }
    return null;
  }

  validateWebhookUrl(value: unknown, secret?: boolean): string | null {
    if (typeof value !== 'string') return MESSAGES.EXPECTED_STRING;
    if (!this.isValidWebhookUrl(value)) {
      return MESSAGES.EXPECTED_DISCORD_WEBHOOK_URL(ValidatorErrorFormatter.formatValue(value, secret));
    }
    return null;
  }

  validateClientSecret(value: unknown): string | null {
    if (typeof value !== 'string') return MESSAGES.EXPECTED_STRING;
    if (value.length < 24 || value.length > 64) {
      return MESSAGES.DISCORD_CLIENT_SECRET_LENGTH(value.length);
    }
    if (/\s/.test(value)) {
      return MESSAGES.DISCORD_CLIENT_SECRET_WHITESPACE;
    }
    return null;
  }

  validatePermissions(value: unknown, secret?: boolean): string | null {
    if (typeof value !== 'string') return MESSAGES.EXPECTED_STRING;
    if (!DiscordValueValidator.PERMISSIONS_PATTERN.test(value)) {
      return MESSAGES.EXPECTED_DISCORD_PERMISSIONS(ValidatorErrorFormatter.formatValue(value, secret));
    }
    return null;
  }

  private isValidSnowflake(value: string): boolean {
    if (!DiscordValueValidator.SNOWFLAKE_PATTERN.test(value)) return false;

    const parsed = BigInt(value);
    return parsed > 0n && parsed <= DiscordValueValidator.MAX_UINT64;
  }

  private isValidWebhookUrl(value: string): boolean {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      return false;
    }

    if (
      url.protocol !== 'https:' ||
      url.username !== '' ||
      url.password !== '' ||
      !DiscordValueValidator.WEBHOOK_HOSTS.has(url.hostname)
    ) {
      return false;
    }

    const match = DiscordValueValidator.WEBHOOK_PATH_PATTERN.exec(url.pathname);
    return match !== null && this.isValidSnowflake(match[1]);
  }
}
