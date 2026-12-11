import { createIssue } from './errors.js';
import { parseDuration } from './duration.js';
import type {
  AnyEnvSchema,
  ArrayOptions,
  BaseOptions,
  DurationOptions,
  NumberOptions,
  StringOptions,
  ValidationIssue,
} from './types.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HOSTNAME_RE =
  /^(?=.{1,253}$)(?!-)[a-zA-Z0-9-]{1,63}(?<!-)(\.(?!-)[a-zA-Z0-9-]{1,63}(?<!-))*$/;

export function isRequired(options: BaseOptions): boolean {
  if (options.optional === true) return false;
  if (options.default !== undefined) return false;
  if (options.required === false) return false;
  return true;
}

function applyRefine(
  key: string,
  value: unknown,
  options: BaseOptions,
  sensitive: boolean,
): ValidationIssue | null {
  if (!options.validate) return null;
  try {
    const result = options.validate(value);
    if (result === true) return null;
    if (result === false) {
      return createIssue({
        code: 'custom',
        path: key,
        message: 'Custom validation failed',
        sensitive,
      });
    }
    return createIssue({
      code: 'custom',
      path: key,
      message: String(result),
      sensitive,
    });
  } catch (err) {
    return createIssue({
      code: 'custom',
      path: key,
      message: err instanceof Error ? err.message : 'Custom validation failed',
      sensitive,
    });
  }
}

function safeJsonParse(raw: string): unknown {
  const parsed: unknown = JSON.parse(raw);
  return sanitizeJson(parsed);
}

function sanitizeJson(value: unknown): unknown {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(sanitizeJson);
  }
  const out: Record<string, unknown> = Object.create(null);
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') {
      throw new Error(`Dangerous JSON key rejected: ${k}`);
    }
    out[k] = sanitizeJson(v);
  }
  return out;
}

function parseBoolean(raw: string): boolean | null {
  const v = raw.trim().toLowerCase();
  if (v === 'true' || v === '1') return true;
  if (v === 'false' || v === '0') return false;
  return null;
}

function parseNumber(raw: string, integer: boolean): number | null {
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  if (!integer && !/^[+-]?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(trimmed)) return null;
  if (integer && !/^[+-]?\d+$/.test(trimmed)) return null;
  const n = Number(trimmed);
  if (!Number.isFinite(n)) return null;
  if (integer && !Number.isInteger(n)) return null;
  return n;
}

export interface FieldParseResult {
  ok: boolean;
  value?: unknown;
  issue?: ValidationIssue;
  usedDefault?: boolean;
}

type CoerceResult = { ok: true; value: unknown } | { ok: false; issue: ValidationIssue };

export function parseField(
  key: string,
  schema: AnyEnvSchema,
  raw: string | undefined,
  emptyStringAsUndefined: boolean,
): FieldParseResult {
  const options = schema._options;
  const sensitive = options.sensitive === true;

  let effective = raw;
  if (effective === '' && emptyStringAsUndefined) {
    effective = undefined;
  }

  if (effective === undefined) {
    if (options.default !== undefined) {
      let value: unknown = options.default;
      if (options.transform) {
        value = options.transform(value as never);
      }
      const refine = applyRefine(key, value, options, sensitive);
      if (refine) return { ok: false, issue: refine };
      return { ok: true, value, usedDefault: true };
    }
    if (!isRequired(options)) {
      return { ok: true, value: undefined };
    }
    return {
      ok: false,
      issue: createIssue({
        code: raw === '' ? 'empty' : 'missing',
        path: key,
        message: raw === '' ? 'Required variable is empty' : 'Required variable is missing',
        sensitive,
      }),
    };
  }

  if (options.nullable && effective.trim().toLowerCase() === 'null') {
    let value: unknown = null;
    if (options.transform) {
      value = options.transform(value as never);
    }
    return { ok: true, value };
  }

  const coerced = coerce(key, schema, effective, sensitive);
  if (!coerced.ok) {
    return { ok: false, issue: coerced.issue };
  }

  let value = coerced.value;
  if (options.transform) {
    try {
      value = options.transform(value as never);
    } catch (err) {
      return {
        ok: false,
        issue: createIssue({
          code: 'custom',
          path: key,
          message: err instanceof Error ? err.message : 'Transform failed',
          sensitive,
        }),
      };
    }
  }

  const refine = applyRefine(key, value, options, sensitive);
  if (refine) return { ok: false, issue: refine };
  return { ok: true, value };
}

function fail(
  key: string,
  code: ValidationIssue['code'],
  message: string,
  raw: string,
  sensitive: boolean,
): CoerceResult {
  return {
    ok: false,
    issue: createIssue({
      code,
      path: key,
      message,
      input: sensitive ? undefined : raw,
      sensitive,
    }),
  };
}

function coerce(key: string, schema: AnyEnvSchema, raw: string, sensitive: boolean): CoerceResult {
  const options = schema._options;

  switch (schema._kind) {
    case 'string': {
      const opts = options as StringOptions;
      if (opts.minLength !== undefined && raw.length < opts.minLength) {
        return fail(
          key,
          'too_small',
          `Must be at least ${opts.minLength} characters`,
          raw,
          sensitive,
        );
      }
      if (opts.maxLength !== undefined && raw.length > opts.maxLength) {
        return fail(key, 'too_big', `Must be at most ${opts.maxLength} characters`, raw, sensitive);
      }
      if (opts.pattern && !opts.pattern.test(raw)) {
        return fail(
          key,
          'invalid_string',
          `Does not match pattern ${opts.pattern}`,
          raw,
          sensitive,
        );
      }
      return { ok: true, value: raw };
    }
    case 'number':
    case 'integer': {
      const integer = schema._kind === 'integer';
      const n = parseNumber(raw, integer);
      if (n === null) {
        return fail(
          key,
          'invalid_type',
          integer ? 'Expected an integer' : 'Expected a number',
          raw,
          sensitive,
        );
      }
      const opts = options as NumberOptions;
      if (opts.min !== undefined && n < opts.min) {
        return fail(key, 'too_small', `Must be >= ${opts.min}`, raw, sensitive);
      }
      if (opts.max !== undefined && n > opts.max) {
        return fail(key, 'too_big', `Must be <= ${opts.max}`, raw, sensitive);
      }
      return { ok: true, value: n };
    }
    case 'boolean': {
      const b = parseBoolean(raw);
      if (b === null) {
        return fail(key, 'invalid_type', 'Expected boolean (true/false/1/0)', raw, sensitive);
      }
      return { ok: true, value: b };
    }
    case 'enum': {
      const values = schema._enumValues ?? [];
      if (!values.includes(raw)) {
        return fail(
          key,
          'invalid_enum',
          `Expected one of: ${values.join(', ')}`,
          raw,
          sensitive,
        );
      }
      return { ok: true, value: raw };
    }
    case 'url': {
      try {
        const parsed = new URL(raw);
        void parsed;
      } catch {
        return fail(key, 'invalid_url', 'Expected a valid URL', raw, sensitive);
      }
      return { ok: true, value: raw };
    }
    case 'email': {
      if (!EMAIL_RE.test(raw)) {
        return fail(key, 'invalid_email', 'Expected a valid email address', raw, sensitive);
      }
      return { ok: true, value: raw };
    }
    case 'json': {
      try {
        return { ok: true, value: safeJsonParse(raw) };
      } catch (err) {
        return fail(
          key,
          'invalid_json',
          err instanceof Error ? err.message : 'Invalid JSON',
          raw,
          sensitive,
        );
      }
    }
    case 'array': {
      const opts = options as ArrayOptions;
      let items: string[];
      const trimmed = raw.trim();
      if (trimmed.startsWith('[')) {
        try {
          const parsed = safeJsonParse(trimmed);
          if (!Array.isArray(parsed)) {
            return fail(key, 'invalid_array', 'JSON value must be an array', raw, sensitive);
          }
          items = parsed.map((v) => String(v));
        } catch (err) {
          return fail(
            key,
            'invalid_array',
            err instanceof Error ? err.message : 'Invalid JSON array',
            raw,
            sensitive,
          );
        }
      } else {
        const sep = schema._arraySeparator ?? ',';
        items = raw
          .split(sep)
          .map((s) => s.trim())
          .filter((s) => s.length > 0);
      }
      if (opts.minLength !== undefined && items.length < opts.minLength) {
        return fail(
          key,
          'too_small',
          `Array must have at least ${opts.minLength} items`,
          raw,
          sensitive,
        );
      }
      if (opts.maxLength !== undefined && items.length > opts.maxLength) {
        return fail(
          key,
          'too_big',
          `Array must have at most ${opts.maxLength} items`,
          raw,
          sensitive,
        );
      }
      return { ok: true, value: items };
    }
    case 'duration': {
      try {
        const ms = parseDuration(raw);
        const opts = options as DurationOptions;
        if (opts.min !== undefined && ms < opts.min) {
          return fail(key, 'too_small', `Duration must be >= ${opts.min}ms`, raw, sensitive);
        }
        if (opts.max !== undefined && ms > opts.max) {
          return fail(key, 'too_big', `Duration must be <= ${opts.max}ms`, raw, sensitive);
        }
        return { ok: true, value: ms };
      } catch (err) {
        return fail(
          key,
          'invalid_duration',
          err instanceof Error ? err.message : 'Invalid duration',
          raw,
          sensitive,
        );
      }
    }
    case 'port': {
      const n = parseNumber(raw, true);
      if (n === null || n < 1 || n > 65535) {
        return fail(key, 'invalid_type', 'Expected a port between 1 and 65535', raw, sensitive);
      }
      return { ok: true, value: n };
    }
    case 'hostname': {
      const host = raw.trim();
      if (host !== 'localhost' && !HOSTNAME_RE.test(host)) {
        return fail(key, 'invalid_string', 'Expected a valid hostname', raw, sensitive);
      }
      return { ok: true, value: host };
    }
    case 'custom': {
      if (!schema._customParse) {
        return fail(key, 'custom', 'Custom parser is not defined', raw, sensitive);
      }
      try {
        return { ok: true, value: schema._customParse(raw) };
      } catch (err) {
        return fail(
          key,
          'custom',
          err instanceof Error ? err.message : 'Custom parse failed',
          raw,
          sensitive,
        );
      }
    }
    default:
      return fail(key, 'invalid_type', `Unknown schema kind`, raw, sensitive);
  }
}
