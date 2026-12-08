import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { ReferenceLoader } from '../src/loaders/reference-loader';
import { LocaleRegistry } from '../src/registry/locale-registry';
import type { LocaleData } from '../src/types/locale-data.type';

const tempDirs: Array<string> = [];

function createTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spraxium-i18n-test-'));
  tempDirs.push(dir);
  return dir;
}

describe('ReferenceLoader and LocaleRegistry', () => {
  afterEach(() => {
    LocaleRegistry.reset();
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('loads flat files, recursive nested directories, and filenames containing ".json"', () => {
    const root = createTempDir();
    const commandsDir = path.join(root, 'commands');
    fs.mkdirSync(path.join(commandsDir, 'en-US', 'admin'), { recursive: true });

    fs.writeFileSync(
      path.join(commandsDir, 'pt-BR.json'),
      JSON.stringify({ ping: { reply: 'Pong!' } }),
      'utf-8',
    );
    fs.writeFileSync(
      path.join(commandsDir, 'en-US', 'admin', 'ban.json'),
      JSON.stringify({ title: 'Banned' }),
      'utf-8',
    );
    fs.writeFileSync(
      path.join(commandsDir, 'en-US', 'v1.json.extra.json'),
      JSON.stringify({ ok: 'yes' }),
      'utf-8',
    );

    ReferenceLoader.load([{ name: 'commands', path: commandsDir }], root);

    expect(LocaleRegistry.getEntry('pt-BR', 'commands.ping.reply')).toBe('Pong!');
    expect(LocaleRegistry.getEntry('en-US', 'commands.admin.ban.title')).toBe('Banned');
    expect(LocaleRegistry.getEntry('en-US', 'commands.v1.json.extra.ok')).toBe('yes');
  });

  it('follows symlinked JSON files when supported by the OS', () => {
    const root = createTempDir();
    const targetFile = path.join(root, 'shared-en.json');
    const refDir = path.join(root, 'messages');
    fs.mkdirSync(refDir, { recursive: true });
    fs.writeFileSync(targetFile, JSON.stringify({ welcome: 'Welcome' }), 'utf-8');

    const linkPath = path.join(refDir, 'en-US.json');
    let symlinkCreated = false;
    try {
      fs.symlinkSync(targetFile, linkPath);
      symlinkCreated = true;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== 'EPERM' && code !== 'EACCES') throw error;
    }

    if (!symlinkCreated) return;

    ReferenceLoader.load([{ name: 'messages', path: refDir }], root);
    expect(LocaleRegistry.getEntry('en-US', 'messages.welcome')).toBe('Welcome');
  });

  it('throws on conflicting flat file and directory for the same locale', () => {
    const root = createTempDir();
    const refDir = path.join(root, 'commands');
    fs.mkdirSync(path.join(refDir, 'en-US'), { recursive: true });
    fs.writeFileSync(path.join(refDir, 'en-US.json'), JSON.stringify({ a: '1' }), 'utf-8');
    fs.writeFileSync(path.join(refDir, 'en-US', 'general.json'), JSON.stringify({ b: '2' }), 'utf-8');

    expect(() => ReferenceLoader.load([{ name: 'commands', path: refDir }], root)).toThrow(
      /Conflicting locale entries for "en-US"/,
    );
  });

  it('includes file path on invalid JSON and rejects non-object roots', () => {
    const root = createTempDir();
    const brokenDir = path.join(root, 'broken');
    const arrayDir = path.join(root, 'array');
    fs.mkdirSync(brokenDir, { recursive: true });
    fs.mkdirSync(arrayDir, { recursive: true });

    const brokenFile = path.join(brokenDir, 'en-US.json');
    const arrayFile = path.join(arrayDir, 'en-US.json');
    fs.writeFileSync(brokenFile, '{ invalid json', 'utf-8');
    fs.writeFileSync(arrayFile, '["a", "b"]', 'utf-8');

    expect(() => ReferenceLoader.load([{ name: 'broken', path: brokenDir }], root)).toThrow(brokenFile);
    expect(() => ReferenceLoader.load([{ name: 'array', path: arrayDir }], root)).toThrow(
      /must contain a JSON object at its root/,
    );
  });

  it('rejects missing paths and file paths passed as reference directories', () => {
    const root = createTempDir();
    const filePath = path.join(root, 'not-a-dir.json');
    fs.writeFileSync(filePath, '{}', 'utf-8');

    expect(() => ReferenceLoader.load([{ name: 'missing', path: path.join(root, 'nope') }], root)).toThrow(
      /does not exist/,
    );

    expect(() => ReferenceLoader.load([{ name: 'file', path: filePath }], root)).toThrow(
      /is not a directory/,
    );
  });

  it('protects LocaleRegistry against cycles, arrays, and external Map mutation', () => {
    const shared: LocaleData = { leaf: 'value' };
    LocaleRegistry.initialize('en-US', {
      'en-US': {
        first: shared,
        second: shared,
        ignoredArray: ['a', 'b'] as unknown as LocaleData,
      },
    });

    expect(LocaleRegistry.getEntry('en-US', 'first.leaf')).toBe('value');
    expect(LocaleRegistry.getEntry('en-US', 'second.leaf')).toBe('value');
    expect(LocaleRegistry.getEntry('en-US', 'ignoredArray.0')).toBeUndefined();

    const copy = LocaleRegistry.get('en-US');
    copy.set('first.leaf', 'tampered');
    expect(LocaleRegistry.getEntry('en-US', 'first.leaf')).toBe('value');

    const snapshot = LocaleRegistry.getAllFlatMaps();
    snapshot.get('en-US')?.set('first.leaf', 'tampered-again');
    expect(LocaleRegistry.getEntry('en-US', 'first.leaf')).toBe('value');

    const cyclic: LocaleData = {};
    cyclic.self = cyclic;

    expect(() => LocaleRegistry.initialize('en-US', { 'en-US': cyclic })).toThrow(
      /Circular reference detected/,
    );
  });
});
