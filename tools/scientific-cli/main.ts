import { runScientificCli } from "./cli";

process.exitCode = await runScientificCli(process.argv.slice(2), {
  out: text => process.stdout.write(text),
  error: text => process.stderr.write(text),
});
