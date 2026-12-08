import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

import type { PackagePluginManifest } from '../../packages/core/src/config/interfaces/package-plugin-manifest.interface.ts';
import type { PluginDefinition } from '../../packages/core/src/config/interfaces/plugin-definition.interface.ts';
import type { PluginPackage } from './interfaces/plugin-package.interface.ts';

const CORE_PACKAGE_NAME = '@spraxium/core';
const PLUGIN_EXPORT_KEY = './spraxium-plugin';
const MANIFEST_EXPORT_KEY = './spraxium.plugin.json';
const DEFAULT_MANIFEST_EXPORT = './dist/spraxium.plugin.json';
const WORKSPACE_PREFIX = 'workspace:';
const WORKSPACE_SHORTHAND_RANGES = new Set(['*', '^', '~']);

interface PluginEntryModule {
  readonly default?: Pick<PluginDefinition, 'id' | 'manifest'>;
}

export class PluginManifestWriter {
  /** Reads a built plugin package and writes its validated `spraxium.plugin.json` manifest. */
  async write(directory: string, corePackage: string, outDir = 'dist'): Promise<PackagePluginManifest> {
    const metadata = await this.readPackageMetadata(directory);

    const entryPath = this.resolveBuildPath(
      directory,
      outDir,
      this.resolveExportPath(directory, metadata, PLUGIN_EXPORT_KEY),
    );

    const outputPath = this.resolveBuildPath(
      directory,
      outDir,
      this.resolveExportPath(directory, metadata, MANIFEST_EXPORT_KEY, DEFAULT_MANIFEST_EXPORT),
    );

    const definition = await this.loadPluginDefinition(entryPath, metadata.name);
    const compatibility = await this.resolveCompatibility(metadata, corePackage);

    const manifest: PackagePluginManifest = {
      ...definition.manifest,
      version: metadata.version,
      description: metadata.description,
      compatibility,
    };

    await this.writeJsonAtomically(outputPath, manifest);

    return manifest;
  }

  private async readPackageMetadata(directory: string): Promise<PluginPackage> {
    const raw = await readFile(resolve(directory, 'package.json'), 'utf8');
    const metadata = JSON.parse(raw) as PluginPackage;

    if (!metadata.name || !metadata.version) {
      throw new Error('A plugin package needs a name and version.');
    }

    return metadata;
  }

  private async loadPluginDefinition(
    entryPath: string,
    packageName: string,
  ): Promise<Pick<PluginDefinition, 'id' | 'manifest'>> {
    const pluginModule = (await import(pathToFileURL(entryPath).href)) as PluginEntryModule;
    const definition = pluginModule.default;

    if (!definition || definition.id !== packageName || definition.manifest?.id !== packageName) {
      throw new Error(`The plugin and its manifest must use the package name "${packageName}" as their ID.`);
    }

    return definition;
  }

  private resolveExportPath(
    directory: string,
    metadata: PluginPackage,
    field: string,
    fallback?: string,
  ): string {
    const target = metadata.exports?.[field];
    const entry = this.extractExportTarget(target === undefined ? fallback : target);

    if (!entry?.startsWith('./')) {
      throw new Error(`Export ${field} with a package-relative path.`);
    }

    const absolutePath = resolve(directory, entry);
    const relativePath = relative(directory, absolutePath);

    if (!this.isInsideDirectory(relativePath)) {
      throw new Error(`Export ${field} must point to a file inside the package.`);
    }

    return absolutePath;
  }

  private resolveBuildPath(directory: string, outDir: string, exportedPath: string): string {
    const relativeToDist = relative(resolve(directory, 'dist'), exportedPath);

    if (this.isInsideDirectory(relativeToDist)) {
      return resolve(directory, outDir, relativeToDist);
    }

    return exportedPath;
  }

  private isInsideDirectory(relativePath: string): boolean {
    return (
      Boolean(relativePath) &&
      relativePath !== '..' &&
      !relativePath.startsWith(`..${sep}`) &&
      !isAbsolute(relativePath)
    );
  }

  private extractExportTarget(value: unknown): string | undefined {
    if (typeof value === 'string') return value;
    if (!value || typeof value !== 'object') return undefined;

    if ('import' in value && typeof value.import === 'string') return value.import;
    if ('default' in value && typeof value.default === 'string') return value.default;

    return undefined;
  }

  private async resolveCompatibility(
    metadata: PluginPackage,
    corePackage: string,
  ): Promise<string | undefined> {
    const dependency =
      metadata.peerDependencies?.[CORE_PACKAGE_NAME] ?? metadata.dependencies?.[CORE_PACKAGE_NAME];

    if (!dependency?.startsWith(WORKSPACE_PREFIX)) {
      return dependency;
    }

    const range = dependency.slice(WORKSPACE_PREFIX.length);

    if (!WORKSPACE_SHORTHAND_RANGES.has(range)) {
      return range;
    }

    const raw = await readFile(corePackage, 'utf8');
    const { version } = JSON.parse(raw) as Pick<PluginPackage, 'version'>;

    if (!version) {
      throw new Error('The Core package needs a version to resolve the workspace dependency.');
    }

    return range === '*' ? version : `${range}${version}`;
  }

  private async writeJsonAtomically(outputPath: string, data: PackagePluginManifest): Promise<void> {
    await mkdir(dirname(outputPath), { recursive: true });

    const temporaryPath = `${outputPath}.${randomUUID()}.tmp`;

    try {
      await writeFile(temporaryPath, `${JSON.stringify(data, null, 2)}\n`);
      await rename(temporaryPath, outputPath);
    } finally {
      await rm(temporaryPath, { force: true });
    }
  }
}
