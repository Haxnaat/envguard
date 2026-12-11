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
  printVerbose,
} from '../output.js';

export async function runValidate(flags: CliFlags): Promise<number> {
  try {
    const { config, path } = await loadEnvGuardConfig(flags.cwd, flags.config);
    printVerbose(flags, `Loaded config ${path}`);

    const result = config.safeParse({
      loadFiles: true,
      cwd: flags.cwd,
      env: flags.env,
      envFiles: flags.envFile ? [flags.envFile] : undefined,
      source: process.env,
    });

    if (!result.success) {
      if (flags.json) {
        printJson({ ok: false, error: result.error.toJSON() });
      } else {
        printError(flags, formatIssues(result.error.issues));
      }
      return EXIT_FAIL;
    }

    if (flags.json) {
      printJson({
        ok: true,
        env: flags.env ?? process.env.NODE_ENV ?? 'development',
        keys: Object.keys(result.data),
        snapshot: config.snapshot(result.data),
      });
    } else {
      printInfo(flags, `Environment OK (${Object.keys(result.data).length} variables)`);
    }
    return EXIT_OK;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (flags.json) {
      printJson({ ok: false, error: { message } });
    } else {
      printError(flags, message);
    }
    return EXIT_USAGE;
  }
}
