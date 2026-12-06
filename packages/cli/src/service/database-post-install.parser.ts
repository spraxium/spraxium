import { parse } from 'shell-quote';

const packageManagers = new Set(['npm', 'npx', 'pnpm', 'pnpx', 'yarn', 'bun']);

export class DatabasePostInstallParser {
  parse(command: string): { bin: string; args: Array<string> } | undefined {
    const parts: Array<string> = [];
    for (const entry of parse(command)) {
      if (typeof entry !== 'string') return undefined;
      parts.push(entry);
    }

    const [bin, ...args] = parts;
    if (!bin || !packageManagers.has(bin)) return undefined;

    return { bin, args };
  }
}
