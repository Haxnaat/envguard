import type { CliFlags } from './output.js';

export interface ParsedArgv {
  command: string | undefined;
  flags: CliFlags;
  args: string[];
  booleanFlags: Record<string, boolean>;
  stringFlags: Record<string, string | undefined>;
}

export function parseArgv(argv: string[]): ParsedArgv {
  const args = argv.slice(2);
  const booleanFlags: Record<string, boolean> = {};
  const stringFlags: Record<string, string | undefined> = {};
  const positional: string[] = [];

  for (let i = 0; i < args.length; i++) {
    const token = args[i]!;
    if (token === '--') {
      positional.push(...args.slice(i + 1));
      break;
    }
    if (token.startsWith('--')) {
      const eq = token.indexOf('=');
      if (eq !== -1) {
        const key = token.slice(2, eq);
        stringFlags[key] = token.slice(eq + 1);
        continue;
      }
      const key = token.slice(2);
      const next = args[i + 1];
      if (next && !next.startsWith('-')) {
        // Could be boolean or string; known string flags handled below
        const stringKeys = new Set([
          'config',
          'env-file',
          'env',
          'output',
          'cwd',
          'example-file',
        ]);
        if (stringKeys.has(key)) {
          stringFlags[key] = next;
          i++;
          continue;
        }
      }
      booleanFlags[key] = true;
      continue;
    }
    if (token.startsWith('-') && token.length === 2) {
      const map: Record<string, string> = {
        c: 'config',
        o: 'output',
        q: 'quiet',
        v: 'verbose',
        f: 'force',
        h: 'help',
      };
      const long = map[token.slice(1)];
      if (!long) {
        positional.push(token);
        continue;
      }
      if (long === 'config' || long === 'output') {
        const next = args[i + 1];
        if (!next || next.startsWith('-')) {
          throw new Error(`Flag -${token.slice(1)} requires a value`);
        }
        stringFlags[long] = next;
        i++;
      } else {
        booleanFlags[long] = true;
      }
      continue;
    }
    positional.push(token);
  }

  const command = positional[0];
  const rest = positional.slice(1);
  const cwd = stringFlags.cwd ? stringFlags.cwd : process.cwd();

  const flags: CliFlags = {
    json: Boolean(booleanFlags.json),
    quiet: Boolean(booleanFlags.quiet),
    verbose: Boolean(booleanFlags.verbose),
    config: stringFlags.config,
    envFile: stringFlags['env-file'],
    env: stringFlags.env,
    cwd,
  };

  return {
    command,
    flags,
    args: rest,
    booleanFlags,
    stringFlags,
  };
}

export function printHelp(): void {
  console.log(`envguard — environment variable validation and tooling

Usage:
  envguard <command> [options]

Commands:
  init        Create envguard.config.ts (and optional .env.example)
  validate    Validate environment against the schema
  check       Check consistency between schema, .env, and .env.example
  generate    Generate .env.example from the schema
  inspect     Inspect schema keys (values always redacted)

Options:
  --config, -c <path>   Path to envguard config
  --env-file <path>     Path to .env file
  --example-file <path> Path to .env.example (check)
  --env <name>          Environment name (default: NODE_ENV or development)
  --output, -o <path>   Output path (generate)
  --force, -f           Overwrite existing files
  --dry-run             Print generate output without writing
  --json                Machine-readable JSON output
  --quiet, -q           Suppress non-error output
  --verbose, -v         Verbose logs (never prints secret values)
  --cwd <path>          Working directory
  --help, -h            Show help

Exit codes:
  0  success
  1  validation / check failure
  2  usage or config error
`);
}
