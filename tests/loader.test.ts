import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { loadEnvironment, parseEnvFileContent } from '../src/index.js';

const TMP = join(process.cwd(), 'tests', 'fixtures', 'tmp-loader');

afterEach(() => {
  rmSync(TMP, { recursive: true, force: true });
});

describe('loader', () => {
  it('parses quoted values and comments', () => {
    const parsed = parseEnvFileContent(`
# comment
FOO=bar
export BAR="b a z"
BAZ='qux' # inline
EMPTY=
`);
    expect(parsed.values.FOO).toBe('bar');
    expect(parsed.values.BAR).toBe('b a z');
    expect(parsed.values.BAZ).toBe('qux');
    expect(parsed.values.EMPTY).toBe('');
  });

  it('detects duplicates', () => {
    const parsed = parseEnvFileContent(`A=1\nA=2\n`);
    expect(parsed.values.A).toBe('2');
    expect(parsed.duplicates).toContain('A');
  });

  it('respects precedence and never overwrites process env', () => {
    mkdirSync(TMP, { recursive: true });
    writeFileSync(join(TMP, '.env'), 'FROM_ENV=base\nSHARED=from-env\n');
    writeFileSync(join(TMP, '.env.development'), 'FROM_DEV=dev\nSHARED=from-dev\n');
    writeFileSync(join(TMP, '.env.development.local'), 'FROM_LOCAL=local\nSHARED=from-local\n');

    const loaded = loadEnvironment({
      cwd: TMP,
      envName: 'development',
      loadFiles: true,
      source: { SHARED: 'from-process', KEEP: '1' },
    });

    expect(loaded.env.KEEP).toBe('1');
    expect(loaded.env.SHARED).toBe('from-process');
    expect(loaded.env.FROM_LOCAL).toBe('local');
    expect(loaded.env.FROM_DEV).toBe('dev');
    expect(loaded.env.FROM_ENV).toBe('base');
  });

  it('skips .env.local in test environment', () => {
    mkdirSync(TMP, { recursive: true });
    writeFileSync(join(TMP, '.env'), 'A=1\n');
    writeFileSync(join(TMP, '.env.local'), 'B=2\n');
    writeFileSync(join(TMP, '.env.test'), 'C=3\n');

    const loaded = loadEnvironment({
      cwd: TMP,
      envName: 'test',
      loadFiles: true,
      source: {},
    });
    expect(loaded.env.A).toBe('1');
    expect(loaded.env.B).toBeUndefined();
    expect(loaded.env.C).toBe('3');
  });
});
