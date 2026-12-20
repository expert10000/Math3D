import { polynomial, samplePlot } from "./kernelLab";
import {
  prepareNativeCurve,
  createLanguageSession,
  parseSessionProgram,
  planLanguage,
  structuralHash,
} from "@math3d/core";
import { migrationSource, lineMap, mapDraft, type MigrationRow } from "./migrationMap";
import { parseJourney, type Journey, type Step, type Manifest } from "./mathJourney";
import { local, type Inventory } from "./mathRuntime";
import { parseOperation, nativeOperation, normalizeOutput } from "./mathProviders";
import { verifyMath, type Check } from "./mathVerification";

type Action = "commands" | "verification" | "rationalRoots" | "unsupported";
type Row = MigrationRow & {
  step: Step;
  stepHash: string;
  dependency: string | null;
  output: boolean;
  action: Action;
  evidenceRef: string | null;
  alias: string | null;
};
function stepRanges(text: string, journey: Journey) {
  const lines = lineMap(text);
  if (!text.trimStart().startsWith("{")) return lines.filter((r) => text.slice(r.start, r.end).trim());
  // Journey v1 validates each step as a flat object with three string fields.
  // Match JSON string tokens as units, including escapes.
  const matches = [...text.matchAll(/\{(?:"(?:[^"\\]|\\.)*"|[^"{}])*\}/g)].filter((m) => {
    const v = JSON.parse(m[0]);
    return Object.hasOwn(v, "op");
  });
  if (matches.length !== journey.steps.length) throw Error("Ambiguous Journey source map");
  return matches.map((m) => ({
    start: m.index,
    end: m.index + m[0].length,
    line: text.slice(0, m.index).split("\n").length,
  }));
}
type Options = { revision?: number; inventory?: Inventory; metadata?: unknown; manifest?: Manifest };
export function compileJourney(input: string | Uint8Array, options: Options = {}) {
  const original = migrationSource(input, "journey", options.metadata);
  const j = parseJourney(original.source, undefined, "real", options.revision ?? 1);
  const sourceHash = structuralHash(j),
    ranges = stepRanges(original.source, j);
  const inventory = options.inventory ?? local,
    runtime = inventory.native;
  const errors: string[] = [];
  if (j.policy.provider !== "native" || !runtime?.available || !runtime.version)
    errors.push("Pinned backend unavailable for native translation");
  if (j.policy.verify || j.policy.highPrecision)
    errors.push("Keep the original comparison or precision policy in Journey");
  const pin = options.manifest;
  if (
    pin &&
    (pin.version !== 1 ||
      pin.sourceHash !== sourceHash ||
      pin.backend !== j.policy.provider ||
      pin.backendVersion !== runtime?.version ||
      pin.results.length !== j.steps.length ||
      pin.results.some((p, i) => p.id !== j.steps[i].id || p.comparison !== null))
  )
    errors.push("Replay manifest differs from the source or backend");
  const byId = new Map<string, Row>();
  const rows = j.steps.map((step, i): Row => {
    const { id, op, input } = step;
    const dependency = ["let", "define", "atlas", "curvature"].includes(op) ? null : input;
    const prev = dependency ? byId.get(dependency) : undefined;
    const row: Row = {
      range: ranges[i],
      step,
      stepHash: structuralHash(step),
      dependency,
      output: j.outputs.includes(id),
      action: "commands",
      label: id + " · " + op,
      alias: null,
      code: "",
      issues: [],
      status: "reversible",
      evidenceRef: pin && !errors.length ? pin.results[i].hash : null,
    };
    const alias = "j" + (i + 1);
    if (op === "let" || op === "define") {
      row.alias = alias;
      row.code = alias + "=" + input;
    } else if (
      op === "verify" &&
      prev &&
      ["differentiate", "solve", "evaluate"].includes(prev.step.op) &&
      prev.action !== "unsupported"
    ) {
      row.action = "verification";
    } else if (prev?.alias) {
      switch (op) {
        case "differentiate":
          row.alias = alias;
          row.code = alias + "=D[" + prev.alias + ",x]";
          break;
        case "evaluate":
        case "show":
          row.alias = alias;
          row.code = alias + "=" + prev.alias;
          break;
        case "plot":
          row.code =
            "Plot[" +
            prev.alias +
            ",{x," +
            (j.domain === "positive" ? "0.01" : "-3") +
            ",3},PlotPoints->201]";
          break;
        case "solve":
          row.action = "rationalRoots";
          break;
      }
    }
    if (row.action === "commands" && !row.code) {
      row.action = "unsupported";
      row.status = "unsupported";
      row.issues.push("Keep " + id + " in Journey · unsupported " + op + " or input");
    } else if (row.action !== "commands") {
      row.issues.push(
        row.action === "verification"
          ? "Evidence check requires the typed plan"
          : "Rational roots require the typed plan",
      );
      row.status = "lossy";
    } else {
      const p = planLanguage(row.code);
      if (p.status !== "ready") {
        row.issues.push(...p.diagnostics.map((d) => d.message));
        row.action = "unsupported";
        row.status = "unsupported";
        row.code = "";
        row.alias = null;
      }
    }
    byId.set(id, row);
    return row;
  });
  const map = mapDraft(rows);
  if (map.draft && planLanguage(map.draft).status !== "ready")
    errors.push("Combined program exceeds the language limits or is invalid");
  else if (map.draft) {
    try {
      parseSessionProgram(map.draft);
    } catch (error) {
      errors.push(String(error));
    }
  }
  const manifest = {
    version: 1,
    sourceHash,
    originalHash: original.originalHash,
    backend: j.policy.provider,
    backendVersion: runtime?.version ?? null,
    policy: j.policy,
    revision: j.revision,
    domain: j.domain,
    outputs: j.outputs,
    steps: rows.map(({ step, stepHash, action, code, dependency, evidenceRef }) => ({
      id: step.id,
      stepHash,
      action,
      code,
      dependency,
      evidenceRef,
    })),
  };
  const ready = !errors.length && rows.every((r) => r.action !== "unsupported");
  return {
    ...map,
    original,
    manifest,
    errors,
    ready,
    strict:
      ready &&
      rows.every((r) => r.status === "reversible") &&
      j.outputs.length === 1 &&
      j.outputs[0] === j.steps.at(-1)?.id,
  };
}

// A typed plan can retain operations without a standalone language spelling.
// Recompile the original input and use isolated native state. Imported results
// are evidence references only, never trusted verification outcomes.
export function runJourneyPlan(input: string | Uint8Array, options: Options = {}) {
  const plan = compileJourney(input, options);
  if (!plan.ready)
    throw Error(
      [...plan.errors, ...plan.rows.filter((r) => r.action === "unsupported").flatMap((r) => r.issues)].join(
        "\n",
      ),
    );
  const session = createLanguageSession(),
    domain = plan.manifest.domain;
  type Result = { id: string; value: unknown; formula?: string; check?: Check };
  const results = new Map<string, Result>();
  for (const row of plan.rows) {
    const { id, op, input } = row.step;
    const previous = results.get(input);
    let result: Result;
    let plotHashInput: unknown = null;
    if (row.action === "verification") {
      if (!previous?.check || !["proven", "certified", "numerical-agreement"].includes(previous.check.status))
        throw Error("No successful evidence for " + input);
      result = { id, value: previous.check.status, check: previous.check };
    } else if (row.action === "rationalRoots") {
      const request = parseOperation(previous!.formula!, "rationalRoots", domain);
      const output = normalizeOutput(request, nativeOperation(request));
      result = { id, value: output.value, check: verifyMath(request, output) };
    } else {
      const { value } = session.run(row.code);
      if (!value || typeof value !== "object" || !("kind" in value))
        throw Error("Expected a typed result at " + id);
      if (value.kind === "Graphics") {
        const layer = value.layers[0],
          source = previous!.formula!,
          sample = samplePlot(source, domain);
        if (layer.kind !== "Plot" || !sample) throw Error("Expected a scalar plot at " + id);
        const curve = prepareNativeCurve(layer);
        for (const { x, y } of sample.samples) {
          const actual = curve.probe(x).point?.[1];
          if (
            actual === undefined ||
            !Number.isFinite(actual) ||
            Math.abs(y - actual) > 1e-10 * Math.max(1, Math.abs(y))
          )
            throw Error("Plot mismatch at " + id);
        }
        plotHashInput = [source, null, sample.plot];
        result = { id, value };
      } else {
        if (value.kind !== "Symbolic") throw Error("Expected a polynomial at " + id);
        const formula = value.display;
        result = { id, formula, value: formula };
        const actual = parseOperation(formula, "simplify", domain).rows[0];
        if (op === "differentiate" || op === "evaluate") {
          const request = parseOperation(
            previous!.formula!,
            op === "differentiate" ? "differentiate" : "simplify",
            domain,
          );
          const output = normalizeOutput(request, actual);
          result.value = output.value;
          result.formula = polynomial(actual);
          result.check = verifyMath(request, output);
        } else if (op === "show") {
          result.value = previous!.value;
          result.check = previous!.check;
          result.formula = previous!.formula;
        } else {
          if (structuralHash(actual) !== structuralHash(parseOperation(input, "simplify", domain).rows[0]))
            throw Error("Polynomial differs at " + id);
          result.value = input;
          result.formula = input;
        }
      }
    }
    if (result.check?.status === "discrepant") throw Error("Discrepant result at " + id);
    const hash = structuralHash(
      JSON.parse(JSON.stringify(plotHashInput ?? [result.value, result.check?.status ?? null, null])),
    );
    if (row.evidenceRef && row.evidenceRef !== hash) throw Error("Replay mismatch at " + id);
    results.set(id, result);
  }
  return {
    manifest: plan.manifest,
    records: [...results.values()],
    outputs: plan.manifest.outputs.map((id) => results.get(id)!),
  };
}
