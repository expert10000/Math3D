import type { Graph2DDocument, Graph2DGraphObject } from "./graph2dDocument";
import type { GraphReportResult } from "./graph2dReportWorkspace";
import { analyzeGraph2DDerivative } from "./graph2dDerivatives";
import { analyzeGraph2DCriticalPoints } from "./graph2dCriticalPoints";
import { analyzeGraph2DIntervals } from "./graph2dIntervals";
import { analyzeGraph2DLocalDifferential } from "./graph2dDifferential";
import { analyzeGraph2DParametricLocalDifferential } from "./graph2dParametricDifferential";
import { analyzeGraph2DPolarLocalDifferential } from "./graph2dPolarDifferential";
import { evaluateGraph2DParametric } from "./graph2dParametric";
import { analyzeGraph2DParametricArcLength } from "./graph2dParametricArcLength";
import { analyzeGraph2DParametricSignedArea } from "./graph2dParametricSignedArea";
import { analyzeGraph2DSingularityLoop } from "./graph2dSingularityLoop";
import { analyzeGraph2DParametricSingularities } from "./graph2dParametricSingularities";
import { analyzeGraph2DParametricSelfCrossings } from "./graph2dParametricSelfCrossings";
import { evaluateGraph2DPolar } from "./graph2dPolar";
import { evaluateGraph2DExpression } from "./graph2dExpression";
import { analyzeGraph2DRegression } from "./graph2dRegression";
import type { Graph2DPointRow } from "./graph2dPointSeries";
import { sampleGraph2DTrajectory } from "./graph2dTrajectory";
import { analyzeGraph2DTimeOdeEvents } from "./graph2dTimeOdeEvents";
import { sampleGraph2DPhasePortrait, analyzeGraph2DPhasePortrait } from "./graph2dPhasePortrait";
import { analyzeGraph2DIntegral } from "./graph2dIntegral";
import { analyzeGraph2DArcLength } from "./graph2dArcLength";
import { previewGraph2DParameterValues } from "./graph2dParameters";
import { graph2DPublicationAnalysisTable } from "./graph2dPublication";
import type { AnalysisResultEnvelope } from "./analysisResults";
import type { Graph2DSamplingArtifact } from "./graph2dSampling";

/** Additional Report operations adapt existing kernels; no result is inferred from screen pixels. */
export function computeGraphReportExtension(document: Graph2DDocument, object: Graph2DGraphObject,
  result: GraphReportResult, rows: readonly Graph2DPointRow[] | null): void {
  const s = result.settings, op = result.operation, objectId = object.id;
  const field = object.kind === "trajectory" ? document.source.objects.find(o => o.id === object.sourceFieldId && o.kind === "slope-field") : null;
  const sourceDomain = "domain" in object ? object.domain : field && "domain" in field ? field.domain : null;
  if (!sourceDomain) { result.warnings.push("This operation needs an authored domain. Analyze piecewise sources individually and restore missing trajectory fields."); return; }
  const variables = Object.fromEntries(document.source.variables.map(v => [v.name, v.value]));
  const interval = { min: Math.max(s.min, sourceDomain.min), max: Math.min(s.max, sourceDomain.max) };
  result.warnings.push("Bounded floating-point observations; error estimates and finite scans do not certify mathematical completeness.",
    `Source ${object.label} (${object.kind}) · ${object.id}. Authored domain ${sourceDomain.includeMin ? "[" : "("}${sourceDomain.min}, ${sourceDomain.max}${sourceDomain.includeMax ? "]" : ")"}.`,
    `Declared units: x ${document.display.axes.axisLabels?.xUnit || "unspecified"}; y ${document.display.axes.axisLabels?.yUnit || "unspecified"}. No dimensional conversion is inferred.`);
  const unsupported = (message: string) => { result.status = "unsupported"; result.warnings.push(message); };
  const publication = (analysis: { publication: AnalysisResultEnvelope }) => {
    const projection = { publication: analysis.publication, summary: analysis.publication.summary };
    result.publication = graph2DPublicationAnalysisTable(projection);
    result.warnings.push(...analysis.publication.warnings, ...analysis.publication.diagnostics.map(d => d.message));
  };
  const pointTarget = (label: string, point: { x: number; y: number }) => ({ label, objectId, point });
  if (op === "derivatives") {
    if (object.kind !== "explicit-cartesian") return unsupported("Derivative values require an explicit y(x) source. Use Curve differential for parametric or polar sources.");
    result.columns = ["Order", "Coordinate x", "Value", "Formula", "Method", "Estimated error", "Status"];
    result.status = "complete"; result.method = "source derivative rules with checked finite-difference fallback";
    for (const order of [1, 2] as const) {
      const a = analyzeGraph2DDerivative({ document, objectId, x: s.fixedX, order, tolerance: s.tolerance });
      result.rows.push([order, s.fixedX, a.value, a.formula, a.method, a.errorEstimate, a.status]);
      publication(a); if (a.status !== "numerical") result.status = "incomplete";
    }
    const y = evaluateGraph2DExpression(object.expression.ast, { ...variables, x: s.fixedX });
    if (y.ok && s.fixedX >= object.domain.min && s.fixedX <= object.domain.max &&
      (s.fixedX !== object.domain.min || object.domain.includeMin) && (s.fixedX !== object.domain.max || object.domain.includeMax))
      result.targets = result.rows.map(() => pointTarget(`Derivative at x=${s.fixedX}`, { x: s.fixedX, y: y.value }));
  } else if (op === "intervals") {
    if (object.kind !== "explicit-cartesian") return unsupported("Monotonicity and concavity partitions require an explicit y(x) source.");
    if (interval.min >= interval.max) return unsupported("Requested interval does not overlap the authored domain.");
    const critical = analyzeGraph2DCriticalPoints({ document, objectId, interval, maxEvaluations: Math.min(3000, s.maxEvaluations) });
    const a = analyzeGraph2DIntervals({ document, objectId, interval, criticalPoints: critical });
    result.status = a.status === "unavailable" ? "unsupported" : a.status; result.method = "bounded derivative-sign interval partitions";
    result.columns = ["From", "To", "Monotonicity", "Concavity", "Confidence", "Left boundary", "Right boundary"];
    result.rows = a.partitions.map(p => [p.min, p.max, p.monotonicity, p.concavity, p.confidence, p.leftBoundary, p.rightBoundary]);
    result.targets = a.partitions.map(p => ({ label: `${p.monotonicity}, concavity ${p.concavity}`, objectId, interval: { min: p.min, max: p.max } }));
    publication(a); result.warnings.push("Uses the existing 256-cell classification policy and bounded local derivative kernels; the evaluation setting caps its critical-point prepass.");
  } else if (op === "differential") {
    const at = s.fixedX;
    let point: { x: number; y: number } | null = null;
    if (object.kind === "parametric") point = evaluateGraph2DParametric(object, variables, at);
    else if (object.kind === "polar") point = evaluateGraph2DPolar(object, variables, at);
    else if (object.kind === "explicit-cartesian") {
      const y = evaluateGraph2DExpression(object.expression.ast, { ...variables, x: at }); if (y.ok) point = { x: at, y: y.value };
    } else return unsupported("Curve differential requires an explicit, parametric or polar source.");
    if (!point) return unsupported("The requested curve coordinate is undefined or outside its authored domain.");
    const selected = { ...document, selection: { objectId, probe: { objectId, ...point, ...(object.kind === "explicit-cartesian" ? {} : { parameter: at }) } } };
    const a = object.kind === "parametric" ? analyzeGraph2DParametricLocalDifferential(selected) :
      object.kind === "polar" ? analyzeGraph2DPolarLocalDifferential(selected) : analyzeGraph2DLocalDifferential(selected);
    if (!a) return unsupported("No checked differential is available at this source coordinate.");
    result.status = a.state === "regular" || a.state === "differentiable" ? "complete" : "incomplete";
    result.method = a.publication.provenance.operation.algorithm;
    result.columns = ["Coordinate", "x", "y", "Speed / slope", "Curvature", "Tangent", "Normal", "State"];
    result.rows = [[at, a.point?.x ?? null, a.point?.y ?? null, "speed" in a ? a.speed : a.slope, a.curvature,
      typeof a.tangent === "string" ? a.tangent : a.tangent?.equation ?? null,
      typeof a.normal === "string" ? a.normal : a.normal?.equation ?? null, a.state]];
    if (a.point) result.targets = [pointTarget(`Differential at ${object.kind === "polar" ? "θ" : object.kind === "parametric" ? "t" : "x"}=${at}`, a.point)];
    publication(a);
  } else if (op === "parametric-length") {
    if (object.kind !== "parametric") return unsupported("Parametric traversal length requires x(t), y(t). Use Arc length for explicit and polar sources.");
    if (interval.min >= interval.max) return unsupported("Choose an overlapping parameter interval.");
    const a = analyzeGraph2DParametricArcLength({ document, objectId, interval, tolerance: s.tolerance, maxEvaluations: s.maxEvaluations });
    result.id = a.resultId; result.status = a.status; result.method = a.method;
    result.columns = ["From t", "To t", "Length estimate", "Estimated quadrature error", "Speed evaluations", "Status"];
    result.rows = [[interval.min, interval.max, a.value, a.errorEstimate, a.evaluations, a.status]];
    result.targets = a.status === "unsupported" ? [] : [{ label: "Parametric traversal interval", objectId, interval }];
    publication(a);
  } else if (op === "parametric-self-crossings") {
    if (object.kind !== "parametric") return unsupported("Parametric self-crossings require an x(t), y(t) source.");
    if (interval.min >= interval.max || !Number.isFinite(interval.max - interval.min))
      return unsupported("Choose a finite, overlapping parameter interval.");
    const analysis = analyzeGraph2DParametricSelfCrossings({ document, objectId, interval,
      tolerance: s.tolerance, maxEvaluations: s.maxEvaluations });
    result.id = analysis.resultId;
    result.status = analysis.status;
    result.method = analysis.method;
    result.columns = ["First parameter t₁", "Second parameter t₂", "x", "y", "Residual"];
    result.rows = analysis.crossings.map(crossing => [
      crossing.firstParameter, crossing.secondParameter, crossing.x, crossing.y, crossing.residual,
    ]);
    result.targets = analysis.crossings.map(({ x, y }, index) => pointTarget(`Self-crossing ${index + 1}`, { x, y }));
    result.warnings.push(`Effective t interval [${interval.min}, ${interval.max}]. ${analysis.evaluations} parameter evaluations and ${analysis.pairs} chord-pair checks. ${analysis.crossings.length} verified numerical candidates.`);
    publication(analysis);
  } else if (op === "parametric-singularities") {
    if (object.kind !== "parametric") return unsupported("Parametric singularities require an authored x(t), y(t) source.");
    if (interval.min >= interval.max || !Number.isFinite(interval.max - interval.min))
      return unsupported("Choose a finite, overlapping parameter interval.");
    const a = analyzeGraph2DParametricSingularities({ document, objectId, interval, tolerance: s.tolerance, maxEvaluations: s.maxEvaluations });
    result.id = a.resultId; result.status = a.status; result.method = a.method;
    result.columns = ["Classification", "Visit parameters t", "x", "y", "Observed residual (coordinate / speed)", "Contact / cusp order", "Evidence", "Parameter intervals / orientation", "Diagnostics"];
    result.rows = a.events.map(z => [z.kind, z.parameters.length ? z.parameters.slice(0, 64).join(", ") + (z.parameters.length > 64 ? ` … (+${z.parameters.length - 64}; full visits in provenance)` : "") : null,
      z.point?.x ?? null, z.point?.y ?? null, z.residual, z.contactOrder ?? z.cuspOrders?.join(", ") ?? null,
      z.evidence, z.intervals ? z.intervals.map(i => `[${i.min}, ${i.max}]`).join(" ↔ ") + (z.orientation ? ` · ${z.orientation}` : "") : null,
      z.diagnostics.join("; ") || null]);
    result.targets = a.events.map(z => z.point ? pointTarget(z.kind, z.point) :
      { label: "Retraced interval candidate (first visit)", objectId, interval: z.intervals![0]! });
    result.warnings.push(`Algorithm v${a.publication.provenance.operation.algorithmVersion}. Effective t interval ${a.interval.includeMin ? "[" : "("}${a.interval.min}, ${a.interval.max}${a.interval.includeMax ? "]" : ")"}. ${a.coverage.rawEvaluations} raw expression evaluations out of ${s.maxEvaluations}; ${a.coverage.chordPairChecks} chord-pair checks; ${a.events.length} published observations. Multibranch groups summarize visits, not additional isolated points. Retrace Locate frames the first sampled parameter interval.`);
    publication(a);
  } else if (op === "parametric-singularity-loop") {
    if (object.kind !== "parametric") return unsupported("Linked loop measurement requires an authored parametric curve.");
    const a=analyzeGraph2DSingularityLoop(document,objectId,s);
    result.id=a.resultId; result.method=a.method; result.status=a.status;
    result.columns=["From t","To t","Signed area","Area error","Traversal length","Length error","Closure residual","Closure state","Parent classification","Multiplicity","Geometric union area"];
    result.rows=[[a.traversal.entry,a.traversal.exit,a.signed,a.area?.errorEstimate??null,a.length?.value??null,a.length?.errorEstimate??null,a.area?.closureResidual??null,a.area?.closureState??"unavailable",a.event.kind,a.traversal.multiplicity,a.traversal.geometricArea]];
    result.warnings.push(a.traversal.decomposition);
    result.targets=a.status==="complete"?[{label:"Linked closed traversal",objectId,interval:a.interval}]:[];
    publication(a);
  } else if (op === "parametric-area") {
    if (object.kind !== "parametric") return unsupported("Parametric signed loop area requires authored x(t), y(t).");
    const a = analyzeGraph2DParametricSignedArea({ document, objectId, interval: { min: s.min, max: s.max },
      tolerance: s.tolerance, closureTolerance: s.closureTolerance, maxEvaluations: s.maxEvaluations });
    result.id = a.resultId; result.status = a.status; result.method = a.method;
    result.settings = { ...s, closureTolerance: a.closureTolerance };
    result.columns = ["From t", "To t", "Signed area", "Estimated quadrature error", "Closure residual", "Closure tolerance", "Closure state", "Evaluations", "Status"];
    result.rows = [[a.interval.min, a.interval.max, a.value, a.errorEstimate, a.closureResidual, a.closureTolerance, a.closureState, a.evaluations, a.status]];
    result.targets = a.status === "complete" ? [{ label: "Parametric signed loop area interval", objectId, interval: a.interval }] : [];
    publication(a);
  } else if (op === "regression") {
    if (object.kind !== "point-series") return unsupported("Fitting requires a point series and its original checksum-checked table.");
    if (!rows) return unsupported("Original point-table sidecar is missing or unverified. Display samples are never used as fitting data.");
    const model = s.regressionModel ?? "linear";
    const a = analyzeGraph2DRegression({ document, objectId, rows, model, smoothing: s.smoothing ?? .001, maxRows: Math.min(10000, s.maxEvaluations),
      initial: model === "exponential-decay" ? { amplitude: s.fitAmplitude ?? 1, rate: s.fitRate ?? 1 } :
        model === "logistic-growth" ? { capacity: s.fitAmplitude ?? 1, rate: s.fitRate ?? 1, midpoint: s.fitMidpoint ?? 0 } : undefined });
    result.status = "complete"; result.method = a.publication.provenance.operation.algorithm;
    result.columns = ["Row", "x", "Observed y", "Fitted y", "Residual"];
    result.rows = a.residuals.slice(0, 256).map(p => [p.rowId, p.x, p.observed, p.fitted, p.residual]);
    result.targets = a.residuals.slice(0, 256).map(p => pointTarget(`Data ${p.rowId}`, { x: p.x, y: p.observed }));
    result.segments = [{ points: a.curve.map(p => ({ x: p.x, y: p.y })), openStart: false, openEnd: false }];
    publication(a);
    result.warnings.push(`Model ${model}; n=${a.n}; excluded=${a.excluded}; SSE=${a.sse}; residual SD=${a.residualSD}; R²=${a.rSquared ?? "unavailable"}.`,
      `Coefficients (kernel basis): ${a.coefficients.join(", ")}.${"center" in a ? ` z=(x−${a.center})/${a.scale}; coefficients are powers of z.` : ""}`,
      "Report displays the first 256 residual rows; the original checked source table is unchanged. Fitting uses the authored data domain, not the Report interval.");
  } else if (op === "ode") {
    if (object.kind === "time-ode") {
      const a = analyzeGraph2DTimeOdeEvents({ document, objectId, interval: { min: s.min, max: s.max },
        level: s.eventLevel ?? 0, direction: s.eventDirection ?? "both", maxEvaluations: s.maxEvaluations });
      result.id = a.resultId; result.status = a.status; result.method = a.method;
      result.columns = ["Kind", "Trajectory", "Time t", "Plot x = t", "State x(t)", "Detail", "Direction", "Bracket width (t)"];
      result.rows = [["Integration", 1, object.seed.t, object.seed.t, object.seed.x,
        `Requested t [${s.min}, ${s.max}]; achieved t ${a.achievedInterval ? `[${a.achievedInterval.min}, ${a.achievedInterval.max}]` : "unavailable"}; covered t ${a.coveredInterval ? `[${a.coveredInterval.min}, ${a.coveredInterval.max}]` : "unavailable"}; uncovered t ${a.uncoveredIntervals.map(i => `[${i.min}, ${i.max}]`).join(", ") || "none"}; backward ${a.backwardStop}; forward ${a.forwardStop}; crossing filter ${a.direction}; level ${a.level}; ${a.events.length} matching sampled crossings; ${a.status}.`, "not applicable", null],
        ...a.stateBoundaries.map(b => ["State boundary estimate", 1, b.t, b.t, b.state,
          `${b.bound === "min" ? "Lower" : "Upper"} state bound · ${b.method} · bracket t [${b.bracket.min}, ${b.bracket.max}]`,
          b.integrationDirection, b.bracket.max - b.bracket.min]),
        ...a.events.map(e => ["Crossing estimate", 1, e.t, e.t, e.state, e.stateBoundary ? "one-sided state boundary" : e.quality,
          e.direction, e.bracket.max - e.bracket.min])];
      result.targets = a.status === "unsupported" ? [] : [pointTarget("Scalar IVP initial condition", { x: object.seed.t, y: object.seed.x }),
        ...a.stateBoundaries.map(b => pointTarget(`${b.bound === "min" ? "Lower" : "Upper"} state boundary at t=${b.t.toPrecision(6)}`, { x: b.t, y: b.state })),
        ...a.events.map(e => pointTarget(`${e.direction} crossing at t=${e.t.toPrecision(6)}`, { x: e.t, y: e.state }))];
      result.segments = a.segments.slice(); publication(a); return;
    }
    const viewport = { ...document.display.viewport, xScale: undefined, yScale: undefined };
    let artifact: Graph2DSamplingArtifact;
    result.columns = ["Kind", "Branch", "Coordinate / time", "x", "y", "Detail"];
    result.method = "bounded RK4 step-doubling and bracketed sample events";
    let branchIds: number[] = [];
    const add = (kind: string, branch: number, t: number | null, point: { x: number; y: number }, detail: string) => {
      result.rows.push([kind, branch, t, point.x, point.y, detail]); result.targets.push(pointTarget(`${kind} · branch ${branch}`, point));
    };
    if (object.kind === "trajectory") {
      const field = document.source.objects.find(o => o.id === object.sourceFieldId);
      if (field?.kind !== "slope-field") return unsupported("Trajectory slope-field source is missing.");
      const a = sampleGraph2DTrajectory({ object, field, variables, viewport, maxSamples: s.maxEvaluations }); artifact = a;
      add("Integration", 1, object.seed.x, object.seed, `backward ${a.stops.backward}; forward ${a.stops.forward}; ${a.acceptedSteps} accepted / ${a.rejectedSteps} rejected`);
    } else if (object.kind === "phase-portrait") {
      const sampleBudget = Math.floor(s.maxEvaluations * .6);
      const a = sampleGraph2DPhasePortrait({ object, variables, viewport, width: 800, height: 500, maxSamples: sampleBudget, includeAnalysis: false }); artifact = a;
      const phase = analyzeGraph2DPhasePortrait({ object, variables, viewport: { ...viewport, xMin: Math.max(viewport.xMin, interval.min), xMax: Math.min(viewport.xMax, interval.max) },
        width: 800, height: 500, maxEvaluations: s.maxEvaluations - sampleBudget });
      a.orbits.forEach(o => add("Orbit", o.seedIndex + 1, 0, o.seed, `backward ${o.backward}; forward ${o.forward}; ${o.acceptedSteps} accepted / ${o.rejectedSteps} rejected`));
      branchIds = a.orbits.filter(o => o.acceptedSteps > 0).map(o => o.seedIndex + 1);
      phase.equilibria.forEach(p => add("Equilibrium", 0, null, p, `residual ${p.residual}; ${p.linearization.kind}; ${p.linearization.stability}; ${p.linearization.reason ?? "local linearization only"}`));
      result.warnings.push(`Equilibrium scan ${phase.analysis.status}; ${phase.analysis.evaluations} evaluations; ${phase.analysis.unresolved} unresolved candidates. Scan is limited to the requested x interval intersected with the current y view. Linear centers do not prove nonlinear stability or periodicity.`);
      if (phase.analysis.status !== "complete") result.status = "incomplete";
    } else return unsupported("ODE analysis requires a time ODE, linked trajectory or phase portrait.");
    const incomplete = result.status === "incomplete" || !artifact.converged;
    result.status = incomplete ? "incomplete" : "complete";
    result.segments = artifact.segments.slice();
    let events = 0;
    artifact.segments.forEach((segment, branch) => {
      let previousCoordinate: number | null = null;
      for (let i = 1; i < segment.points.length && events < 128; i++) {
        const a = segment.points[i - 1]!, b = segment.points[i]!, level = s.eventLevel ?? 0;
        const da = a.y - level, db = b.y - level;
        if (da === db || da * db > 0) continue;
        const f = -da / (db - da), x = a.x + f * (b.x - a.x), t = object.kind === "phase-portrait" ?
          a.parameter !== undefined && b.parameter !== undefined ? a.parameter + f * (b.parameter - a.parameter) : null : x;
        if (object.kind !== "phase-portrait" && (x < interval.min || x > interval.max) || t === previousCoordinate) continue;
        add("Crossing estimate", branchIds[branch] ?? branch + 1, t, { x, y: level }, `y=${level}; bracket span ${Math.abs((b.parameter ?? b.x) - (a.parameter ?? a.x))}; linear interpolation`);
        previousCoordinate = t; events++;
      }
    });
    result.warnings.push(`Integration: ${artifact.samplesEvaluated} kernel evaluations. Crossing events are interpolated sample observations, capped at 128; tangencies and events between samples may be missed. Bracket span is not a certified event-time error. RK4 uses its existing local 10⁻⁶ policy; Report tolerance does not override it.`);
    artifact.diagnostics.forEach(d => result.warnings.push(`${d.code}: ${d.count}`));
  } else if (op === "sweep-metrics") {
    if (object.kind !== "explicit-cartesian" || interval.min >= interval.max) return unsupported("Measurement sweeps require an explicit function and overlapping bounds.");
    const control = document.source.variables.find(p => p.name === s.parameter)?.control;
    const budget = Math.floor(s.maxEvaluations / s.samples), metric = s.sweepMetric ?? "integral";
    if (!control || s.parameterMin < control.min || s.parameterMax > control.max || budget < 64)
      return unsupported("Choose a saved parameter range and at least 64 work units per sweep sample. Reduce samples or raise the budget.");
    result.columns = [s.parameter, metric, "Estimated error", "Status"]; result.status = "complete";
    result.method = `bounded parameter sweep of ${metric}`;
    let points: { x: number; y: number }[] = [];
    for (let i = 0; i < s.samples; i++) {
      const parameter = s.parameterMin + (s.parameterMax - s.parameterMin) * i / (s.samples - 1);
      const frame = previewGraph2DParameterValues(document, { [s.parameter]: parameter });
      const a = metric === "zero-count" ? analyzeGraph2DCriticalPoints({ document: frame, objectId, interval, maxEvaluations: budget }) :
        metric === "arc-length" ? analyzeGraph2DArcLength({ document: frame, objectId, interval, maxEvaluations: budget, tolerance: s.tolerance }) :
          analyzeGraph2DIntegral({ document: frame, objectId, interval, maxEvaluations: budget, tolerance: s.tolerance, mode: "signed" });
      const value = "candidates" in a ? a.candidates.filter(c => c.kind === "zero").length : a.value;
      result.rows.push([parameter, value, "errorEstimate" in a ? a.errorEstimate : null, a.status]);
      if (a.status !== "complete") result.status = "incomplete";
      if (value !== null && a.status === "complete") points.push({ x: parameter, y: value });
      else { if (points.length) result.segments.push({ points, openStart: false, openEnd: true }); points = []; }
    }
    if (points.length) result.segments.push({ points, openStart: false, openEnd: false });
    result.warnings.push(`Effective authored x interval [${interval.min}, ${interval.max}]; parameter ${s.parameter} (${control.unit || "unit unspecified"}). ${budget} work units/sample. Zero counts are bounded candidate counts, not proofs; incomplete samples are omitted from the curve. Report curves connect finite samples only.`);
  } else unsupported("Workspace evidence is imported from checked current results, not recomputed through this operation.");
  result.warnings = [...new Set(result.warnings)];
}
