import { mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkConsistency, defineConfig, env, generateExample } from '../src/index.js';

const TMP = join(process.cwd(), 'tests', 'fixtures', 'tmp-gen');

afterEach(() => {
  rmSync(TMP, { recursive: true, force: true });
});

describe('generateExample & checkConsistency', () => {
  it('generates .env.example without secrets', () => {
    mkdirSync(TMP, { recursive: true });
    const schema = {
      DATABASE_URL: env.string({
        required: true,
        sensitive: true,
        description: 'DB url',
      }),
      PORT: env.port({ default: 3000 }),
      NODE_ENV: env.enum(['development', 'production'], { default: 'development' }),
    };

    const result = generateExample(schema, {
      cwd: TMP,
      output: '.env.example',
      force: true,
    });
    expect(result.written).toBe(true);
    const content = readFileSync(result.path, 'utf8');
    expect(content).toContain('PORT=3000');
    expect(content).toContain('DATABASE_URL=');
    expect(content).not.toContain('postgres://');
    expect(content).toContain('Do not commit real secrets');
  });

  it('supports dry-run and overwrite protection', () => {
    mkdirSync(TMP, { recursive: true });
    writeFileSync(join(TMP, '.env.example'), 'OLD=1\n');
    const schema = { PORT: env.port({ default: 1 }) };

    expect(() => generateExample(schema, { cwd: TMP })).toThrow(/already exists/);
    const dry = generateExample(schema, { cwd: TMP, dryRun: true });
    expect(dry.written).toBe(false);
    expect(readFileSync(join(TMP, '.env.example'), 'utf8')).toBe('OLD=1\n');
  });

  it('checks missing required and unused vars', () => {
    mkdirSync(TMP, { recursive: true });
    writeFileSync(join(TMP, '.env'), 'EXTRA=1\nPORT=\n');
    writeFileSync(join(TMP, '.env.example'), 'PORT=3000\nEXTRA=1\n');

    const config = defineConfig({
      schema: {
        PORT: env.port({ required: true }),
        SECRET_KEY: env.string({ required: true, sensitive: true }),
      },
    });

    const result = checkConsistency(config.schema, { cwd: TMP });
    expect(result.ok).toBe(false);
    expect(result.issues.some((i) => i.path === 'SECRET_KEY' && i.code === 'missing')).toBe(
      true,
    );
    expect(result.issues.some((i) => i.path === 'PORT' && i.code === 'empty')).toBe(true);
    expect(result.warnings.some((i) => i.path === 'EXTRA')).toBe(true);
  });
});
