import { runCli } from './convert-lib.ts';

process.exitCode = runCli(process.argv.slice(2), {
  log: (s) => console.log(s),
  error: (s) => console.error(s),
  now: () => new Date(),
});
