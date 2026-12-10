import { fileURLToPath } from 'node:url';

export class CallerPathResolver {
  private static readonly SELF_MODULE_PATH = fileURLToPath(import.meta.url);
  private static readonly PAREN_FRAME_PATTERN = /\((.+):\d+:\d+\)\s*$/;
  private static readonly BARE_FRAME_PATTERN = /at (.+):\d+:\d+\s*$/;

  resolve(excludedModulePath: string): string | undefined {
    const stack = new Error().stack;
    if (!stack) return undefined;

    const lines = stack.split('\n');
    for (let i = 1; i < lines.length; i++) {
      const match = this.matchStackFrame(lines[i]);
      if (!match) continue;

      const resolved = this.normalizeStackPath(match[1]);
      if (this.isInternalFrame(resolved, excludedModulePath)) {
        continue;
      }

      return resolved;
    }

    return undefined;
  }

  private matchStackFrame(line: string): RegExpExecArray | null {
    const parenMatch = CallerPathResolver.PAREN_FRAME_PATTERN.exec(line);
    if (parenMatch) return parenMatch;
    return CallerPathResolver.BARE_FRAME_PATTERN.exec(line);
  }

  private normalizeStackPath(raw: string): string {
    if (!raw.startsWith('file://')) return raw;

    try {
      return fileURLToPath(raw);
    } catch {
      return raw;
    }
  }

  private isInternalFrame(resolvedPath: string, excludedModulePath: string): boolean {
    return (
      resolvedPath === CallerPathResolver.SELF_MODULE_PATH ||
      resolvedPath === excludedModulePath ||
      resolvedPath.includes('env-schema.decorator') ||
      resolvedPath.includes('caller-path.resolver') ||
      resolvedPath.includes('node_modules')
    );
  }
}
