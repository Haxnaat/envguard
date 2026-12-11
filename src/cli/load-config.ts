import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createJiti } from 'jiti';
import type { EnvGuardConfig } from '../define-config.js';
import type { SchemaShape } from '../types.js';

const CONFIG_NAMES = [
  'envguard.config.ts',
  'envguard.config.mts',
  'envguard.config.js',
  'envguard.config.mjs',
  'envguard.config.cjs',
];

export function resolveConfigPath(cwd: string, explicit?: string): string {
  if (explicit) {
    const path = resolve(cwd, explicit);
    if (!existsSync(path)) {
      throw new Error(`Config file not found: ${path}`);
    }
    return path;
  }
  for (const name of CONFIG_NAMES) {
    const path = resolve(cwd, name);
    if (existsSync(path)) return path;
  }
  throw new Error(
    `No envguard config found in ${cwd}. Run \`envguard init\` or pass --config.`,
  );
}

export async function loadEnvGuardConfig(
  cwd: string,
  explicit?: string,
): Promise<{ config: EnvGuardConfig<SchemaShape>; path: string }> {
  const path = resolveConfigPath(cwd, explicit);
  const jiti = createJiti(import.meta.url, {
    interopDefault: true,
  });
  const mod = await jiti.import(path);
  const config = (mod as { default?: unknown }).default ?? mod;

  if (
    !config ||
    typeof config !== 'object' ||
    !('parse' in config) ||
    !('schema' in config) ||
    typeof (config as EnvGuardConfig<SchemaShape>).parse !== 'function'
  ) {
    throw new Error(
      `Config at ${path} must default-export the result of defineConfig(...)`,
    );
  }

  return { config: config as EnvGuardConfig<SchemaShape>, path };
}
