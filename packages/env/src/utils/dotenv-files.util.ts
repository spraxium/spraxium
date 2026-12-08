import path from 'node:path';
import type { EnvFileSystem } from '../interfaces/env-file-system.interface';
import { DotEnvParser } from './dotenv.parser';
import { NodeEnvFileSystem } from './node-env-file-system';

export class DotEnvFileReader {
  private static readonly DOT_ENV_FILES: ReadonlyArray<string> = ['.env.local', '.env'];

  constructor(private readonly fileSystem: EnvFileSystem = new NodeEnvFileSystem()) {}

  resolveActiveFilePath(cwd: string): string | undefined {
    for (const fileName of DotEnvFileReader.DOT_ENV_FILES) {
      const candidate = path.resolve(cwd, fileName);
      if (this.fileSystem.isRegularFile(candidate)) {
        return candidate;
      }
    }

    return undefined;
  }

  readFileVariables(filePath: string): Record<string, string> | undefined {
    if (!this.fileSystem.isRegularFile(filePath)) return undefined;

    try {
      return DotEnvParser.parse(this.fileSystem.readFile(filePath));
    } catch {
      return undefined;
    }
  }

  readActiveVariables(cwd: string): Record<string, string> {
    const activePath = this.resolveActiveFilePath(cwd);
    if (!activePath) return {};

    return this.readFileVariables(activePath) ?? {};
  }
}
