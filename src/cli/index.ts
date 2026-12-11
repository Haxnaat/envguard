import { runCheck } from './commands/check.js';
import { runGenerate } from './commands/generate.js';
import { runInit } from './commands/init.js';
import { runInspect } from './commands/inspect.js';
import { runValidate } from './commands/validate.js';
import { parseArgv, printHelp } from './program.js';
import { EXIT_USAGE, printError, printJson } from './output.js';

async function main(): Promise<number> {
  let parsed;
  try {
    parsed = parseArgv(process.argv);
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    return EXIT_USAGE;
  }

  const { command, flags, booleanFlags, stringFlags } = parsed;

  if (!command || booleanFlags.help || command === 'help') {
    printHelp();
    return command && command !== 'help' ? EXIT_USAGE : 0;
  }

  switch (command) {
    case 'init':
      return runInit(flags, { force: Boolean(booleanFlags.force) });
    case 'validate':
      return runValidate(flags);
    case 'check':
      return runCheck(flags, { exampleFile: stringFlags['example-file'] });
    case 'generate':
      return runGenerate(flags, {
        output: stringFlags.output,
        dryRun: Boolean(booleanFlags['dry-run']),
        force: Boolean(booleanFlags.force),
      });
    case 'inspect':
      return runInspect(flags);
    default:
      if (flags.json) {
        printJson({ ok: false, error: { message: `Unknown command: ${command}` } });
      } else {
        printError(flags, `Unknown command: ${command}`);
        printHelp();
      }
      return EXIT_USAGE;
  }
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = EXIT_USAGE;
  });
