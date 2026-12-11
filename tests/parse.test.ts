import { describe, expect, it } from 'vitest';
import { defineConfig, env, EnvGuardError } from '../src/index.js';

describe('defineConfig.parse', () => {
  it('infers and coerces core types', () => {
    const config = defineConfig({
      schema: {
        NODE_ENV: env.enum(['development', 'test', 'staging', 'production'], {
          default: 'development',
        }),
        PORT: env.port({ default: 3000 }),
        DATABASE_URL: env.string({ required: true, sensitive: true }),
        JWT_SECRET: env.string({ required: true, minLength: 32, sensitive: true }),
        DEBUG: env.boolean({ default: false }),
        REDIS_URL: env.url({ optional: true }),
        API_TIMEOUT: env.duration({ default: 30_000 }),
      },
    });

    const result = config.parse({
      source: {
        DATABASE_URL: 'postgres://local/db',
        JWT_SECRET: 'x'.repeat(32),
        DEBUG: 'true',
        REDIS_URL: 'https://redis.example.com',
      },
    });

    expect(result.PORT).toBe(3000);
    expect(result.DEBUG).toBe(true);
    expect(result.DATABASE_URL).toBe('postgres://local/db');
    expect(result.NODE_ENV).toBe('development');
    expect(result.API_TIMEOUT).toBe(30_000);
    expect(result.REDIS_URL).toBe('https://redis.example.com');
    expect(Object.isFrozen(result)).toBe(true);
  });

  it('collects multiple validation errors', () => {
    const config = defineConfig({
      schema: {
        A: env.string({ required: true }),
        B: env.number({ required: true }),
        C: env.boolean({ required: true }),
      },
    });

    const result = config.safeParse({ source: { B: 'nope', C: 'maybe' } });
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error).toBeInstanceOf(EnvGuardError);
    expect(result.error.issues.length).toBeGreaterThanOrEqual(3);
  });

  it('treats empty string as missing when emptyStringAsUndefined', () => {
    const config = defineConfig({
      schema: {
        PORT: env.port({ default: 3000 }),
      },
      emptyStringAsUndefined: true,
    });
    const result = config.parse({ source: { PORT: '' } });
    expect(result.PORT).toBe(3000);
  });

  it('distinguishes missing vs empty when emptyStringAsUndefined is false', () => {
    const config = defineConfig({
      schema: {
        NAME: env.string({ required: true }),
      },
      emptyStringAsUndefined: false,
    });
    const empty = config.safeParse({ source: { NAME: '' } });
    expect(empty.success).toBe(true);
    if (empty.success) expect(empty.data.NAME).toBe('');

    const missing = config.safeParse({ source: {} });
    expect(missing.success).toBe(false);
  });

  it('never exposes sensitive values in errors', () => {
    const config = defineConfig({
      schema: {
        JWT_SECRET: env.string({ required: true, minLength: 32, sensitive: true }),
      },
    });
    const result = config.safeParse({ source: { JWT_SECRET: 'short' } });
    expect(result.success).toBe(false);
    if (result.success) return;
    const json = JSON.stringify(result.error.toJSON());
    expect(json).not.toContain('short');
    expect(result.error.message).not.toContain('short');
  });

  it('supports custom validators and transforms', () => {
    const config = defineConfig({
      schema: {
        CODE: env.string({
          transform: (v: string) => v.toUpperCase(),
          validate: (v: string) => v.startsWith('AB') || 'Must start with AB',
        }),
      },
    });
    expect(config.parse({ source: { CODE: 'ab12' } }).CODE).toBe('AB12');
    const bad = config.safeParse({ source: { CODE: 'zz' } });
    expect(bad.success).toBe(false);
  });

  it('parses json safely and rejects prototype pollution keys', () => {
    const config = defineConfig({
      schema: {
        META: env.json<{ a: number }>(),
      },
    });
    expect(config.parse({ source: { META: '{"a":1}' } }).META).toEqual({ a: 1 });
    const bad = config.safeParse({
      source: { META: '{"__proto__":{"polluted":true}}' },
    });
    expect(bad.success).toBe(false);
  });

  it('parses arrays, email, hostname, integer, duration strings', () => {
    const config = defineConfig({
      schema: {
        TAGS: env.array(),
        EMAIL: env.email(),
        HOST: env.hostname(),
        COUNT: env.integer({ min: 0 }),
        TIMEOUT: env.duration(),
        FLAG: env.custom((raw) => raw === 'yes'),
      },
    });
    const data = config.parse({
      source: {
        TAGS: 'a, b, c',
        EMAIL: 'a@b.co',
        HOST: 'localhost',
        COUNT: '3',
        TIMEOUT: '5m',
        FLAG: 'yes',
      },
    });
    expect(data.TAGS).toEqual(['a', 'b', 'c']);
    expect(data.TIMEOUT).toBe(300_000);
    expect(data.FLAG).toBe(true);
  });

  it('applies environment defaults without overriding set values', () => {
    const config = defineConfig({
      schema: {
        DEBUG: env.boolean({ default: false }),
        NAME: env.string({ default: 'app' }),
      },
      environments: {
        production: { defaults: { DEBUG: true, NAME: 'prod' } },
      },
    });
    const data = config.parse({
      env: 'production',
      source: { NODE_ENV: 'production', NAME: 'custom' },
    });
    expect(data.DEBUG).toBe(true);
    expect(data.NAME).toBe('custom');
  });

  it('strict mode flags unused uppercase env keys', () => {
    const config = defineConfig({
      schema: {
        PORT: env.port({ default: 3000 }),
      },
      environments: {
        production: { strict: true },
      },
    });
    const result = config.safeParse({
      env: 'production',
      source: { PORT: '3000', EXTRA_THING: '1' },
    });
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.some((i) => i.code === 'unused')).toBe(true);
  });

  it('runs plugin hooks', () => {
    const calls: string[] = [];
    const config = defineConfig({
      schema: { A: env.string({ default: 'x' }) },
      plugins: [
        {
          name: 'test',
          beforeLoad: () => {
            calls.push('beforeLoad');
          },
          afterLoad: () => {
            calls.push('afterLoad');
          },
          beforeValidate: () => {
            calls.push('beforeValidate');
          },
          afterParse: () => {
            calls.push('afterParse');
          },
        },
      ],
    });
    config.parse({ source: {} });
    expect(calls).toEqual(['beforeLoad', 'afterLoad', 'beforeValidate', 'afterParse']);
  });

  it('redacts secrets in snapshots', () => {
    const config = defineConfig({
      schema: {
        PUBLIC: env.string({ default: 'ok' }),
        SECRET: env.string({ default: 'hidden', sensitive: true }),
      },
    });
    const data = config.parse({ source: {} });
    const snap = config.snapshot(data);
    expect(snap.PUBLIC).toBe('ok');
    expect(snap.SECRET).toBe('[REDACTED]');
  });
});
