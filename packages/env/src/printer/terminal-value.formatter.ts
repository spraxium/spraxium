import { stripVTControlCharacters } from 'node:util';

export class TerminalValueFormatter {
  private static readonly MAX_DISPLAY_LENGTH = 40;

  sanitize(input: string): string {
    const stripped = stripVTControlCharacters(input);
    let output = '';

    for (let i = 0; i < stripped.length; i++) {
      const code = stripped.charCodeAt(i);
      if (code < 0x20 || code === 0x7f || (code >= 0x80 && code <= 0x9f)) {
        output += ' ';
        continue;
      }

      output += stripped[i];
    }

    return output;
  }

  serialize(value: unknown): string {
    if (typeof value === 'object' && value !== null) {
      try {
        const json = JSON.stringify(value);
        if (typeof json === 'string') return json;
      } catch {
        return this.safeStringifyFallback(value);
      }
    }

    return this.safeStringifyFallback(value);
  }

  formatForDisplay(value: unknown): string {
    return this.sanitize(this.serialize(value)).slice(0, TerminalValueFormatter.MAX_DISPLAY_LENGTH);
  }

  private safeStringifyFallback(value: unknown): string {
    try {
      return String(value);
    } catch {
      return Object.prototype.toString.call(value);
    }
  }
}
