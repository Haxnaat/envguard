import { existsSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { CliFlags } from '../output.js';
import { EXIT_FAIL, EXIT_OK, EXIT_USAGE, printError, printInfo, printJson } from '../output.js';

const CONFIG_TEMPLATE = `import { defineConfig, env } from 'environment-var-guard';

export default defineConfig({
  schema: {
    NODE_ENV: env.enum(['development', 'test', 'staging', 'production'], {
      default: 'development',
    }),
    PORT: env.port({ default: 3000 }),
    DATABASE_URL: env.string({
      required: true,
      sensitive: true,
      description: 'Primary database connection string',
    }),
  },
  environments: {
    production: { strict: true },
    development: { strict: false },
  },
});
`;

export async function runInit(
  flags: CliFlags,
  opts: { force?: boolean },
): Promise<number> {
  const configPath = resolve(flags.cwd, 'envguard.config.ts');
  if (existsSync(configPath) && !opts.force) {
    printError(flags, `Refusing to overwrite ${configPath}. Use --force.`);
    return EXIT_USAGE;
  }

  try {
    writeFileSync(configPath, CONFIG_TEMPLATE, 'utf8');
    if (flags.json) {
      printJson({ ok: true, path: configPath });
    } else {
      printInfo(flags, `Created ${configPath}`);
      printInfo(flags, 'Next: set variables in .env, then run `npx envguard validate`.');
    }
    return EXIT_OK;
  } catch (err) {
    printError(flags, err instanceof Error ? err.message : 'Failed to write config');
    return EXIT_FAIL;
  }
}
