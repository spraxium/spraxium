import fs from 'node:fs';
import type { EnvFileSystem } from '../interfaces/env-file-system.interface';

export class NodeEnvFileSystem implements EnvFileSystem {
  isRegularFile(filePath: string): boolean {
    try {
      return fs.statSync(filePath).isFile();
    } catch {
      return false;
    }
  }

  readFile(filePath: string): string {
    return fs.readFileSync(filePath, 'utf-8');
  }
}
