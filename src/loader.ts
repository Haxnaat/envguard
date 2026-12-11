import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { EnvironmentName } from './types.js';

export interface ParsedEnvFile {
  values: Record<string, string>;
  /** Keys that appeared more than once in the same file (last wins). */
  duplicates: string[];
  path: string;
}

/**
 * Parse a dotenv-style file.
 * Supports comments (#), blank lines, optional `export `, single/double quotes.
 * Does not expand variables. Does not override keys already in `target` when merging.
 */
export function parseEnvFileContent(content: string, filePath = '<memory>'): ParsedEnvFile {
  const values: Record<string, string> = {};
  const seen = new Set<string>();
  const duplicates: string[] = [];
  const lines = content.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i] ?? '';
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    if (trimmed.startsWith('export ')) {
      line = trimmed.slice('export '.length);
    } else {
      line = trimmed;
    }

    const eq = line.indexOf('=');
    if (eq <= 0) continue;

    const key = line.slice(0, eq).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;

    let value = line.slice(eq + 1);
    if (value.startsWith('"')) {
      const end = findClosingQuote(value, '"');
      value = unescapeDouble(value.slice(1, end));
    } else if (value.startsWith("'")) {
      const end = findClosingQuote(value, "'");
      value = value.slice(1, end);
    } else {
      const hash = value.indexOf(' #');
      if (hash >= 0) value = value.slice(0, hash);
      value = value.trim();
    }

    if (seen.has(key)) {
      duplicates.push(key);
    }
    seen.add(key);
    values[key] = value;
  }

  return { values, duplicates, path: filePath };
}

function findClosingQuote(value: string, quote: '"' | "'"): number {
  for (let i = 1; i < value.length; i++) {
    if (value[i] === quote && value[i - 1] !== '\\') return i;
  }
  return value.length;
}

function unescapeDouble(value: string): string {
  return value
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\t/g, '\t')
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, '\\');
}

export function readEnvFile(filePath: string): ParsedEnvFile | null {
  if (!existsSync(filePath)) return null;
  const content = readFileSync(filePath, 'utf8');
  return parseEnvFileContent(content, filePath);
}

/**
 * Merge env maps without overwriting existing keys in `target`.
 */
export function mergeEnv(
  target: Record<string, string | undefined>,
  source: Record<string, string | undefined>,
): void {
  for (const [key, value] of Object.entries(source)) {
    if (target[key] === undefined && value !== undefined) {
      target[key] = value;
    }
  }
}

/**
 * Resolve standard dotenv file list for an environment (lowest → highest priority among files).
 * Caller should apply them so higher-priority files win for unset keys after process.env.
 *
 * Actual apply order used by loadEnvironment:
 * start from process.env / explicit source (never overwritten),
 * then apply files from highest priority to lowest using merge-if-missing —
 * which means we iterate files from high to low... wait.
 *
 * Precedence (highest first):
 * 1. explicit source / process.env
 * 2. .env.{NODE_ENV}.local
 * 3. .env.local (skip in test)
 * 4. .env.{NODE_ENV}
 * 5. .env
 *
 * Implementation: copy source first, then for each file from high→low, mergeEnv (only fills missing).
 */
export function resolveEnvFilePaths(
  cwd: string,
  envName: EnvironmentName,
  extraFiles: string[] = [],
): string[] {
  // Highest priority first (mergeEnv only fills missing keys).
  const files: string[] = [];
  for (const extra of extraFiles) {
    files.push(resolve(cwd, extra));
  }
  files.push(resolve(cwd, `.env.${envName}.local`));
  if (envName !== 'test') {
    files.push(resolve(cwd, '.env.local'));
  }
  files.push(resolve(cwd, `.env.${envName}`));
  files.push(resolve(cwd, '.env'));
  return files;
}

export interface LoadEnvironmentResult {
  env: Record<string, string | undefined>;
  loadedFiles: string[];
  duplicates: Array<{ file: string; key: string }>;
}

export function loadEnvironment(options: {
  cwd: string;
  envName: EnvironmentName;
  source?: NodeJS.ProcessEnv | Record<string, string | undefined>;
  loadFiles?: boolean;
  envFiles?: string[];
}): LoadEnvironmentResult {
  const { cwd, envName, loadFiles = false, envFiles = [] } = options;
  const source = options.source ?? process.env;

  const env: Record<string, string | undefined> = { ...source };
  const loadedFiles: string[] = [];
  const duplicates: Array<{ file: string; key: string }> = [];

  if (!loadFiles) {
    return { env, loadedFiles, duplicates };
  }

  const paths = resolveEnvFilePaths(cwd, envName, envFiles);
  // High priority first so mergeEnv fills only missing keys correctly.
  for (const filePath of paths) {
    const parsed = readEnvFile(filePath);
    if (!parsed) continue;
    loadedFiles.push(filePath);
    for (const key of parsed.duplicates) {
      duplicates.push({ file: filePath, key });
    }
    mergeEnv(env, parsed.values);
  }

  return { env, loadedFiles, duplicates };
}
