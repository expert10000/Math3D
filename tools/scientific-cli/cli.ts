import { apiScientificOperationDocumentation, connectApiScientificOperations } from
  "../../packages/api-client/src/scientificOperations";
import { readFile, stat, writeFile } from "node:fs/promises";
import type { ScientificWorkflowExecutionMode, ScientificWorkflowStep } from "@math3d/core";
import { createScientificCliReceipt, verifyScientificCliReceipt } from "./receipt";

const MAX_REQUEST_BYTES = 8 * 1024 * 1024;
const MAX_RECEIPT_BYTES = 32 * 1024 * 1024;

export type CliIo = {
  out: (text: string) => void;
  error: (text: string) => void;
};

const usage = `Math3D scientific CLI

Usage:
  math3d-science operations [--json] [--url ORIGIN]
  math3d-science describe OPERATION_ID [--url ORIGIN]
  math3d-science execute OPERATION_ID --request FILE|-
      [--output FILE|--receipt FILE] [--url ORIGIN]
  math3d-science workflow --request FILE|- [--mode MODE --selected STEP_ID]
      [--preflight] [--output FILE|--receipt FILE] [--url ORIGIN]
  math3d-science verify RECEIPT_FILE

The default API origin is http://127.0.0.1:8772. Start it with
"npm run start:scientific-api" after building the scientific API.
`;

const parse = (argv: readonly string[]) => {
  const positionals: string[] = [];
  let url = process.env.MATH3D_SCIENTIFIC_API_URL ?? "http://127.0.0.1:8772";
  let urlSpecified = false;
  let json = false;
  let request: string | undefined;
  let output: string | undefined;
  let mode: ScientificWorkflowExecutionMode | undefined;
  let selectedId: string | undefined;
  let preflight = false;
  let receipt: string | undefined;
  for (let at = 0; at < argv.length; at += 1) {
    const token = argv[at];
    if (["--url", "--request", "--output", "--receipt", "--mode", "--selected"].includes(token)) {
      const value = argv[++at];
      if (!value || value.startsWith("--")) throw new TypeError(`${token} requires a value.`);
      if (token === "--url") { url = value; urlSpecified = true; }
      if (token === "--request") request = value;
      if (token === "--output") output = value;
      if (token === "--receipt") receipt = value;
      if (token === "--mode") {
        if (!["all", "selected", "downstream", "missing"].includes(value))
          throw new TypeError(`Invalid workflow mode: ${value}`);
        mode = value as ScientificWorkflowExecutionMode;
      }
      if (token === "--selected") selectedId = value;
    } else if (token === "--json") {
      json = true;
    } else if (token === "--preflight") {
      preflight = true;
    } else if (token.startsWith("--")) {
      throw new TypeError(`Unknown option: ${token}`);
    } else {
      positionals.push(token);
    }
  }
  return { positionals, url, urlSpecified, json, request, output, receipt, mode,
    selectedId, preflight };
};

const readBoundedJson = async (source: string, limit = MAX_REQUEST_BYTES): Promise<unknown> => {
  let bytes: Buffer;
  if (source === "-") {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of process.stdin) {
      const part = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      size += part.byteLength;
      if (size > limit) throw new RangeError(`JSON input exceeds ${limit / 1024 / 1024} MiB.`);
      chunks.push(part);
    }
    bytes = Buffer.concat(chunks);
  } else {
    const info = await stat(source);
    if (!info.isFile() || info.size > limit)
      throw new RangeError(`JSON input must be a file of at most ${limit / 1024 / 1024} MiB.`);
    bytes = await readFile(source);
    if (bytes.byteLength > limit) throw new RangeError(`JSON input exceeds ${limit / 1024 / 1024} MiB.`);
  }
  return JSON.parse(bytes.toString("utf8"));
};

const writeResult = async (value: unknown, output: string | undefined, io: CliIo,
  limit?: number) => {
  const serialized = `${JSON.stringify(value, null, 2)}\n`;
  if (limit && Buffer.byteLength(serialized) > limit)
    throw new RangeError(`JSON output exceeds ${limit / 1024 / 1024} MiB.`);
  if (output) await writeFile(output, serialized, { flag: "wx" });
  else io.out(serialized);
};

const isWorkflowStep = (step: unknown): step is ScientificWorkflowStep => {
  if (!step || typeof step !== "object" || Array.isArray(step)) return false;
  const record = step as Record<string, unknown>;
  return typeof record.id === "string" && typeof record.operationId === "string" &&
    "input" in record;
};

/** Commands share the descriptor-checked TypeScript API client. */
export async function runScientificCli(argv: readonly string[], io: CliIo): Promise<number> {
  if (!argv.length || argv.includes("--help") || argv.includes("-h")) {
    io.out(usage);
    return argv.length ? 0 : 2;
  }
  try {
    const { positionals, url, urlSpecified, json, request, output, receipt,
      mode, selectedId, preflight } = parse(argv);
    const [command, id, extra] = positionals;
    const workflowOptions = mode !== undefined || selectedId !== undefined || preflight;
    if (extra || !["operations", "describe", "execute", "workflow", "verify"].includes(command ?? "") ||
        output && receipt ||
        command === "operations" && (id || request || output || receipt || workflowOptions) ||
        command === "describe" && (!id || json || request || output || receipt || workflowOptions) ||
        command === "execute" && (!id || !request || json || workflowOptions) ||
        command === "workflow" && (id || !request || json || preflight && receipt ||
          (["selected", "downstream"].includes(mode ?? "all") !== Boolean(selectedId))) ||
        command === "verify" && (!id || json || request || output || receipt || workflowOptions || urlSpecified))
      throw new TypeError("Invalid command or arguments. Use --help for usage.");
    if (command === "verify") {
      const report = verifyScientificCliReceipt(await readBoundedJson(id!, MAX_RECEIPT_BYTES));
      await writeResult(report, undefined, io);
      return 0;
    }
    const client = await connectApiScientificOperations(url);
    if (command === "operations") {
      const operations = [...client.operations].sort((a, b) => a.id.localeCompare(b.id));
      io.out(json ? `${JSON.stringify(operations, null, 2)}\n` :
        operations.map(item => `${item.id}\t${item.title}`).join("\n") + "\n");
      return 0;
    }
    if (command === "workflow") {
      const body = await readBoundedJson(request!);
      if (!body || typeof body !== "object" || Array.isArray(body) ||
          Object.keys(body).some(key => key !== "steps") ||
          !Array.isArray((body as { steps?: unknown }).steps) ||
          !(body as { steps: unknown[] }).steps.length ||
          !(body as { steps: unknown[] }).steps.every(isWorkflowStep))
        throw new TypeError("Workflow request must contain steps with IDs, operation IDs and inputs.");
      const steps = (body as { steps: ScientificWorkflowStep[] }).steps;
      const options = { mode: mode ?? "all", selectedId };
      const result = preflight ? await client.preflightWorkflow(steps, options) :
        await client.runWorkflow(steps, options);
      const envelope = { kind: preflight ? "workflow-preflight" : "workflow-run",
        mode: options.mode, ...(selectedId ? { selectedId } : {}), result };
      const value = receipt ? createScientificCliReceipt({ kind: "workflow", serverOrigin: url,
        request: { steps, mode: options.mode, ...(selectedId ? { selectedId } : {}) },
        result: envelope, descriptors: client.operations.filter(item =>
          steps.some(step => step.operationId === item.id)) }) : envelope;
      await writeResult(value, receipt ?? output, io, receipt ? MAX_RECEIPT_BYTES : undefined);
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
      const envelope = { operationId: id, operationVersion: descriptor.version, output: result };
      const value = receipt ? createScientificCliReceipt({ kind: "operation", serverOrigin: url,
        request: { operationId: id, input, parameters }, result: envelope,
        descriptors: [descriptor] }) : envelope;
      await writeResult(value, receipt ?? output, io, receipt ? MAX_RECEIPT_BYTES : undefined);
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
