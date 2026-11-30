import { runScientificCli } from "./cli";

const controller = new AbortController();
const interrupt = () => controller.abort();
process.once("SIGINT", interrupt);
process.once("SIGTERM", interrupt);
process.exitCode = await runScientificCli(process.argv.slice(2), {
  out: text => process.stdout.write(text),
  error: text => process.stderr.write(text),
}, controller.signal);
process.removeListener("SIGINT", interrupt);
process.removeListener("SIGTERM", interrupt);
