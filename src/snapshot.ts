import { REDACTED, looksSensitive } from './redact.js';
import type { AnyEnvSchema, SchemaShape, SnapshotOptions } from './types.js';

export function createSnapshot(
  config: Record<string, unknown>,
  schema: SchemaShape,
  options: SnapshotOptions = {},
  onSecretAccess?: (key: string) => void,
): Record<string, unknown> {
  const includeSensitive = options.includeSensitiveKeys !== false;
  const out: Record<string, unknown> = Object.create(null);

  for (const [key, value] of Object.entries(config)) {
    const node = schema[key] as AnyEnvSchema | undefined;
    const sensitive = node?._options.sensitive === true || looksSensitive(key);
    if (sensitive) {
      onSecretAccess?.(key);
      if (includeSensitive) {
        out[key] = REDACTED;
      }
      continue;
    }
    out[key] = value;
  }

  return out;
}
