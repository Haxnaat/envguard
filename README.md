# envguard

Environment variable validation, configuration management, and consistency tooling for Node.js.

TypeScript-first. Framework-agnostic. Minimal runtime dependencies (`jiti` for the CLI only).

## Install

```bash
npm install @hasnat333/envguard
```

Node.js **18+** required.

> Published as `@hasnat333/envguard` because the unscoped name `envguard` is blocked by npm’s similarity rules (`env-guard`). The CLI binary remains `envguard`.

## Quick start

```ts
import { defineConfig, env } from '@hasnat333/envguard';

const config = defineConfig({
  schema: {
    NODE_ENV: env.enum(['development', 'test', 'staging', 'production'], {
      default: 'development',
    }),
    PORT: env.number({ default: 3000, min: 1, max: 65535 }),
    DATABASE_URL: env.string({ required: true, sensitive: true }),
    JWT_SECRET: env.string({ required: true, minLength: 32, sensitive: true }),
    DEBUG: env.boolean({ default: false }),
    REDIS_URL: env.url({ optional: true }),
    API_TIMEOUT: env.duration({ default: 30_000 }), // milliseconds
  },
  environments: {
    production: { strict: true },
    development: { strict: false },
  },
});

export const appConfig = config.parse(process.env);
// appConfig.PORT: number
// appConfig.DEBUG: boolean
// appConfig.NODE_ENV: 'development' | 'test' | 'staging' | 'production'
```

`parse` throws `EnvGuardError` with **all** issues collected. Use `safeParse` for a result object.

## Built-in types

| Builder | Output | Notes |
|---------|--------|--------|
| `env.string` | `string` | `minLength`, `maxLength`, `pattern` |
| `env.number` | `number` | `min`, `max`; rejects partial/NaN |
| `env.integer` | `number` | integer only |
| `env.boolean` | `boolean` | `true`/`false`/`1`/`0` only |
| `env.enum([...])` | union | |
| `env.url` | `string` | WHATWG URL |
| `env.email` | `string` | practical email check |
| `env.json` | parsed JSON | prototype-pollution safe |
| `env.array` | `string[]` | CSV or JSON array |
| `env.duration` | `number` (ms) | `30s`, `5m`, `1h`, `2d` |
| `env.port` | `number` | 1–65535 |
| `env.hostname` | `string` | |
| `env.custom(fn)` | `T` | your parser |

Common options: `required`, `optional`, `default`, `nullable`, `sensitive`, `description`, `example`, `validate`, `transform`.

**Rules of thumb**

- Required unless `optional: true` or `default` is set
- Empty string ≠ missing; with `emptyStringAsUndefined: true` (default), empty becomes missing
- No unsafe implicit coercion

## Loading `.env` files

Library `parse()` does **not** load files by default (you stay in control). Pass `{ loadFiles: true }` or use the CLI.

Precedence (highest → lowest). **Existing keys are never overwritten:**

1. Explicit `source` / already-set `process.env`
2. `--env-file` (CLI) / `envFiles` option
3. `.env.{NODE_ENV}.local`
4. `.env.local` (skipped when `NODE_ENV=test`)
5. `.env.{NODE_ENV}`
6. `.env`

## CLI

Add a config file (or run `npx envguard init`):

```ts
// envguard.config.ts
import { defineConfig, env } from '@hasnat333/envguard';

export default defineConfig({
  schema: {
    PORT: env.port({ default: 3000 }),
    DATABASE_URL: env.string({ required: true, sensitive: true }),
  },
});
```

```bash
npx envguard validate
npx envguard check
npx envguard generate --output .env.example
npx envguard inspect
npx envguard init
```

Useful flags: `--json`, `--quiet`, `--verbose`, `--config`, `--env-file`, `--env`, `--force`, `--dry-run`.

Exit codes: `0` ok, `1` validation/check failure, `2` usage/config error.

The CLI **never** prints secret values, including in verbose mode.

## Snapshots & redaction

```ts
const data = config.parse(process.env);
const snap = config.snapshot(data); // sensitive keys → "[REDACTED]"
```

## Plugins

```ts
defineConfig({
  schema: { /* ... */ },
  plugins: [
    {
      name: 'audit',
      afterParse(ctx, cfg) {
        console.info(`envguard loaded for ${ctx.envName}`);
        void cfg;
      },
    },
  ],
});
```

## Security

See [docs/SECURITY.md](docs/SECURITY.md). Mark secrets with `sensitive: true`. envguard is not a vault.

## API docs

```bash
npm run docs
```

Generates TypeDoc under `docs/api`.

## License

MIT
