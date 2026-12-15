import { useEffect } from "react";
import type { Graph2DCalculusInterval, Graph2DCalculusPreview, Graph2DDocument, Graph2DExplicitObject } from "@math3d/core";
import { downloadGraph2DResultJson } from "./downloadGraph2DResultJson";

export type CalculusBoundaryDrag = (boundary: number, x: number) => void;
export type CalculusLabProps = Readonly<{
  document: Graph2DDocument;
  object: Graph2DExplicitObject;
  onPreview: (preview: Graph2DCalculusPreview | null, onBoundaryDrag?: CalculusBoundaryDrag) => void;
}>;
export const calculusNumber = (text: string) => text.trim() ? Number(text) : NaN;
export const displayCalculusNumber = (value: number | null | undefined) => value == null || !Number.isFinite(value) ?
  "Unavailable" : value !== 0 && Math.abs(value) < 0.001 ? value.toExponential(3) : String(Number(value.toPrecision(8)));

export function checkedCalculus<T>(compute: () => T): Readonly<{ result: T; error?: never } | { result?: never; error: string }> {
  try { return { result: compute() }; }
  catch (error) { return { error: (error as Error).message }; }
}

export function useCalculusPreview(preview: Graph2DCalculusPreview | null, onPreview: CalculusLabProps["onPreview"],
  onBoundaryDrag?: CalculusBoundaryDrag) {
  useEffect(() => {
    onPreview(preview, onBoundaryDrag);
    return () => onPreview(null);
  }, [preview, onPreview, onBoundaryDrag]);
}

export function calculusDefaultBounds(domain: Graph2DCalculusInterval, left: number, right: number) {
  const min = Math.max(left, domain.min), max = Math.min(right, domain.max);
  return min < max ? { min: String(min), max: String(max) } : { min: String(domain.min), max: String(domain.max) };
}

export function CalculusField({ label, value, onChange, min, max, step = "any" }: {
  label: string; value: string; onChange: (value: string) => void; min?: number; max?: number; step?: number | "any";
}) {
  return <label className="graph2d-calculus-field">{label}
    <input type="number" value={value} min={min} max={max} step={step} onChange={event => onChange(event.target.value)} />
  </label>;
}

export function CalculusSliderField({ label, value, domain, onChange }: {
  label: string; value: string; domain: Graph2DCalculusInterval; onChange: (value: string) => void;
}) {
  const { min, max } = domain;
  const step = (max - min) / 1000;
  const number = calculusNumber(value);
  return <div className="graph2d-calculus-slider">
    <CalculusField label={label} value={value} onChange={onChange} min={min} max={max} />
    <input type="range" aria-label={`${label} slider`} min={min} max={max}
      step={step > 0 && Number.isFinite(step) ? Number(step.toPrecision(8)) : "any"}
      disabled={!Number.isFinite(step)} value={Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : min}
      onChange={event => onChange(event.target.value)} />
  </div>;
}

export function CalculusExport({ name, document, object, value }: {
  name: string; document: Graph2DDocument; object: Graph2DExplicitObject; value: unknown;
}) {
  return <button type="button" onClick={() => downloadGraph2DResultJson(`math3d-${name}.json`, {
    format: "math3d.graph2d-calculus.v1", analysis: name, source: document.identity,
    objectId: object.id, expression: object.expression.source, parameters: document.source.variables, result: value,
  })}>Export JSON</button>;
}
