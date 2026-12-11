import type { ValidationIssue } from './types.js';
import { redactValue } from './redact.js';

export class EnvGuardError extends Error {
  override readonly name = 'EnvGuardError';
  readonly issues: ValidationIssue[];

  constructor(issues: ValidationIssue[]) {
    super(formatIssues(issues));
    this.issues = issues;
  }

  /** JSON-safe serialization that never includes secret values. */
  toJSON(): { name: string; message: string; issues: ValidationIssue[] } {
    return {
      name: this.name,
      message: this.message,
      issues: this.issues.map((issue) => ({
        ...issue,
        input: issue.input !== undefined ? redactValue(issue.input) : undefined,
      })),
    };
  }
}

function formatIssues(issues: ValidationIssue[]): string {
  if (issues.length === 0) {
    return 'Environment validation failed';
  }
  const lines = issues.map((issue) => {
    const input =
      issue.input !== undefined ? ` (received: ${redactValue(issue.input)})` : '';
    return `  • ${issue.path}: ${issue.message}${input}`;
  });
  return `Environment validation failed:\n${lines.join('\n')}`;
}

export function createIssue(
  partial: Omit<ValidationIssue, 'input'> & { input?: string; sensitive?: boolean },
): ValidationIssue {
  const { sensitive, input, ...rest } = partial;
  if (sensitive || input === undefined) {
    return rest;
  }
  return { ...rest, input: redactValue(input) };
}
