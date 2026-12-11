import { EnvGuardError, createIssue } from './errors.js';
import { generateExample } from './generate-example.js';
import { loadEnvironment } from './loader.js';
import { createSnapshot } from './snapshot.js';
import { isRequired, parseField } from './validate.js';
import { looksSensitive } from './redact.js';
import type {
  AnyEnvSchema,
  DefineConfigOptions,
  EnvironmentName,
  GenerateExampleOptions,
  InferSchema,
  ParseOptions,
  PluginContext,
  SafeParseResult,
  SchemaShape,
  SnapshotOptions,
  ValidationIssue,
} from './types.js';

const SYSTEM_ENV_ALLOWLIST = new Set([
  'NODE_ENV',
  'PWD',
  'HOME',
  'USER',
  'SHELL',
  'PATH',
  'TMPDIR',
  'TERM',
  'LANG',
  'LC_ALL',
  'EDITOR',
  'VISUAL',
  'SSH_AUTH_SOCK',
  'OLDPWD',
  'SHLVL',
  'LOGNAME',
  '_',
]);

export interface EnvGuardConfig<S extends SchemaShape> {
  readonly schema: S;
  parse: (options?: ParseOptions) => InferSchema<S>;
  safeParse: (options?: ParseOptions) => SafeParseResult<InferSchema<S>>;
  getSchema: () => S;
  snapshot: (config: InferSchema<S>, options?: SnapshotOptions) => Record<string, unknown>;
  generateExample: (options?: GenerateExampleOptions) => {
    path: string;
    content: string;
    written: boolean;
  };
  /** Options used to construct this config (for CLI). */
  readonly options: DefineConfigOptions<S>;
}

export function defineConfig<S extends SchemaShape>(
  options: DefineConfigOptions<S>,
): EnvGuardConfig<S> {
  const config: EnvGuardConfig<S> = {
    schema: options.schema,
    options,
    getSchema: () => options.schema,
    parse: (parseOptions) => {
      const result = runParse(options, parseOptions);
      if (!result.success) {
        throw result.error;
      }
      return result.data;
    },
    safeParse: (parseOptions) => runParse(options, parseOptions),
    snapshot: (data, snapOpts) =>
      createSnapshot(
        data as Record<string, unknown>,
        options.schema,
        snapOpts,
        options.onSecretAccess,
      ),
    generateExample: (genOpts) => generateExample(options.schema, genOpts),
  };
  return config;
}

function resolveEnvName(
  options: DefineConfigOptions<SchemaShape>,
  parseOptions: ParseOptions | undefined,
  source: Record<string, string | undefined>,
): EnvironmentName {
  return (
    parseOptions?.env ??
    options.env ??
    (source.NODE_ENV as EnvironmentName | undefined) ??
    'development'
  );
}

function runParse<S extends SchemaShape>(
  options: DefineConfigOptions<S>,
  parseOptions: ParseOptions = {},
): SafeParseResult<InferSchema<S>> {
  try {
    const cwd = parseOptions.cwd ?? options.cwd ?? process.cwd();
    const loadFiles = parseOptions.loadFiles ?? options.loadFiles ?? false;
    const emptyStringAsUndefined = options.emptyStringAsUndefined !== false;
    const source = parseOptions.source ?? process.env;

    const envName = resolveEnvName(options, parseOptions, source as Record<string, string | undefined>);
    const envConfig = options.environments?.[envName];
    const ctx: PluginContext = {
      envName,
      cwd,
      schema: options.schema,
    };

    const plugins = options.plugins ?? [];

    for (const plugin of plugins) {
      plugin.beforeLoad?.(ctx);
    }

    const loaded = loadEnvironment({
      cwd,
      envName,
      source,
      loadFiles,
      envFiles: parseOptions.envFiles,
    });

    const envMap = loaded.env;

    // Apply environment-specific defaults only for missing keys.
    if (envConfig?.defaults) {
      for (const [key, value] of Object.entries(envConfig.defaults)) {
        if (envMap[key] === undefined) {
          envMap[key] = value === undefined || value === null ? undefined : String(value);
        }
      }
    }

    for (const plugin of plugins) {
      plugin.afterLoad?.(ctx, envMap);
      plugin.beforeValidate?.(ctx, envMap);
    }

    const issues: ValidationIssue[] = [];
    const result: Record<string, unknown> = {};
    const schemaKeys = new Set(Object.keys(options.schema));

    for (const key of Object.keys(options.schema)) {
      const node = options.schema[key] as AnyEnvSchema;
      const field = parseField(key, node, envMap[key], emptyStringAsUndefined);
      if (!field.ok && field.issue) {
        issues.push(field.issue);
      } else {
        result[key] = field.value;
      }
    }

    if (envConfig?.strict) {
      for (const key of Object.keys(envMap)) {
        if (schemaKeys.has(key)) continue;
        if (SYSTEM_ENV_ALLOWLIST.has(key)) continue;
        if (key.startsWith('npm_')) continue;
        if (key.startsWith('_')) continue;
        // Only flag keys that look like app env vars (uppercase convention) to reduce noise.
        if (!/^[A-Z][A-Z0-9_]*$/.test(key)) continue;
        issues.push(
          createIssue({
            code: 'unused',
            path: key,
            message: 'Variable is set but not declared in the schema (strict mode)',
          }),
        );
      }
    }

    if (issues.length > 0) {
      return { success: false, error: new EnvGuardError(issues) };
    }

    const frozen = Object.freeze({ ...result }) as InferSchema<S>;

    for (const plugin of plugins) {
      plugin.afterParse?.(ctx, result);
    }

    return { success: true, data: frozen };
  } catch (err) {
    if (err instanceof EnvGuardError) {
      return { success: false, error: err };
    }
    return {
      success: false,
      error: new EnvGuardError([
        createIssue({
          code: 'custom',
          path: '(root)',
          message: err instanceof Error ? err.message : 'Unexpected parse failure',
        }),
      ]),
    };
  }
}

export function getSensitiveKeys(schema: SchemaShape): Set<string> {
  const keys = new Set<string>();
  for (const [key, node] of Object.entries(schema)) {
    if ((node as AnyEnvSchema)._options.sensitive || looksSensitive(key)) {
      keys.add(key);
    }
  }
  return keys;
}

export function schemaKeyMeta(schema: SchemaShape): Array<{
  key: string;
  kind: string;
  required: boolean;
  optional: boolean;
  sensitive: boolean;
  hasDefault: boolean;
  description?: string;
}> {
  return Object.entries(schema).map(([key, node]) => {
    const n = node as AnyEnvSchema;
    return {
      key,
      kind: n._kind,
      required: isRequired(n._options),
      optional: n._options.optional === true || n._options.default !== undefined,
      sensitive: n._options.sensitive === true,
      hasDefault: n._options.default !== undefined,
      description: n._options.description,
    };
  });
}
