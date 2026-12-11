import { loadEnvGuardConfig } from '../load-config.js';
import type { CliFlags } from '../output.js';
import { EXIT_FAIL, EXIT_OK, EXIT_USAGE, printError, printInfo, printJson } from '../output.js';

export async function runGenerate(
  flags: CliFlags,
  opts: { output?: string; dryRun?: boolean; force?: boolean },
): Promise<number> {
  try {
    const { config } = await loadEnvGuardConfig(flags.cwd, flags.config);
    const result = config.generateExample({
      cwd: flags.cwd,
      output: opts.output,
      dryRun: opts.dryRun,
      force: opts.force,
    });

    if (flags.json) {
      printJson({
        ok: true,
        path: result.path,
        written: result.written,
        content: result.content,
      });
    } else if (opts.dryRun) {
      console.log(result.content);
    } else {
      printInfo(flags, `Wrote ${result.path}`);
    }
    return EXIT_OK;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (flags.json) printJson({ ok: false, error: { message } });
    else printError(flags, message);
    // Overwrite protection is a usage-style error
    if (message.includes('already exists')) return EXIT_USAGE;
    return EXIT_FAIL;
  }
}
