import { resolve } from 'node:path';
import { createIssue } from './errors.js';
import { readEnvFile } from './loader.js';
import { looksSensitive } from './redact.js';
import { isRequired } from './validate.js';
import type { AnyEnvSchema, SchemaShape, ValidationIssue } from './types.js';

const ENV_NAME_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

export interface CheckOptions {
  cwd?: string;
  envFile?: string;
  exampleFile?: string;
}

export interface CheckResult {
  ok: boolean;
  issues: ValidationIssue[];
  warnings: ValidationIssue[];
}

/**
 * Consistency check between schema, .env, and .env.example.
 * Never includes secret values in issue payloads.
 */
export function checkConsistency(schema: SchemaShape, options: CheckOptions = {}): CheckResult {
  const cwd = options.cwd ?? process.cwd();
  const envPath = resolve(cwd, options.envFile ?? '.env');
  const examplePath = resolve(cwd, options.exampleFile ?? '.env.example');

  const issues: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];

  const envFile = readEnvFile(envPath);
  const exampleFile = readEnvFile(examplePath);

  const schemaKeys = new Set(Object.keys(schema));
  const envKeys = new Set(envFile ? Object.keys(envFile.values) : []);
  const exampleKeys = new Set(exampleFile ? Object.keys(exampleFile.values) : []);

  if (envFile) {
    for (const key of envFile.duplicates) {
      issues.push(
        createIssue({
          code: 'duplicate',
          path: key,
          message: `Duplicate definition in ${envFile.path}`,
        }),
      );
    }
    for (const key of envKeys) {
      if (!ENV_NAME_RE.test(key)) {
        issues.push(
          createIssue({
            code: 'invalid_name',
            path: key,
            message: 'Invalid environment variable name',
          }),
        );
      }
      if (!schemaKeys.has(key)) {
        warnings.push(
          createIssue({
            code: 'unused',
            path: key,
            message: `Defined in ${envFile.path} but absent from schema`,
          }),
        );
      }
    }
  }

  if (exampleFile) {
    for (const key of exampleFile.duplicates) {
      issues.push(
        createIssue({
          code: 'duplicate',
          path: key,
          message: `Duplicate definition in ${exampleFile.path}`,
        }),
      );
    }
    for (const key of exampleKeys) {
      if (!schemaKeys.has(key)) {
        warnings.push(
          createIssue({
            code: 'unused',
            path: key,
            message: `Present in ${exampleFile.path} but absent from schema`,
          }),
        );
      }
    }
  }

  for (const key of schemaKeys) {
    const node = schema[key] as AnyEnvSchema;
    const required = isRequired(node._options);

    if (!node._options.sensitive && looksSensitive(key)) {
      warnings.push(
        createIssue({
          code: 'sensitive_unmarked',
          path: key,
          message: 'Name looks sensitive but sensitive: true was not set',
        }),
      );
    }

    if (exampleFile && !exampleKeys.has(key)) {
      warnings.push(
        createIssue({
          code: 'missing',
          path: key,
          message: `Declared in schema but missing from ${exampleFile.path}`,
        }),
      );
    }

    if (required && envFile) {
      if (!envKeys.has(key)) {
        issues.push(
          createIssue({
            code: 'missing',
            path: key,
            message: `Required by schema but missing from ${envFile.path}`,
          }),
        );
      } else if (envFile.values[key] === '') {
        issues.push(
          createIssue({
            code: 'empty',
            path: key,
            message: `Required variable is empty in ${envFile.path}`,
            sensitive: node._options.sensitive === true,
          }),
        );
      }
    }
  }

  return {
    ok: issues.length === 0,
    issues,
    warnings,
  };
}
