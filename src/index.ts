export { env } from './env.js';
export { defineConfig, getSensitiveKeys, schemaKeyMeta } from './define-config.js';
export type { EnvGuardConfig } from './define-config.js';
export { EnvGuardError, createIssue } from './errors.js';
export { checkConsistency } from './check.js';
export type { CheckOptions, CheckResult } from './check.js';
export { generateExample, renderEnvExample } from './generate-example.js';
export { loadEnvironment, parseEnvFileContent, readEnvFile, mergeEnv } from './loader.js';
export { parseDuration, formatDuration } from './duration.js';
export { createSnapshot } from './snapshot.js';
export { redactValue, redactForKey, looksSensitive, REDACTED } from './redact.js';
export { parseField, isRequired } from './validate.js';

export type {
  EnvironmentName,
  IssueCode,
  ValidationIssue,
  BaseOptions,
  StringOptions,
  NumberOptions,
  BooleanOptions,
  EnumOptions,
  UrlOptions,
  EmailOptions,
  JsonOptions,
  ArrayOptions,
  DurationOptions,
  PortOptions,
  HostnameOptions,
  CustomOptions,
  SchemaKind,
  EnvSchema,
  SchemaShape,
  InferNode,
  InferSchema,
  EnvironmentConfig,
  PluginContext,
  EnvGuardPlugin,
  DefineConfigOptions,
  ParseOptions,
  SafeParseSuccess,
  SafeParseFailure,
  SafeParseResult,
  GenerateExampleOptions,
  SnapshotOptions,
} from './types.js';
