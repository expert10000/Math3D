import { useMemo, useState } from "react";
import { evaluateGraph2DExpression, evaluateGraph2DParametric, renderGraph2DDocumentPreview } from "@math3d/core";
import type { RevolutionGraphSource } from "../projects/revolutionGraphSource";

type HistoricalSource = Extract<RevolutionGraphSource, { status: "historical" }>;

function profilePoint(graph: HistoricalSource["graph"], profile: HistoricalSource["profile"], parameter: number) {
  const variables = Object.fromEntries(graph.source.variables.map(value => [value.name, value.value]));
  if (profile.kind === "parametric") return evaluateGraph2DParametric(profile, variables, parameter);
  const { min, max, includeMin, includeMax } = profile.domain;
  if (!Number.isFinite(parameter) || parameter < min || parameter > max ||
    (parameter === min && !includeMin) || (parameter === max && !includeMax)) return null;
  const value = evaluateGraph2DExpression(profile.expression.ast, { ...variables, x: parameter });
  return value.ok ? { x: parameter, y: value.value } : null;
}

function RecordedProfile({ graph, profile }: HistoricalSource) {
  const { min, max, includeMin } = profile.domain;
  const [parameter, setParameter] = useState(String(includeMin ? min : min + (max - min) / 2));
  const point = parameter.trim() ? profilePoint(graph, profile, Number(parameter)) : null;
  const image = useMemo(() => {
    const objects = graph.display.objects.map(style => ({ ...style, visible: style.objectId === profile.id }));
    try {
      const { svg } = renderGraph2DDocumentPreview({ ...graph, display: { ...graph.display, objects } }, profile.label);
      return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    }
    catch { return null; }
  }, [graph, profile]);
  return <section aria-label="Recorded Graph profile">
    <p>{profile.label} · Graph revision {graph.identity.revision} · Read-only</p>
    {image && <img src={image} alt={`${profile.label} at its recorded revision`} width={320} height={180}
      style={{ maxWidth: "100%", height: "auto" }} />}
    <label>Recorded profile parameter <input type="number" step="any" min={min} max={max} value={parameter}
      onChange={event => setParameter(event.currentTarget.value)} /></label>
    <output aria-label="Recorded profile point">{point ?
      `(${[point.x, point.y].map(value => Number(value.toPrecision(8))).join(", ")})` : "Point unavailable at this parameter."}</output>
  </section>;
}

export function RevolutionGraphSourcePanel({ revision, onOpen }: { revision: number; onOpen: () => RevolutionGraphSource }) {
  const [inspection, setInspection] = useState<Exclude<RevolutionGraphSource, { status: "current" }> | null>(null);
  return <>
    <button type="button" onClick={() => {
      const source = onOpen();
      setInspection(source.status === "current" ? null : source);
    }}>Open source Graph</button>
    {inspection?.status === "historical" && <RecordedProfile key={inspection.graph.identity.structuralHash} {...inspection} />}
    {inspection?.status === "unavailable" && <p role="status">Recorded Graph revision {revision} is unavailable.</p>}
  </>;
}
