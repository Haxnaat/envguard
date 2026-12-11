import { schemaKeyMeta } from '../../define-config.js';
import { REDACTED } from '../../redact.js';
import { loadEnvGuardConfig } from '../load-config.js';
import type { CliFlags } from '../output.js';
import { EXIT_OK, EXIT_USAGE, printError, printJson } from '../output.js';

export async function runInspect(flags: CliFlags): Promise<number> {
  try {
    const { config, path } = await loadEnvGuardConfig(flags.cwd, flags.config);
    const meta = schemaKeyMeta(config.schema).map((row) => ({
      ...row,
      value: REDACTED,
    }));

    if (flags.json) {
      printJson({ ok: true, config: path, variables: meta });
      return EXIT_OK;
    }

    console.log(`Config: ${path}`);
    console.log('Variables (values redacted):\n');
    for (const row of meta) {
      const flagsList = [
        row.required ? 'required' : 'optional',
        row.sensitive ? 'sensitive' : null,
        row.hasDefault ? 'default' : null,
      ]
        .filter(Boolean)
        .join(', ');
      console.log(`  ${row.key}`);
      console.log(`    type: ${row.kind}`);
      console.log(`    flags: ${flagsList}`);
      if (row.description) console.log(`    description: ${row.description}`);
      console.log(`    value: ${REDACTED}`);
      console.log('');
    }
    return EXIT_OK;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (flags.json) printJson({ ok: false, error: { message } });
    else printError(flags, message);
    return EXIT_USAGE;
  }
}
