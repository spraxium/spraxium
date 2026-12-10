import { describe, expect, it } from 'vitest';

import { DatabasePostInstallParser } from '../src/service/database-post-install.parser';

describe('database post-install parser', () => {
  const parser = new DatabasePostInstallParser();

  it('preserves quoted arguments for an allowed launcher', () => {
    expect(parser.parse('npx prisma db execute --file "migrations/init script.sql"')).toEqual({
      bin: 'npx',
      args: ['prisma', 'db', 'execute', '--file', 'migrations/init script.sql'],
    });
  });

  it.each(['', 'node script.js', 'npx prisma generate && npm test'])('rejects %j', (command) => {
    expect(parser.parse(command)).toBeUndefined();
  });
});
