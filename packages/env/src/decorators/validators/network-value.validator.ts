import { isIP } from 'node:net';
import { MESSAGES } from '../../constants/messages.constant';
import type { IsUrlOptions } from '../../interfaces/is-url-options.interface';
import { ValidatorErrorFormatter } from './format-error-value.util';

export class NetworkValueValidator {
  private static readonly EMAIL_PATTERN =
    /^[^\s@]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
  private static readonly HOSTNAME_LABEL_PATTERN = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$/;
  private static readonly ALL_DIGITS_PATTERN = /^\d+$/;
  private static readonly MAX_HOSTNAME_LENGTH = 253;
  private static readonly MONGO_STANDARD_PREFIX = 'mongodb://';
  private static readonly MONGO_SRV_PREFIX = 'mongodb+srv://';
  private static readonly REDIS_PROTOCOLS: ReadonlyArray<string> = ['redis:', 'rediss:'];

  validateUrl(value: unknown, options?: IsUrlOptions, secret?: boolean): string | null {
    if (typeof value !== 'string') return MESSAGES.EXPECTED_STRING;

    let url: URL;
    try {
      url = new URL(value);
    } catch {
      return MESSAGES.EXPECTED_URL(ValidatorErrorFormatter.formatValue(value, secret));
    }

    if (options?.https && url.protocol !== 'https:') {
      return MESSAGES.URL_HTTPS_REQUIRED(ValidatorErrorFormatter.formatValue(value, secret));
    }

    return null;
  }

  validateEmail(value: unknown, secret?: boolean): string | null {
    if (typeof value !== 'string') return MESSAGES.EXPECTED_STRING;
    if (!NetworkValueValidator.EMAIL_PATTERN.test(value)) {
      return MESSAGES.EXPECTED_EMAIL(ValidatorErrorFormatter.formatValue(value, secret));
    }
    return null;
  }

  validateHost(value: unknown, secret?: boolean): string | null {
    if (typeof value !== 'string') return MESSAGES.EXPECTED_HOST;

    const trimmed = value.trim();
    if (trimmed.length === 0) return MESSAGES.EXPECTED_HOST;

    if (this.isValidIp(trimmed) || this.isValidHostname(trimmed)) {
      return null;
    }

    return MESSAGES.EXPECTED_HOST_INVALID(ValidatorErrorFormatter.formatValue(value, secret));
  }

  validateMongoUri(value: unknown): string | null {
    if (typeof value !== 'string') return MESSAGES.EXPECTED_STRING;
    if (!this.isValidMongoUri(value)) {
      return MESSAGES.EXPECTED_MONGO_URI;
    }
    return null;
  }

  validateRedisUri(value: unknown): string | null {
    if (typeof value !== 'string') return MESSAGES.EXPECTED_STRING;
    if (!this.hasNetworkAuthority(value, NetworkValueValidator.REDIS_PROTOCOLS)) {
      return MESSAGES.EXPECTED_REDIS_URI;
    }
    return null;
  }

  private isValidHostname(host: string, allowTrailingDot = false): boolean {
    const normalized = allowTrailingDot && host.endsWith('.') ? host.slice(0, -1) : host;
    if (normalized.length === 0 || normalized.length > NetworkValueValidator.MAX_HOSTNAME_LENGTH) {
      return false;
    }

    const labels = normalized.split('.');
    for (const label of labels) {
      if (!NetworkValueValidator.HOSTNAME_LABEL_PATTERN.test(label)) {
        return false;
      }
    }

    const lastLabel = labels[labels.length - 1];
    return lastLabel !== undefined && !NetworkValueValidator.ALL_DIGITS_PATTERN.test(lastLabel);
  }

  private isValidIp(host: string): boolean {
    const hasOpen = host.startsWith('[');
    const hasClose = host.endsWith(']');
    if (hasOpen !== hasClose) return false;

    const candidate = hasOpen ? host.slice(1, -1) : host;
    if (hasOpen) return isIP(candidate) === 6;

    return isIP(candidate) !== 0;
  }

  private isValidPortString(portStr: string): boolean {
    if (!NetworkValueValidator.ALL_DIGITS_PATTERN.test(portStr)) return false;
    const port = Number(portStr);
    return Number.isSafeInteger(port) && port >= 1 && port <= 65535;
  }

  private isValidMongoHostSpec(hostSpec: string, allowPort: boolean): boolean {
    if (hostSpec.length === 0 || /\s/.test(hostSpec)) return false;

    if (allowPort && hostSpec.toLowerCase().includes('%2f')) {
      return hostSpec.length > 3;
    }

    if (hostSpec.startsWith('[')) {
      const closeIdx = hostSpec.indexOf(']');
      if (closeIdx === -1) return false;

      const ipv6 = hostSpec.slice(1, closeIdx);
      if (isIP(ipv6) !== 6) return false;

      const rest = hostSpec.slice(closeIdx + 1);
      if (rest === '') return true;
      if (!allowPort || !rest.startsWith(':')) return false;
      return this.isValidPortString(rest.slice(1));
    }

    const colonIdx = hostSpec.indexOf(':');
    if (colonIdx !== -1) {
      if (!allowPort || hostSpec.indexOf(':', colonIdx + 1) !== -1) return false;
      const host = hostSpec.slice(0, colonIdx);
      const port = hostSpec.slice(colonIdx + 1);
      return (isIP(host) === 4 || this.isValidHostname(host, true)) && this.isValidPortString(port);
    }

    return isIP(hostSpec) === 4 || this.isValidHostname(hostSpec, true);
  }

  private isValidMongoUri(value: string): boolean {
    if (/\s/.test(value)) return false;

    let isSrv: boolean;
    let remainder: string;

    if (value.startsWith(NetworkValueValidator.MONGO_STANDARD_PREFIX)) {
      isSrv = false;
      remainder = value.slice(NetworkValueValidator.MONGO_STANDARD_PREFIX.length);
    } else if (value.startsWith(NetworkValueValidator.MONGO_SRV_PREFIX)) {
      isSrv = true;
      remainder = value.slice(NetworkValueValidator.MONGO_SRV_PREFIX.length);
    } else {
      return false;
    }

    const pathOrQueryIdx = remainder.search(/[/?]/);
    const authority = pathOrQueryIdx === -1 ? remainder : remainder.slice(0, pathOrQueryIdx);
    if (authority.length === 0) return false;

    const atIdx = authority.lastIndexOf('@');
    const hostSection = atIdx === -1 ? authority : authority.slice(atIdx + 1);
    if (hostSection.length === 0) return false;

    const hosts = hostSection.split(',');
    if (isSrv) {
      return hosts.length === 1 && this.isValidHostname(hosts[0], true);
    }

    for (const hostSpec of hosts) {
      if (!this.isValidMongoHostSpec(hostSpec, true)) {
        return false;
      }
    }

    return true;
  }

  private hasNetworkAuthority(value: string, protocols: ReadonlyArray<string>): boolean {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      return false;
    }

    return protocols.includes(url.protocol) && url.hostname.length > 0;
  }
}
