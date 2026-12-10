export class DotEnvParser {
  private static readonly FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
  private static readonly EXPORT_PREFIX = /^export\s+/;
  private static readonly INLINE_COMMENT = /[ \t]#/;

  /**
   * Parses raw `.env` text into a plain object of environment variable bindings.
   * Supports UTF-8 BOM, CRLF endings, optional `export` prefixes, quoted multiline values,
   * double-quoted escape sequences, and trailing comments preceded by whitespace.
   */
  static parse(content: string): Record<string, string> {
    const result: Record<string, string> = {};
    const withoutBom = content.startsWith('\uFEFF') ? content.slice(1) : content;
    const normalized = withoutBom.replace(/\r\n?/g, '\n');
    const lines = normalized.split('\n');

    for (let index = 0; index < lines.length; index++) {
      const trimmedStart = lines[index].trimStart();
      if (!trimmedStart || trimmedStart.startsWith('#')) continue;

      const withoutExport = trimmedStart.replace(DotEnvParser.EXPORT_PREFIX, '');
      const eqIdx = withoutExport.indexOf('=');
      if (eqIdx < 1) continue;

      const key = withoutExport.slice(0, eqIdx).trim();
      if (!key || DotEnvParser.FORBIDDEN_KEYS.has(key) || /\s/.test(key)) continue;

      const rawValue = withoutExport.slice(eqIdx + 1).trimStart();
      const parsed = DotEnvParser.parseValue(rawValue, lines, index);

      result[key] = parsed.value;
      index = parsed.nextIndex;
    }

    return result;
  }

  private static parseValue(
    rawValue: string,
    lines: ReadonlyArray<string>,
    startIndex: number,
  ): { value: string; nextIndex: number } {
    if (rawValue.startsWith('"') || rawValue.startsWith("'")) {
      const quoted = DotEnvParser.parseQuotedValue(rawValue, lines, startIndex);
      if (quoted !== null) return quoted;
    }

    return {
      value: DotEnvParser.parseUnquotedValue(rawValue),
      nextIndex: startIndex,
    };
  }

  private static parseQuotedValue(
    rawValue: string,
    lines: ReadonlyArray<string>,
    startIndex: number,
  ): { value: string; nextIndex: number } | null {
    const quote = rawValue[0];
    const allowEscapes = quote === '"';
    let buffer = rawValue.slice(1);
    let currentIndex = startIndex;

    while (currentIndex < lines.length) {
      const closeIndex = DotEnvParser.findClosingQuote(buffer, quote, allowEscapes);

      if (closeIndex !== -1) {
        const trailing = buffer.slice(closeIndex + 1).trim();
        if (trailing !== '' && !trailing.startsWith('#')) {
          return null;
        }

        const inner = buffer.slice(0, closeIndex);
        return {
          value: allowEscapes ? DotEnvParser.unescapeDoubleQuoted(inner) : inner,
          nextIndex: currentIndex,
        };
      }

      currentIndex += 1;
      if (currentIndex < lines.length) {
        buffer += `\n${lines[currentIndex]}`;
      }
    }

    return null;
  }

  private static findClosingQuote(input: string, quote: string, allowEscapes: boolean): number {
    for (let i = 0; i < input.length; i++) {
      if (allowEscapes && input[i] === '\\') {
        i += 1;
        continue;
      }

      if (input[i] === quote) {
        return i;
      }
    }

    return -1;
  }

  private static unescapeDoubleQuoted(value: string): string {
    let output = '';

    for (let i = 0; i < value.length; i++) {
      const current = value[i];
      if (current !== '\\' || i + 1 >= value.length) {
        output += current;
        continue;
      }

      const next = value[i + 1];
      switch (next) {
        case 'n':
          output += '\n';
          i += 1;
          break;
        case 'r':
          output += '\r';
          i += 1;
          break;
        case 't':
          output += '\t';
          i += 1;
          break;
        case '"':
          output += '"';
          i += 1;
          break;
        case '\\':
          output += '\\';
          i += 1;
          break;
        default:
          output += current;
          break;
      }
    }

    return output;
  }

  private static parseUnquotedValue(rawValue: string): string {
    const trimmed = rawValue.trim();
    if (!trimmed || trimmed.startsWith('#')) return '';

    const commentMatch = DotEnvParser.INLINE_COMMENT.exec(trimmed);
    if (commentMatch) {
      return trimmed.slice(0, commentMatch.index).trimEnd();
    }

    return trimmed;
  }
}
