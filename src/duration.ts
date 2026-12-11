const DURATION_RE = /^(\d+(?:\.\d+)?)(ms|s|m|h|d)$/i;

const UNIT_MS: Record<string, number> = {
  ms: 1,
  s: 1000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
};

/**
 * Parse a duration string like `30s`, `5m`, `1h`, `2d`, or a plain millisecond number string.
 * Returns milliseconds.
 */
export function parseDuration(raw: string): number {
  const trimmed = raw.trim();
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const n = Number(trimmed);
    if (!Number.isFinite(n) || n < 0) {
      throw new Error(`Invalid duration: ${raw}`);
    }
    return n;
  }
  const match = DURATION_RE.exec(trimmed);
  if (!match) {
    throw new Error(`Invalid duration "${raw}". Expected e.g. 30s, 5m, 1h, 250ms`);
  }
  const amount = Number(match[1]);
  const unit = (match[2] ?? 'ms').toLowerCase();
  const factor = UNIT_MS[unit];
  if (!factor || !Number.isFinite(amount) || amount < 0) {
    throw new Error(`Invalid duration: ${raw}`);
  }
  return amount * factor;
}

/** Format milliseconds as a compact duration for .env.example. */
export function formatDuration(ms: number): string {
  if (ms % 86_400_000 === 0) return `${ms / 86_400_000}d`;
  if (ms % 3_600_000 === 0) return `${ms / 3_600_000}h`;
  if (ms % 60_000 === 0) return `${ms / 60_000}m`;
  if (ms % 1000 === 0) return `${ms / 1000}s`;
  return `${ms}ms`;
}
