const REDACTED = '[REDACTED]';

const SENSITIVE_NAME_PATTERN =
  /(SECRET|PASSWORD|PASSWD|PWD|TOKEN|API[_-]?KEY|PRIVATE[_-]?KEY|ACCESS[_-]?KEY|AUTH|CREDENTIAL|CONNECTION[_-]?STRING)/i;

/** Heuristic: variable name looks like it holds a secret. */
export function looksSensitive(key: string): boolean {
  return SENSITIVE_NAME_PATTERN.test(key);
}

/** Redact a value for safe display. */
export function redactValue(_value: unknown): string {
  return REDACTED;
}

export function redactForKey(key: string, value: unknown, sensitiveKeys: Set<string>): string {
  if (sensitiveKeys.has(key) || looksSensitive(key)) {
    return REDACTED;
  }
  if (value === undefined) return 'undefined';
  if (value === null) return 'null';
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export { REDACTED };
