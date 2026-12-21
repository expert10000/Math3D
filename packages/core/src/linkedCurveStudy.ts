import { parseGraph2DDocument, serializeGraph2DDocument, type Graph2DDocument } from "./graph2dDocument";
import { parseGraph2DExpression, type Graph2DExpressionNode } from "./graph2dExpression";
import { resolveGraph2DParameterExpressions } from "./graph2dParameterExpressions";
import { structuralHash } from "./documentIdentity";
import { traceCurve } from "./curveTrace";

export function traceInputs(doc: Graph2DDocument, id: string) {
  const point = doc.source.constructions?.objects.find((c) => c.id === id);
  if (point && point.kind !== "point-on-curve") throw Error("Not a curve point");
  const driver = doc.source.objects.find((o) => o.id === (point ? point.inputs[0]?.objectId : id));
  if (!driver || driver.kind !== "parametric") throw Error("Missing driver");
  const bindings = resolveGraph2DParameterExpressions(doc.source.variables),
    names = bindings.map((v) => v.name),
    used = new Set<string>();
  function walk(n: Graph2DExpressionNode) {
    if (n.kind === "unary") walk(n.operand);
    if (n.kind === "binary") {
      walk(n.left);
      walk(n.right);
    }
    if (n.kind === "call") {
      walk(n.argument);
      if (n.secondArgument) walk(n.secondArgument);
    }
    if (n.kind === "symbol" && names.includes(n.name) && !used.has(n.name)) {
      used.add(n.name);
      const expr = bindings.find((v) => v.name === n.name)?.expression;
      if (expr) {
        const a = parseGraph2DExpression(expr, names);
        if (!a.ok) throw Error("Missing dependency");
        walk(a.ast.root);
      }
    }
  }
  walk(driver.xExpression.ast.root);
  walk(driver.yExpression.ast.root);
  const dependencies = bindings.filter((b) => used.has(b.name));
  return {
    dependencies,
    key: structuralHash({ driver, point: point ?? null, dependencies, assumptions: doc.source.assumptions }),
  };
}
export type TraceAction = "capture" | "refresh" | "freeze" | "detach" | "fork";
export type TraceRecord = {
  id: string;
  action: TraceAction;
  mode: "linked" | "frozen" | "detached";
  document: string;
  inputs: ReturnType<typeof traceInputs>;
  trace: ReturnType<typeof traceCurve>;
};
export function proposeTrace(
  document: Graph2DDocument,
  tracked: string,
  action: TraceAction,
  previous?: TraceRecord,
  reverse = false,
): TraceRecord {
  if (!previous && action !== "capture") throw Error("Capture a trace first");
  if (previous && action !== "capture") {
    if (action === "freeze" || action === "detach")
      return { ...previous, action, mode: action === "freeze" ? "frozen" : "detached" };
    if (
      action === "refresh" &&
      (previous.mode !== "linked" ||
        previous.trace.tracked !== tracked ||
        parseGraph2DDocument(previous.document).identity.id !== document.identity.id)
    )
      throw Error("Refresh requires the original linked source");
  }
  const trace = traceCurve(document, tracked, 512, reverse);
  return {
    id: action === "refresh" ? previous!.id : crypto.randomUUID(),
    mode: "linked",
    action,
    document: serializeGraph2DDocument(document),
    inputs: traceInputs(document, tracked),
    trace,
  };
}
export function archiveTraces(records: TraceRecord[]) {
  const text = JSON.stringify({ format: "math3d.curve-study.v1", records });
  if (text.length > 4000000) throw Error("Study exceeds 4 million characters");
  return text;
}
/** Validate every generation on a private copy. Import never applies project edits. */
export function reopenTraces(text: string, remap: ReadonlyMap<string, string> = new Map()): TraceRecord[] {
  if (text.length > 4000000) throw Error("Study too large");
  const data = JSON.parse(text);
  if (
    data?.format !== "math3d.curve-study.v1" ||
    !Array.isArray(data.records) ||
    !data.records.length ||
    data.records.length > 12
  )
    throw Error("Invalid trace archive");
  const ids = new Set<string>(),
    mapped = new Set<string>();
  for (const a of data.records as TraceRecord[]) {
    if (
      !a ||
      typeof a.id !== "string" ||
      !["capture", "refresh", "freeze", "fork", "detach"].includes(a.action) ||
      !["linked", "frozen", "detached"].includes(a.mode) ||
      typeof a.document !== "string" ||
      typeof a.trace?.reverse !== "boolean" ||
      typeof a.trace.tracked !== "string"
    )
      throw Error("Invalid record");
    const doc = parseGraph2DDocument(a.document);
    const inputs = traceInputs(doc, a.trace.tracked),
      trace = traceCurve(doc, a.trace.tracked, 512, a.trace.reverse);
    if (
      JSON.stringify(inputs) !== JSON.stringify(a.inputs) ||
      JSON.stringify(trace) !== JSON.stringify(a.trace)
    )
      throw Error("Trace replay mismatch");
    const id = remap.get(a.id) ?? a.id;
    if (!/^[a-zA-Z0-9-]{1,80}$/.test(id) || (!ids.has(a.id) && mapped.has(id)))
      throw Error("Invalid study ID map");
    ids.add(a.id);
    mapped.add(id);
    a.id = id;
  }
  for (const k of remap.keys()) if (!ids.has(k)) throw Error("Unknown study ID");
  return data.records;
}
