import { apiScientificOperationDocumentation, connectApiScientificOperations } from
  "../../packages/api-client/src/scientificOperations";

export type CliIo = {
  out: (text: string) => void;
  error: (text: string) => void;
};

const usage = `Math3D scientific CLI

Usage:
  math3d-science operations [--json] [--url ORIGIN]
  math3d-science describe OPERATION_ID [--url ORIGIN]

The default API origin is http://127.0.0.1:8772. Start it with
"npm run start:scientific-api" after building the scientific API.
`;

const parse = (argv: readonly string[]) => {
  const positionals: string[] = [];
  let url = process.env.MATH3D_SCIENTIFIC_API_URL ?? "http://127.0.0.1:8772";
  let json = false;
  for (let at = 0; at < argv.length; at += 1) {
    const token = argv[at];
    if (token === "--url") {
      url = argv[++at] ?? "";
      if (!url || url.startsWith("--")) throw new TypeError("--url requires an origin.");
    } else if (token === "--json") {
      json = true;
    } else if (token.startsWith("--")) {
      throw new TypeError(`Unknown option: ${token}`);
    } else {
      positionals.push(token);
    }
  }
  return { positionals, url, json };
};

/** Commands share the descriptor-checked TypeScript API client. */
export async function runScientificCli(argv: readonly string[], io: CliIo): Promise<number> {
  if (!argv.length || argv.includes("--help") || argv.includes("-h")) {
    io.out(usage);
    return argv.length ? 0 : 2;
  }
  try {
    const { positionals, url, json } = parse(argv);
    const [command, id, extra] = positionals;
    if (extra || !["operations", "describe"].includes(command ?? "") ||
        command === "operations" && id || command === "describe" && (!id || json))
      throw new TypeError("Invalid command or arguments. Use --help for usage.");
    const client = await connectApiScientificOperations(url);
    if (command === "operations") {
      const operations = [...client.operations].sort((a, b) => a.id.localeCompare(b.id));
      io.out(json ? `${JSON.stringify(operations, null, 2)}\n` :
        operations.map(item => `${item.id}\t${item.title}`).join("\n") + "\n");
      return 0;
    }
    if (!client.operations.some(item => item.id === id))
      throw new TypeError(`No verified server operation: ${id}`);
    const markdown = apiScientificOperationDocumentation(id);
    if (!markdown) throw new TypeError(`No documentation for ${id}`);
    io.out(markdown.endsWith("\n") ? markdown : `${markdown}\n`);
    return 0;
  } catch (error) {
    io.error(`${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }
}
