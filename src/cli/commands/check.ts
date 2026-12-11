import { checkConsistency } from '../../check.js';
import { loadEnvGuardConfig } from '../load-config.js';
import type { CliFlags } from '../output.js';
import {
  EXIT_FAIL,
  EXIT_OK,
  EXIT_USAGE,
  formatIssues,
  printError,
  printInfo,
  printJson,
} from '../output.js';

export async function runCheck(
  flags: CliFlags,
  opts: { exampleFile?: string },
): Promise<number> {
  try {
    const { config } = await loadEnvGuardConfig(flags.cwd, flags.config);
    const result = checkConsistency(config.schema, {
      cwd: flags.cwd,
      envFile: flags.envFile,
      exampleFile: opts.exampleFile,
    });

    if (flags.json) {
      printJson({
        ok: result.ok,
        issues: result.issues,
        warnings: result.warnings,
      });
    } else {
      if (result.issues.length) {
        printError(flags, formatIssues(result.issues, 'Errors'));
      }
      if (result.warnings.length && !flags.quiet) {
        console.error(formatIssues(result.warnings, 'Warnings'));
      }
      if (result.ok) {
        printInfo(
          flags,
          result.warnings.length
            ? `Check passed with ${result.warnings.length} warning(s)`
            : 'Check passed',
        );
      }
    }

    return result.ok ? EXIT_OK : EXIT_FAIL;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (flags.json) printJson({ ok: false, error: { message } });
    else printError(flags, message);
    return EXIT_USAGE;
  }
}
