import type {
  ArrayOptions,
  BaseOptions,
  BooleanOptions,
  CustomOptions,
  DurationOptions,
  EmailOptions,
  EnumOptions,
  EnvSchema,
  HostnameOptions,
  JsonOptions,
  NumberOptions,
  PortOptions,
  SchemaKind,
  StringOptions,
  UrlOptions,
} from './types.js';

function createSchema<TOut, TDef>(
  kind: SchemaKind,
  options: TDef,
  extra?: {
    _enumValues?: readonly string[];
    _customParse?: (raw: string) => unknown;
    _arrayItem?: EnvSchema<unknown>;
    _arraySeparator?: string | RegExp;
  },
): EnvSchema<TOut, TDef> {
  return {
    _kind: kind,
    _options: options as TDef & BaseOptions<TOut>,
    _output: undefined as unknown as TOut,
    ...extra,
  } as EnvSchema<TOut, TDef>;
}

export const env = {
  string<O extends StringOptions>(options: O = {} as O): EnvSchema<string, O> {
    return createSchema('string', options);
  },

  number<O extends NumberOptions>(options: O = {} as O): EnvSchema<number, O> {
    return createSchema('number', options);
  },

  integer<O extends NumberOptions>(options: O = {} as O): EnvSchema<number, O> {
    return createSchema('integer', options);
  },

  boolean<O extends BooleanOptions>(options: O = {} as O): EnvSchema<boolean, O> {
    return createSchema('boolean', options);
  },

  enum<const T extends string, O extends EnumOptions<T>>(
    values: readonly T[],
    options: O = {} as O,
  ): EnvSchema<T, O> {
    if (values.length === 0) {
      throw new Error('env.enum() requires at least one value');
    }
    return createSchema('enum', options, { _enumValues: values });
  },

  url<O extends UrlOptions>(options: O = {} as O): EnvSchema<string, O> {
    return createSchema('url', options);
  },

  email<O extends EmailOptions>(options: O = {} as O): EnvSchema<string, O> {
    return createSchema('email', options);
  },

  json<T = unknown, O extends JsonOptions<T> = JsonOptions<T>>(
    options: O = {} as O,
  ): EnvSchema<T, O> {
    return createSchema('json', options);
  },

  array<T = string, O extends ArrayOptions<T> = ArrayOptions<T>>(
    options: O = {} as O,
  ): EnvSchema<T[], O> {
    const { separator, ...rest } = options;
    return createSchema('array', rest as O, {
      _arraySeparator: separator ?? ',',
    });
  },

  duration<O extends DurationOptions>(options: O = {} as O): EnvSchema<number, O> {
    return createSchema('duration', options);
  },

  port<O extends PortOptions>(options: O = {} as O): EnvSchema<number, O> {
    return createSchema('port', options);
  },

  hostname<O extends HostnameOptions>(options: O = {} as O): EnvSchema<string, O> {
    return createSchema('hostname', options);
  },

  custom<T, O extends CustomOptions<T> = CustomOptions<T>>(
    parse: (raw: string) => T,
    options: O = {} as O,
  ): EnvSchema<T, O> {
    return createSchema('custom', options, { _customParse: parse });
  },
};

export type EnvBuilders = typeof env;
