import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

import type { PackagePluginManifest } from '../../packages/core/src/config/interfaces/package-plugin-manifest.interface.ts';
import type { PluginDefinition } from '../../packages/core/src/config/interfaces/plugin-definition.interface.ts';
import type { PluginPackage } from './interfaces/plugin-package.interface.ts';

export class PluginManifestWriter {
  async write(directory: string, corePackage: string, outDir = 'dist'): Promise<PackagePluginManifest> {
    const metadata: PluginPackage = JSON.parse(await readFile(resolve(directory, 'package.json'), 'utf8'));
    if (!metadata.name || !metadata.version) throw new Error('A plugin package needs a name and version.');

    const entry = this.buildPath(
      directory,
      outDir,
      this.exportPath(directory, metadata, './spraxium-plugin'),
    );
    const output = this.buildPath(
      directory,
      outDir,
      this.exportPath(directory, metadata, './spraxium.plugin.json', './dist/spraxium.plugin.json'),
    );
    const { default: definition }: { default?: Pick<PluginDefinition, 'id' | 'manifest'> } = await import(
      pathToFileURL(entry).href
    );
    if (definition?.id !== metadata.name || definition.manifest?.id !== metadata.name) {
      throw new Error(
        `The plugin and its manifest must use the package name "${metadata.name}" as their ID.`,
      );
    }

    const manifest: PackagePluginManifest = {
      ...definition.manifest,
      version: metadata.version,
      description: metadata.description,
      compatibility: await this.compatibility(metadata, corePackage),
    };

    await mkdir(dirname(output), { recursive: true });
    const temporary = `${output}.${randomUUID()}.tmp`;
    try {
      await writeFile(temporary, `${JSON.stringify(manifest, null, 2)}\n`);
      await rename(temporary, output);
    } finally {
      await rm(temporary, { force: true });
    }

    return manifest;
  }

  private exportPath(directory: string, metadata: PluginPackage, field: string, fallback?: string): string {
    const target = metadata.exports?.[field];
    const entry = this.exportTarget(target === undefined ? fallback : target);
    if (!entry?.startsWith('./')) throw new Error(`Export ${field} with a package-relative path.`);

    const absolute = resolve(directory, entry);
    const fromPackage = relative(directory, absolute);
    if (!this.isFileInside(fromPackage)) {
      throw new Error(`Export ${field} must point to a file inside the package.`);
    }

    return absolute;
  }

  private buildPath(directory: string, outDir: string, exportedPath: string): string {
    const fromDist = relative(resolve(directory, 'dist'), exportedPath);
    return this.isFileInside(fromDist) ? resolve(directory, outDir, fromDist) : exportedPath;
  }

  private isFileInside(path: string): boolean {
    return Boolean(path) && path !== '..' && !path.startsWith(`..${sep}`) && !isAbsolute(path);
  }

  private exportTarget(value: unknown): string | undefined {
    if (typeof value === 'string') return value;
    if (!value || typeof value !== 'object') return undefined;

    if ('import' in value && typeof value.import === 'string') return value.import;
    if ('default' in value && typeof value.default === 'string') return value.default;

    return undefined;
  }

  private async compatibility(metadata: PluginPackage, corePackage: string): Promise<string | undefined> {
    const core = '@spraxium/core';
    const dependency = metadata.peerDependencies?.[core] ?? metadata.dependencies?.[core];
    if (!dependency?.startsWith('workspace:')) return dependency;

    const range = dependency.slice('workspace:'.length);
    if (range !== '*' && range !== '^' && range !== '~') return range;

    const { version }: Pick<PluginPackage, 'version'> = JSON.parse(await readFile(corePackage, 'utf8'));
    if (!version) throw new Error('The Core package needs a version to resolve the workspace dependency.');

    return range === '*' ? version : range + version;
  }
}
