import fs from 'node:fs';
import path from 'node:path';
import type { I18nReference } from '../interfaces/i18n-config.interface';
import { LocaleRegistry } from '../registry/locale-registry';
import type { LocaleData } from '../types/locale-data.type';

const JSON_EXTENSION = '.json';

type EntryKind = 'file' | 'directory' | 'other';

/**
 * Loads JSON locale files from reference directories.
 *
 * Supports two structures per reference:
 *
 * Flat files:
 *   locales/commands/en-US.json
 *   locales/commands/pt-BR.json
 *
 * Nested directories (including recursive subdirectories):
 *   locales/commands/en-US/general.json
 *   locales/commands/en-US/admin/ban.json
 */
export class ReferenceLoader {
  /** Loads every configured reference directory and registers it into `LocaleRegistry`. */
  static load(references: ReadonlyArray<I18nReference>, basePath: string): void {
    for (const ref of references) {
      const refPath = path.resolve(basePath, ref.path);

      if (!fs.existsSync(refPath)) {
        throw new Error(`[spraxium/i18n] Reference "${ref.name}" path does not exist: ${refPath}`);
      }

      if (!fs.statSync(refPath).isDirectory()) {
        throw new Error(`[spraxium/i18n] Reference "${ref.name}" path is not a directory: ${refPath}`);
      }

      const locales = ReferenceLoader.readReference(refPath);
      LocaleRegistry.registerReference(ref.name, locales);
    }
  }

  private static readReference(dirPath: string): Record<string, LocaleData> {
    const locales = Object.create(null) as Record<string, LocaleData>;
    const seen = new Map<string, 'file' | 'directory'>();
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });

    for (const entry of entries) {
      const entryPath = path.join(dirPath, entry.name);
      const kind = ReferenceLoader.classifyEntry(entryPath, entry);

      if (kind === 'file' && entry.name.endsWith(JSON_EXTENSION)) {
        const locale = ReferenceLoader.stripJsonExtension(entry.name);
        ReferenceLoader.assertNoConflict(seen, locale, 'file', dirPath);
        locales[locale] = ReferenceLoader.readJsonFile(entryPath);
      } else if (kind === 'directory') {
        const locale = entry.name;
        ReferenceLoader.assertNoConflict(seen, locale, 'directory', dirPath);
        locales[locale] = ReferenceLoader.readLocaleDir(entryPath, new Set());
      }
    }

    return locales;
  }

  private static readLocaleDir(dirPath: string, visitedDirs: Set<string>): LocaleData {
    const realDir = ReferenceLoader.resolveRealPath(dirPath);
    if (visitedDirs.has(realDir)) {
      throw new Error(`[spraxium/i18n] Circular symlink detected while reading locale directory: ${dirPath}`);
    }

    visitedDirs.add(realDir);

    try {
      const merged = Object.create(null) as LocaleData;
      const seen = new Map<string, 'file' | 'directory'>();
      const entries = fs.readdirSync(dirPath, { withFileTypes: true });

      for (const entry of entries) {
        const entryPath = path.join(dirPath, entry.name);
        const kind = ReferenceLoader.classifyEntry(entryPath, entry);

        if (kind === 'file' && entry.name.endsWith(JSON_EXTENSION)) {
          const namespace = ReferenceLoader.stripJsonExtension(entry.name);
          ReferenceLoader.assertNoConflict(seen, namespace, 'file', dirPath);
          merged[namespace] = ReferenceLoader.readJsonFile(entryPath);
        } else if (kind === 'directory') {
          const namespace = entry.name;
          ReferenceLoader.assertNoConflict(seen, namespace, 'directory', dirPath);
          merged[namespace] = ReferenceLoader.readLocaleDir(entryPath, visitedDirs);
        }
      }

      return merged;
    } finally {
      visitedDirs.delete(realDir);
    }
  }

  private static readJsonFile(filePath: string): LocaleData {
    const raw = fs.readFileSync(filePath, 'utf-8');
    let parsed: unknown;

    try {
      parsed = JSON.parse(raw);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      throw new Error(`[spraxium/i18n] Failed to parse translation file "${filePath}": ${detail}`, {
        cause: error,
      });
    }

    if (!ReferenceLoader.isPlainObject(parsed)) {
      throw new Error(
        `[spraxium/i18n] Translation file "${filePath}" must contain a JSON object at its root.`,
      );
    }

    return parsed as LocaleData;
  }

  private static classifyEntry(entryPath: string, entry: fs.Dirent): EntryKind {
    if (entry.isFile()) return 'file';
    if (entry.isDirectory()) return 'directory';

    if (entry.isSymbolicLink()) {
      let stat: fs.Stats;
      try {
        stat = fs.statSync(entryPath);
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        throw new Error(`[spraxium/i18n] Failed to resolve symbolic link "${entryPath}": ${detail}`, {
          cause: error,
        });
      }

      if (stat.isFile()) return 'file';
      if (stat.isDirectory()) return 'directory';
    }

    return 'other';
  }

  private static stripJsonExtension(fileName: string): string {
    return fileName.slice(0, -JSON_EXTENSION.length);
  }

  private static assertNoConflict(
    seen: Map<string, 'file' | 'directory'>,
    name: string,
    kind: 'file' | 'directory',
    dirPath: string,
  ): void {
    const existing = seen.get(name);
    if (existing !== undefined) {
      throw new Error(
        `[spraxium/i18n] Conflicting locale entries for "${name}" in "${dirPath}": both a ${existing} and a ${kind} exist.`,
      );
    }
    seen.set(name, kind);
  }

  private static resolveRealPath(targetPath: string): string {
    try {
      return fs.realpathSync(targetPath);
    } catch {
      return path.resolve(targetPath);
    }
  }

  private static isPlainObject(value: unknown): value is Record<string, unknown> {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;

    const proto: unknown = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
  }
}
