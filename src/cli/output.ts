import type { ValidationIssue } from '../types.js';

export interface CliFlags {
  json: boolean;
  quiet: boolean;
  verbose: boolean;
  config?: string;
  envFile?: string;
  env?: string;
  cwd: string;
}

export const EXIT_OK = 0;
export const EXIT_FAIL = 1;
export const EXIT_USAGE = 2;

export function printInfo(flags: CliFlags, message: string): void {
  if (flags.quiet || flags.json) return;
  console.log(message);
}

export function printVerbose(flags: CliFlags, message: string): void {
  if (!flags.verbose || flags.quiet || flags.json) return;
  console.error(message);
}

export function printError(flags: CliFlags, message: string): void {
  if (flags.quiet && !flags.json) return;
  if (flags.json) return;
  console.error(message);
}

export function printJson(data: unknown): void {
  console.log(JSON.stringify(data, null, 2));
}

export function formatIssues(issues: ValidationIssue[], label = 'Errors'): string {
  if (issues.length === 0) return '';
  const lines = issues.map((i) => `  • ${i.path}: ${i.message}`);
  return `${label}:\n${lines.join('\n')}`;
}
