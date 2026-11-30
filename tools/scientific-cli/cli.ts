import { apiScientificOperationDocumentation, connectApiScientificOperations } from
  "../../packages/api-client/src/scientificOperations";
import { readFile, stat, writeFile } from "node:fs/promises";

const MAX_REQUEST_BYTES = 8 * 1024 * 1024;

export type CliIo = {
  out: (text: string) => void;
  error: (text: string) => void;
};

const usage = `Math3D scientific CLI

Usage:
  math3d-science operations [--json] [--url ORIGIN]
  math3d-science describe OPERATION_ID [--url ORIGIN]
  math3d-science execute OPERATION_ID --request FILE|- [--output FILE] [--url ORIGIN]

The default API origin is http://127.0.0.1:8772. Start it with
"npm run start:scientific-api" after building the scientific API.
`;

const parse = (argv: readonly string[]) => {
  const positionals: string[] = [];
  let url = process.env.MATH3D_SCIENTIFIC_API_URL ?? "http://127.0.0.1:8772";
  let json = false;
  let request: string | undefined;
  let output: string | undefined;
  for (let at = 0; at < argv.length; at += 1) {
    const token = argv[at];
    if (token === "--url" || token === "--request" || token === "--output") {
      const value = argv[++at];
      if (!value || value.startsWith("--")) throw new TypeError(`${token} requires a value.`);
      if (token === "--url") url = value;
      if (token === "--request") request = value;
      if (token === "--output") output = value;
    } else if (token === "--json") {
      json = true;
    } else if (token.startsWith("--")) {
      throw new TypeError(`Unknown option: ${token}`);
    } else {
      positionals.push(token);
    }
  }
  return { positionals, url, json, request, output };
};

const readBoundedJson = async (source: string): Promise<unknown> => {
  let bytes: Buffer;
  if (source === "-") {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of process.stdin) {
      const part = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      size += part.byteLength;
      if (size > MAX_REQUEST_BYTES) throw new RangeError("Request exceeds 8 MiB.");
      chunks.push(part);
    }
    bytes = Buffer.concat(chunks);
  } else {
    const info = await stat(source);
    if (!info.isFile() || info.size > MAX_REQUEST_BYTES)
      throw new RangeError("Request must be a file of at most 8 MiB.");
    bytes = await readFile(source);
    if (bytes.byteLength > MAX_REQUEST_BYTES) throw new RangeError("Request exceeds 8 MiB.");
  }
  return JSON.parse(bytes.toString("utf8"));
};

const writeResult = async (value: unknown, output: string | undefined, io: CliIo) => {
  const serialized = `${JSON.stringify(value, null, 2)}\n`;
  if (output) await writeFile(output, serialized, { flag: "wx" });
  else io.out(serialized);
};

/** Commands share the descriptor-checked TypeScript API client. */
export async function runScientificCli(argv: readonly string[], io: CliIo): Promise<number> {
  if (!argv.length || argv.includes("--help") || argv.includes("-h")) {
    io.out(usage);
    return argv.length ? 0 : 2;
  }
  try {
    const { positionals, url, json, request, output } = parse(argv);
    const [command, id, extra] = positionals;
    if (extra || !["operations", "describe", "execute"].includes(command ?? "") ||
        command === "operations" && (id || request || output) ||
        command === "describe" && (!id || json || request || output) ||
        command === "execute" && (!id || !request || json))
      throw new TypeError("Invalid command or arguments. Use --help for usage.");
    const client = await connectApiScientificOperations(url);
    if (command === "operations") {
      const operations = [...client.operations].sort((a, b) => a.id.localeCompare(b.id));
      io.out(json ? `${JSON.stringify(operations, null, 2)}\n` :
        operations.map(item => `${item.id}\t${item.title}`).join("\n") + "\n");
      return 0;
    }
    const descriptor = client.operations.find(item => item.id === id);
    if (!descriptor)
      throw new TypeError(`No verified server operation: ${id}`);
    if (command === "execute") {
      const body = await readBoundedJson(request!);
      if (!body || typeof body !== "object" || Array.isArray(body) ||
          !("input" in body) || Object.keys(body).some(key => !["input", "parameters"].includes(key)))
        throw new TypeError("Request must contain input and optional parameters only.");
      const { input, parameters = {} } = body as { input: unknown; parameters?: unknown };
      const result = await client.execute(id!, input, parameters);
      await writeResult({ operationId: id, operationVersion: descriptor.version, output: result }, output, io);
      return 0;
    }
    const markdown = apiScientificOperationDocumentation(id);
    if (!markdown) throw new TypeError(`No documentation for ${id}`);
    io.out(markdown.endsWith("\n") ? markdown : `${markdown}\n`);
    return 0;
  } catch (error) {
    io.error(`${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }
}
