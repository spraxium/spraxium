import { describe, expect, it } from 'vitest';
import { DotEnvParser } from '../src/utils/dotenv.parser';

describe('DotEnvParser.parse — basic values', () => {
  it('parses a simple key=value pair', () => {
    expect(DotEnvParser.parse('PORT=3000')).toEqual({ PORT: '3000' });
  });

  it('parses multiple lines', () => {
    const input = 'HOST=localhost\nPORT=3000\nDEBUG=true';
    expect(DotEnvParser.parse(input)).toEqual({ HOST: 'localhost', PORT: '3000', DEBUG: 'true' });
  });

  it('handles Windows CRLF line endings and leading UTF-8 BOM', () => {
    const input = '\uFEFFHOST=localhost\r\nPORT=3000\r\n';
    expect(DotEnvParser.parse(input)).toEqual({ HOST: 'localhost', PORT: '3000' });
  });

  it('trims whitespace around the key', () => {
    expect(DotEnvParser.parse('  KEY  =value')).toEqual({ KEY: 'value' });
  });

  it('supports optional export prefix', () => {
    expect(DotEnvParser.parse('export PORT=3000\nexport   HOST=localhost')).toEqual({
      PORT: '3000',
      HOST: 'localhost',
    });
  });

  it('trims whitespace around the value', () => {
    expect(DotEnvParser.parse('KEY=  value  ')).toEqual({ KEY: 'value' });
  });

  it('allows empty string values', () => {
    expect(DotEnvParser.parse('EMPTY=')).toEqual({ EMPTY: '' });
  });

  it('allows values containing equals signs', () => {
    expect(DotEnvParser.parse('URL=postgres://user:pass@host/db?sslmode=require')).toEqual({
      URL: 'postgres://user:pass@host/db?sslmode=require',
    });
  });
});

describe('DotEnvParser.parse — quoted values', () => {
  it('strips double quotes from a value', () => {
    expect(DotEnvParser.parse('MSG="hello world"')).toEqual({ MSG: 'hello world' });
  });

  it('strips single quotes from a value', () => {
    expect(DotEnvParser.parse("MSG='hello world'")).toEqual({ MSG: 'hello world' });
  });

  it('does not strip mismatched quotes', () => {
    expect(DotEnvParser.parse('MSG="hello\'')).toEqual({ MSG: '"hello\'' });
  });

  it('does not corrupt a single stray quote character into an empty string', () => {
    expect(DotEnvParser.parse('A="\nB=\'')).toEqual({ A: '"', B: "'" });
  });

  it('preserves content inside quotes (including spaces)', () => {
    expect(DotEnvParser.parse('SECRET="  spaces  "')).toEqual({ SECRET: '  spaces  ' });
  });

  it('strips inline comments that follow a closing quote', () => {
    expect(DotEnvParser.parse('KEY="hello" # trailing comment')).toEqual({ KEY: 'hello' });
    expect(DotEnvParser.parse("KEY='hello' # trailing comment")).toEqual({ KEY: 'hello' });
  });

  it('does not strip quotes when multiple quoted segments appear in one value', () => {
    expect(DotEnvParser.parse('EXPR="a" + "b"')).toEqual({ EXPR: '"a" + "b"' });
  });

  it('unescapes common escape sequences in double-quoted values only', () => {
    expect(DotEnvParser.parse('JSON="{\\"a\\":1}"')).toEqual({ JSON: '{"a":1}' });
    expect(DotEnvParser.parse('MULTI="line1\\nline2\\t\\\\end"')).toEqual({
      MULTI: 'line1\nline2\t\\end',
    });
    expect(DotEnvParser.parse("LITERAL='line1\\nline2'")).toEqual({ LITERAL: 'line1\\nline2' });
  });

  it('supports multiline quoted values', () => {
    const input = 'PEM="line1\nline2\nline3"\nNEXT=ok';
    expect(DotEnvParser.parse(input)).toEqual({
      PEM: 'line1\nline2\nline3',
      NEXT: 'ok',
    });
  });
});

describe('DotEnvParser.parse — comments', () => {
  it('ignores full-line comments starting with #', () => {
    const input = '# This is a comment\nKEY=value';
    expect(DotEnvParser.parse(input)).toEqual({ KEY: 'value' });
  });

  it('strips inline trailing comments from unquoted values (space or tab)', () => {
    expect(DotEnvParser.parse('KEY=value # inline comment')).toEqual({ KEY: 'value' });
    expect(DotEnvParser.parse('KEY=value\t# tab comment')).toEqual({ KEY: 'value' });
    expect(DotEnvParser.parse('KEY=# comment only')).toEqual({ KEY: '' });
  });

  it('does NOT strip inline comments from quoted values', () => {
    expect(DotEnvParser.parse('KEY="value # not a comment"')).toEqual({ KEY: 'value # not a comment' });
  });

  it('preserves unquoted # fragments when not preceded by whitespace', () => {
    expect(DotEnvParser.parse('URL=https://example.com/docs#section')).toEqual({
      URL: 'https://example.com/docs#section',
    });
  });
});

describe('DotEnvParser.parse — ignored lines & safety', () => {
  it('skips empty lines', () => {
    expect(DotEnvParser.parse('\n\nKEY=value\n\n')).toEqual({ KEY: 'value' });
  });

  it('skips lines without an equals sign', () => {
    expect(DotEnvParser.parse('INVALID_LINE\nKEY=value')).toEqual({ KEY: 'value' });
  });

  it('skips lines where the key is empty (= at position 0)', () => {
    expect(DotEnvParser.parse('=nokey\nKEY=value')).toEqual({ KEY: 'value' });
  });

  it('ignores forbidden prototype keys and keys containing spaces', () => {
    const input = '__proto__=polluted\nconstructor=bad\nprototype=bad\nBAD KEY=1\nGOOD=ok';
    const parsed = DotEnvParser.parse(input);
    expect(parsed).toEqual({ GOOD: 'ok' });
    expect(Object.hasOwn(parsed, '__proto__')).toBe(false);
  });

  it('returns an empty object for blank input', () => {
    expect(DotEnvParser.parse('')).toEqual({});
  });

  it('returns an empty object for only whitespace/comments', () => {
    expect(DotEnvParser.parse('# comment\n   \n')).toEqual({});
  });
});
