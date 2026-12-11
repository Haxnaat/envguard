/** Supported named environments. */
export type EnvironmentName = 'development' | 'test' | 'staging' | 'production' | (string & {});

/** Issue codes produced by the validation engine. */
export type IssueCode =
  | 'missing'
  | 'invalid_type'
  | 'too_small'
  | 'too_big'
  | 'invalid_string'
  | 'invalid_enum'
  | 'invalid_url'
  | 'invalid_email'
  | 'invalid_json'
  | 'invalid_array'
  | 'invalid_duration'
  | 'custom'
  | 'unused'
  | 'duplicate'
  | 'invalid_name'
  | 'empty'
  | 'sensitive_unmarked';

export interface ValidationIssue {
  code: IssueCode;
  path: string;
  message: string;
  /** Original raw input when safe to expose (never for sensitive keys). */
  input?: string;
}

export interface BaseOptions<TOut = unknown> {
  /** Explicitly mark as required (default when no default and not optional). */
  required?: boolean;
  /** Allow the variable to be absent; result type includes `undefined`. */
  optional?: boolean;
  /** Default value used when the variable is missing (or empty if emptyStringAsUndefined). */
  default?: TOut;
  /** Allow literal null. */
  nullable?: boolean;
  /** Treat value as secret: never log, never show in errors/snapshots/CLI. */
  sensitive?: boolean;
  /** Human description for docs / .env.example. */
  description?: string;
  /** Example value for .env.example (never a real secret). */
  example?: string;
  /** Custom refine after coercion. Return true or throw/return error string. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  validate?: (value: any) => boolean | string;
  /** Transform after successful coercion/validation. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  transform?: (value: any) => any;
}

export interface StringOptions extends BaseOptions<string> {
  minLength?: number;
  maxLength?: number;
  pattern?: RegExp;
}

export interface NumberOptions extends BaseOptions<number> {
  min?: number;
  max?: number;
}

export type BooleanOptions = BaseOptions<boolean>;

export type EnumOptions<T extends string> = BaseOptions<T>;

export type UrlOptions = BaseOptions<string>;

export type EmailOptions = BaseOptions<string>;

export type JsonOptions<T = unknown> = BaseOptions<T>;

export interface ArrayOptions<T = string> extends BaseOptions<T[]> {
  /** Separator for non-JSON array strings. Default: `,` */
  separator?: string | RegExp;
  minLength?: number;
  maxLength?: number;
}

export interface DurationOptions extends BaseOptions<number> {
  min?: number;
  max?: number;
}

export type PortOptions = BaseOptions<number>;

export type HostnameOptions = BaseOptions<string>;

export type CustomOptions<T> = BaseOptions<T>;

export type SchemaKind =
  | 'string'
  | 'number'
  | 'integer'
  | 'boolean'
  | 'enum'
  | 'url'
  | 'email'
  | 'json'
  | 'array'
  | 'duration'
  | 'port'
  | 'hostname'
  | 'custom';

/**
 * Schema node. `TOut` is the coerced output type.
 * `TDef` encodes optionality via presence of default / optional flag at the type level.
 */
export interface EnvSchema<TOut, TDef = BaseOptions<TOut>> {
  readonly _kind: SchemaKind;
  readonly _options: TDef;
  readonly _enumValues?: readonly string[];
  readonly _customParse?: (raw: string) => unknown;
  readonly _arrayItem?: EnvSchema<unknown>;
  readonly _arraySeparator?: string | RegExp;
  /** Phantom output marker for inference. */
  readonly _output: TOut;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type SchemaShape = Record<string, EnvSchema<any, any>>;

type HasDefault<TDef> = TDef extends { default: unknown } ? true : false;
type IsOptionalFlag<TDef> = TDef extends { optional: true } ? true : false;
type IsNullableFlag<TDef> = TDef extends { nullable: true } ? true : false;

type ApplyModifiers<TOut, TDef> = HasDefault<TDef> extends true
  ? IsNullableFlag<TDef> extends true
    ? TOut | null
    : TOut
  : IsOptionalFlag<TDef> extends true
    ? IsNullableFlag<TDef> extends true
      ? TOut | null | undefined
      : TOut | undefined
    : IsNullableFlag<TDef> extends true
      ? TOut | null
      : TOut;

/** Infer output type for a single schema node. */
export type InferNode<T> =
  T extends EnvSchema<infer TOut, infer TDef> ? ApplyModifiers<TOut, TDef> : never;

/** Infer the parsed config object from a schema shape. */
export type InferSchema<S extends SchemaShape> = {
  [K in keyof S]: InferNode<S[K]>;
};

export interface EnvironmentConfig {
  /** When true, extra keys present in the env source that are not in the schema are errors. */
  strict?: boolean;
  /** Defaults applied only when the variable is still missing after load. */
  defaults?: Record<string, unknown>;
}

export interface PluginContext {
  envName: EnvironmentName;
  cwd: string;
  schema: SchemaShape;
}

export interface EnvGuardPlugin {
  name: string;
  beforeLoad?: (ctx: PluginContext) => void | Promise<void>;
  afterLoad?: (
    ctx: PluginContext,
    envMap: Record<string, string | undefined>,
  ) => void | Promise<void>;
  beforeValidate?: (
    ctx: PluginContext,
    envMap: Record<string, string | undefined>,
  ) => void | Promise<void>;
  afterParse?: (ctx: PluginContext, config: Record<string, unknown>) => void | Promise<void>;
}

export interface DefineConfigOptions<S extends SchemaShape> {
  schema: S;
  environments?: Partial<Record<EnvironmentName, EnvironmentConfig>> &
    Record<string, EnvironmentConfig | undefined>;
  plugins?: EnvGuardPlugin[];
  /** Load .env files according to precedence. Default: false for library parse(). */
  loadFiles?: boolean;
  /** Directory for .env discovery. Default: process.cwd() */
  cwd?: string;
  /** Treat empty strings as missing. Default: true */
  emptyStringAsUndefined?: boolean;
  /** Explicit environment name override. */
  env?: EnvironmentName;
  /** Called when a sensitive key is read during snapshot/inspect (optional hook). */
  onSecretAccess?: (key: string) => void;
}

export interface ParseOptions {
  /** Env source. Defaults to process.env */
  source?: NodeJS.ProcessEnv | Record<string, string | undefined>;
  /** Override defineConfig env */
  env?: EnvironmentName;
  /** Override loadFiles */
  loadFiles?: boolean;
  /** Override cwd */
  cwd?: string;
  /** Additional env files to merge at lowest file priority. */
  envFiles?: string[];
}

export interface SafeParseSuccess<T> {
  success: true;
  data: T;
}

export interface SafeParseFailure {
  success: false;
  error: EnvGuardErrorRef;
}

/** Deferred to avoid circular runtime import; resolved in errors module. */
export interface EnvGuardErrorRef {
  readonly name: string;
  readonly message: string;
  readonly issues: ValidationIssue[];
  toJSON(): { name: string; message: string; issues: ValidationIssue[] };
}

export type SafeParseResult<T> = SafeParseSuccess<T> | SafeParseFailure;

export interface GenerateExampleOptions {
  output?: string;
  dryRun?: boolean;
  force?: boolean;
  cwd?: string;
}

export interface SnapshotOptions {
  /** Include keys marked sensitive as redacted placeholders. Default: true */
  includeSensitiveKeys?: boolean;
}

/** @internal runtime shape used by parsers */
export type AnyEnvSchema = EnvSchema<unknown, BaseOptions>;
