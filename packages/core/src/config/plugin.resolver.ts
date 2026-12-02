import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { logger } from '@spraxium/logger';
import { resolve } from 'import-meta-resolve';

import type { PluginDefinition } from './interfaces/plugin-definition.interface';
import type { ResolvedPlugin } from './interfaces/resolved-plugin.interface';
import { PluginOptionsResolver } from './plugin-options.resolver';
import { PluginSchemaType } from './plugin-schema-type.enum';

const PACKAGE_ID = /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/;

export class PluginResolver {
  private readonly log = logger.child('PluginResolver');
  private readonly optionsResolver = new PluginOptionsResolver();

  /** Loads only packages explicitly configured by the consuming application. */
  async resolve(plugins: unknown, projectRoot = process.cwd()): Promise<ReadonlyArray<ResolvedPlugin>> {
    if (plugins === undefined) return [];

    if (!PluginOptionsResolver.isRecord(plugins)) {
      this.fail('Expected plugins to be an object keyed by package name.');
    }

    const parent = pathToFileURL(join(projectRoot, 'spraxium.config.ts')).href;
    const definitions = new Map<string, PluginDefinition>();
    const ids = new Map<string, string>();

    for (const packageName of Object.keys(plugins)) {
      if (!PACKAGE_ID.test(packageName)) this.fail(`Invalid plugin package name "${packageName}".`);

      const definition = await this.loadDefinition(packageName, parent);

      const previous = ids.get(definition.id);
      if (previous)
        this.fail(`Duplicate plugin ID "${definition.id}" in "${previous}" and "${packageName}".`);

      ids.set(definition.id, packageName);
      definitions.set(packageName, definition);
    }

    const resolved: Array<ResolvedPlugin> = [];
    const tokens = new Set<symbol>();

    for (const [packageName, definition] of definitions) {
      if (definition.id !== packageName) {
        this.fail(
          `Plugin "${packageName}" declares ID "${definition.id}". Use the package name as the plugin ID.`,
        );
      }

      if (tokens.has(definition.configToken))
        this.fail(`Plugin "${packageName}" reuses another plugin's configuration token.`);

      tokens.add(definition.configToken);

      try {
        const options = this.optionsResolver.resolve(definition, plugins[packageName]);
        resolved.push({ definition, options });
      } catch (error) {
        this.fail(
          `Invalid options for "${packageName}": ${error instanceof Error ? error.message : 'validation failed'}`,
          error,
        );
      }
    }

    return resolved;
  }

  private async loadDefinition(packageName: string, parent: string): Promise<PluginDefinition> {
    let definition: unknown;

    try {
      const entry = resolve(`${packageName}/spraxium-plugin`, parent);
      definition = (await import(entry)).default;
    } catch (error) {
      this.fail(
        `Could not load "${packageName}/spraxium-plugin". Install a compatible plugin in this project.`,
        error,
      );
    }

    if (!this.isDefinition(definition)) {
      this.fail(
        `"${packageName}/spraxium-plugin" must export a Spraxium plugin definition as its default export.`,
      );
    }

    return definition;
  }

  private isDefinition(value: unknown): value is PluginDefinition {
    return (
      PluginOptionsResolver.isRecord(value) &&
      value.apiVersion === 1 &&
      typeof value.id === 'string' &&
      PACKAGE_ID.test(value.id) &&
      typeof value.module === 'function' &&
      typeof value.configToken === 'symbol' &&
      PluginOptionsResolver.isRecord(value.schema) &&
      value.schema.type === PluginSchemaType.Object &&
      (value.defaults === undefined || PluginOptionsResolver.isRecord(value.defaults)) &&
      (value.onShardingManager === undefined || typeof value.onShardingManager === 'function')
    );
  }

  private fail(message: string, cause?: unknown): never {
    this.log.error(message);
    throw new Error(message, { cause });
  }
}
