import path from 'node:path';

import type { ExtraPackage, ScaffoldOptions } from '../interfaces';
import type { FileSystem } from './file-system.service';
import type { TemplateService } from './template.service';

export class ScaffoldService {
  constructor(
    private readonly templates: TemplateService,
    private readonly fs: FileSystem,
  ) {}

  async scaffold(options: ScaffoldOptions): Promise<void> {
    await this.templates.download(
      options.dir,
      { name: options.name, description: options.description },
      options.template,
      options.monorepoRoot,
    );

    if (options.template === 'default') {
      await this.fs.writeFile(
        path.join(options.dir, 'spraxium.config.ts'),
        this.renderConfig(options.extras),
      );

      if (options.extras.some((extra) => extra.pkg === '@spraxium/signal')) {
        await this.addSignalEnvironment(options.dir);
      }
    }
  }

  private async addSignalEnvironment(projectRoot: string): Promise<void> {
    const file = path.join(projectRoot, '.env.example');
    const content = await this.fs.readFile(file);

    await this.fs.writeFile(
      file,
      content.trimEnd() +
        '\n\n# Signal transport settings\nSIGNAL_CHANNEL_ID=\nSIGNAL_WEBHOOK_IDS=\nSIGNAL_HMAC_SECRET=\n',
    );
  }

  private renderConfig(extras: ReadonlyArray<ExtraPackage>): string {
    const lines: Array<string> = [
      "import { defineConfig } from '@spraxium/core';",
      '',
      'export default defineConfig((env) => ({',
      '  debug: env.isNeutral,',
      '',
      '  plugins: {',
    ];

    for (const { pkg, pluginOptions } of extras) {
      if (pluginOptions === null) continue;

      const key = JSON.stringify(pkg);

      if (pluginOptions.length === 0) {
        lines.push(`    ${key}: {},`);
        continue;
      }

      lines.push(`    ${key}: {`);
      for (const line of pluginOptions) lines.push(`      ${line}`);
      lines.push('    },');
    }

    lines.push('  },', '}));', '');
    return lines.join('\n');
  }
}
