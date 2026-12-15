import { useState } from "react";
import { conicName, motionOperations, triangleOperations, validDynamicRecipe, type DynamicRecipe } from "../geometry/dynamicConstructions";
import { createDynamicConstruction, triangleLabels } from "../geometry/dynamicConstructionExamples";
import type { ConstructionGraphResult, ConstructionNode, ConstructionObjectSummary } from "../geometry/problemGraph";
import "./GeometryDynamicConstructionsPanel.css";

type Props = {
  nodes: ConstructionNode[];
  solved: ConstructionGraphResult;
  onAdd: (nodes: ConstructionNode[], selected: string) => void;
  onMotion: (id: string, phase: number, gesture: "start" | "change" | "end" | "cancel") => void;
};

const groups = ["Triangle", "Conic", "Transform", "Locus"] as const;
const transforms = ["rotation", "reflection", "scaling", "affine", "projective"] as const;
const motionLabels = { segment: "Along a segment", orbit: "Orbit", cycloid: "Cycloid", epicycloid: "Epicycloid" };
const titleCase = (value: string) => value[0].toUpperCase() + value.slice(1);
const readNumber = (value: string) => value.trim() ? Number(value) : NaN;

export function GeometryDynamicConstructionsPanel({ nodes, solved, onAdd, onMotion }: Props) {
  const [group, setGroup] = useState<typeof groups[number]>("Triangle");
  const [pick, setPick] = useState<Record<string, string>>({});
  const [triangle, setTriangle] = useState<typeof triangleOperations[number] | "all">("all");
  const [eccentricity, setEccentricity] = useState("0.6");
  const [transform, setTransform] = useState<typeof transforms[number]>("rotation");
  const [angle, setAngle] = useState("65");
  const [scale, setScale] = useState("1.5");
  const [matrices, setMatrices] = useState({ affine: "1 0.4 1  0 1 0", projective: "1 0 0  0 1 0  0.15 0 1" });
  const [motion, setMotion] = useState<typeof motionOperations[number]>("segment");
  const [ratio, setRatio] = useState("3");
  const [trace, setTrace] = useState<"locus" | "envelope">("locus");
  const points = solved.objects.filter((object) => object.type === "point" && object.valid);
  const lines = solved.objects.filter((object) => object.type === "line" && object.valid);
  const drivers = nodes.filter((node) => node.type === "dynamic" && node.recipe.kind === "motion");
  const driverOptions = drivers.map((node) => ({ id: node.id, label: node.label ?? node.id }));

  const value = (key: string, list: readonly { id: string }[], initial = 0) =>
    list.some((item) => item.id === pick[key]) ? pick[key] : list[initial]?.id ?? "";
  const picker = (key: string, label: string, list: readonly Pick<ConstructionObjectSummary, "id" | "label">[], initial = 0) => (
    <label key={key}>
      {label}
      <select value={value(key, list, initial)} onChange={(event) => {
        const id = event.currentTarget.value;
        setPick((previous) => ({ ...previous, [key]: id }));
      }}>
        <option value="">Select an object</option>
        {list.map((object) => (
          <option value={object.id} key={object.id}>{object.label === object.id ? object.id : `${object.label} (${object.id})`}</option>
        ))}
      </select>
    </label>
  );
  const build = (fn: (construction: ReturnType<typeof createDynamicConstruction>) => string) => {
    const construction = createDynamicConstruction(nodes.map((node) => node.id));
    const selected = fn(construction);
    onAdd(construction.nodes, selected);
  };
  const a = value("triangleA", points), b = value("triangleB", points, 1), c = value("triangleC", points, 2);
  const canBuildTriangle = Boolean(a && b && c && new Set([a, b, c]).size === 3);
  const e = readNumber(eccentricity);
  const conic: DynamicRecipe = { kind: "conic", focus: value("focus", points), directrix: value("directrix", lines), eccentricity: e };
  const point = value("source", points);
  let transformation: DynamicRecipe;
  if (transform === "reflection") {
    transformation = { kind: "transform", operation: transform, point, axis: value("axis", lines) };
  } else if (transform === "rotation" || transform === "scaling") {
    transformation = {
      kind: "transform", operation: transform, point, pivot: value("pivot", points, 1),
      amount: readNumber(transform === "rotation" ? angle : scale),
    };
  } else {
    const entries = matrices[transform].trim().split(/[\s,]+/).map(readNumber);
    const [a, b, c, d, e, f, g, h, i] = entries;
    transformation = { kind: "transform", operation: transform, point, matrix: [
      a, b, c, d, e, f,
      transform === "affine" && entries.length === 6 ? 0 : g,
      transform === "affine" && entries.length === 6 ? 0 : h,
      transform === "affine" && entries.length === 6 ? 1 : entries.length === 9 ? i : NaN,
    ] };
  }
  const motionRecipe: DynamicRecipe = {
    kind: "motion", operation: motion, origin: value("origin", points),
    guide: value("guide", points, 1), phase: 0.25,
    ...(motion === "epicycloid" ? { ratio: readNumber(ratio) } : {}),
  };
  const traceTargets = trace === "locus" ? points : lines;
  const driverId = value("driver", driverOptions, driverOptions.length - 1);
  const targetId = value(`target-${trace}`, traceTargets, trace === "locus" ? traceTargets.findIndex(({ id }) => id === driverId) : traceTargets.length - 1);

  return (
    <details className="geometry-dynamic">
      <summary>Dynamic constructions</summary>
      <div className="geometry-dynamic__body">
        <div className="geometry-dynamic__actions" role="group" aria-label="Construction family">
          {groups.map((entry) => (
            <button type="button" key={entry} aria-pressed={group === entry} onClick={() => setGroup(entry)}>{entry}</button>
          ))}
        </div>
        {group === "Triangle" && <>
          <div className="geometry-dynamic__fields">
            {picker("triangleA", "Vertex A", points)}
            {picker("triangleB", "Vertex B", points, 1)}
            {picker("triangleC", "Vertex C", points, 2)}
            <label>Construction
              <select value={triangle} onChange={(event) => setTriangle(event.currentTarget.value as typeof triangle)}>
                <option value="all">All triangle relationships</option>
                {triangleOperations.map((operation) => <option key={operation} value={operation}>{triangleLabels[operation]}</option>)}
              </select>
            </label>
          </div>
          <div className="geometry-dynamic__actions">
            <button type="button" disabled={!canBuildTriangle} onClick={() => build((batch) => batch.triangle(a, b, c, triangle === "all" ? undefined : triangle))}>Add triangle construction</button>
            <button type="button" onClick={() => build((batch) => batch.triangleExample())}>Add triangle example</button>
          </div>
        </>}
        {group === "Conic" && <>
          <div className="geometry-dynamic__fields">
            {picker("focus", "Focus", points)}
            {picker("directrix", "Directrix", lines)}
            <label>Eccentricity
              <input type="number" step="any" min="0" value={eccentricity} onChange={(event) => setEccentricity(event.currentTarget.value)} />
            </label>
          </div>
          <div className="geometry-dynamic__actions">
            <button type="button" disabled={!validDynamicRecipe(conic)} onClick={() => build((batch) => batch.dynamic("Conic", undefined, conic))}>
              {Number.isFinite(e) && e > 0 ? `Add ${conicName(e).toLowerCase()}` : "Add conic"}
            </button>
            {[0.6, 1, 1.5].map((example) => (
              <button type="button" key={example} onClick={() => {
                setEccentricity(String(example));
                build((batch) => batch.conicExample(example));
              }}>{conicName(example)} example</button>
            ))}
          </div>
        </>}
        {group === "Transform" && <>
          <div className="geometry-dynamic__fields">
            <label>Transformation
              <select value={transform} onChange={(event) => setTransform(event.currentTarget.value as typeof transform)}>
                {transforms.map((entry) => <option key={entry} value={entry}>{titleCase(entry)}</option>)}
              </select>
            </label>
            {picker("source", "Source point", points)}
            {transform === "reflection" && picker("axis", "Reflection axis", lines)}
            {(transform === "rotation" || transform === "scaling") && picker("pivot", "Pivot", points, 1)}
            {transform === "rotation" && <label>Angle (degrees)<input type="number" step="any" value={angle} onChange={(event) => setAngle(event.currentTarget.value)} /></label>}
            {transform === "scaling" && <label>Scale factor<input type="number" step="any" value={scale} onChange={(event) => setScale(event.currentTarget.value)} /></label>}
            {(transform === "affine" || transform === "projective") && (
              <label>{transform === "affine" ? "2 × 3 affine matrix, row order" : "3 × 3 projective matrix, row order"}
                <input value={matrices[transform]} onChange={(event) => {
                  const matrix = event.currentTarget.value;
                  setMatrices((previous) => ({ ...previous, [transform]: matrix }));
                }} />
              </label>
            )}
          </div>
          <div className="geometry-dynamic__actions">
            <button type="button" disabled={!validDynamicRecipe(transformation)} onClick={() => build((batch) => batch.dynamic("Image", undefined, transformation))}>Transform point in XY</button>
            <button type="button" onClick={() => build((batch) => batch.transformExample())}>Add rotation example</button>
          </div>
        </>}
        {group === "Locus" && <>
          <div className="geometry-dynamic__fields">
            <label>Motion
              <select value={motion} onChange={(event) => setMotion(event.currentTarget.value as typeof motion)}>
                {motionOperations.map((operation) => <option key={operation} value={operation}>{motionLabels[operation]}</option>)}
              </select>
            </label>
            {picker("origin", "Origin", points)}
            {picker("guide", "Guide point", points, 1)}
            {motion === "epicycloid" && <label>Fixed to rolling radius ratio<input type="number" step="any" min="1" max="32" value={ratio} onChange={(event) => setRatio(event.currentTarget.value)} /></label>}
          </div>
          <div className="geometry-dynamic__actions">
            <button type="button" disabled={!validDynamicRecipe(motionRecipe) || motionRecipe.origin === motionRecipe.guide} onClick={() => build((batch) => batch.motion(motionRecipe))}>Add moving point</button>
            <button type="button" onClick={() => build((batch) => batch.curveExample("cycloid"))}>Cycloid example</button>
            <button type="button" onClick={() => build((batch) => batch.curveExample("epicycloid"))}>Epicycloid example</button>
            <button type="button" onClick={() => build((batch) => batch.envelopeExample())}>Envelope example</button>
            <button type="button" onClick={() => build((batch) => batch.linkageExample())}>Linkage example</button>
          </div>
          {drivers.length > 0 && <>
            <div className="geometry-dynamic__fields">
              <label>Trace type
                <select value={trace} onChange={(event) => setTrace(event.currentTarget.value as typeof trace)}>
                  <option value="locus">Point locus</option>
                  <option value="envelope">Line envelope</option>
                </select>
              </label>
              {picker("driver", "Driver", driverOptions, driverOptions.length - 1)}
              {picker(`target-${trace}`, "Target", traceTargets, traceTargets.findIndex(({ id }) => id === targetId))}
            </div>
            <div className="geometry-dynamic__actions">
              <button type="button" disabled={!driverId || !targetId} onClick={() => build((batch) => batch.trace(driverId, targetId, trace))}>Add {trace}</button>
            </div>
            {drivers.map((node) => {
              if (node.type !== "dynamic" || node.recipe.kind !== "motion") return null;
              const { phase } = node.recipe;
              return <label className="geometry-dynamic__phase" key={node.id}>
                <span>{node.id} · {motionLabels[node.recipe.operation]} position</span>
                <input type="range" min="0" max="1" step="0.005" value={phase}
                  onPointerDown={(event) => {
                    event.currentTarget.setPointerCapture(event.pointerId);
                    onMotion(node.id, Number(event.currentTarget.value), "start");
                  }}
                  onPointerUp={(event) => onMotion(node.id, Number(event.currentTarget.value), "end")}
                  onPointerCancel={(event) => onMotion(node.id, Number(event.currentTarget.value), "cancel")}
                  onLostPointerCapture={(event) => onMotion(node.id, Number(event.currentTarget.value), "end")}
                  onBlur={(event) => onMotion(node.id, Number(event.currentTarget.value), "end")}
                  onChange={(event) => onMotion(node.id, Number(event.currentTarget.value), "change")} />
                <output>{Math.round(phase * 100)}%</output>
              </label>;
            })}
          </>}
        </>}
      </div>
    </details>
  );
}
