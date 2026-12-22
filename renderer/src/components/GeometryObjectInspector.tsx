import { PlaneInspector } from "./PlaneInspector";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { GEOMETRY_OBJECT_REGISTRY, type GeometryObject, type GeometryObjectMaterial, type GeometryObjectTransform, type GeometryParamDef } from "../geometry/proceduralObjects";
import type { GeometryInvariant, inspectGeometryDefinition } from "../geometry/objectInspector";
import { isGeometryScenePoint, type SceneExplorerEntry, type SceneExplorerLink } from "../geometry/sceneExplorer";
import type { Vec3 } from "../geometry/types";
import "./geometryObjectInspector.css";

const primaryTabs = [
  ["properties", "Properties"], ["transform", "Transform"], ["appearance", "Appearance"],
  ["mathematics", "Mathematics"], ["analysis", "Analysis"], ["provenance", "Dependencies"], ["history", "History"],
] as const;
const advancedTabs = [["selection", "Selection tools"], ["actions", "Context actions"], ["diagnostics", "Diagnostics"], ["geometry", "Mesh details"]] as const;
export type GeometryObjectInspectorTab = (typeof primaryTabs | typeof advancedTabs)[number][0];
const tabId = (tab: GeometryObjectInspectorTab) => `geometry-right-panel-tab-${tab === "provenance" ? "dependencies" : tab}`;
const axes = ["x", "y", "z"] as const;
const numeric = new Intl.NumberFormat(undefined, { maximumFractionDigits: 6, minimumFractionDigits: 6 });

export function GeometryInspectorNavigation({ tab, onChange, header }: {
  tab: GeometryObjectInspectorTab; onChange: (tab: GeometryObjectInspectorTab) => void; header: ReactNode;
}) {
  const advanced = useRef<HTMLDetailsElement>(null);
  useLayoutEffect(() => {
    if (advanced.current && advancedTabs.some(([id]) => id === tab)) {
      advanced.current.open = true;
    }
  }, [tab]);

  return <header className="geometry-object-inspector-header">
    <h2>Inspector</h2>
    {header}
    <div className="geometry-object-inspector-tabs" role="tablist" aria-label="Object inspector">
      {primaryTabs.map(([id, label], index) => <button key={id} type="button" role="tab"
        id={tabId(id)} data-testid={tabId(id)} aria-controls="geometry-object-inspector-content"
        aria-selected={tab === id} tabIndex={tab === id || (index === 0 && advancedTabs.some(([advanced]) => advanced === tab)) ? 0 : -1}
        onClick={() => onChange(id)}
        onKeyDown={event => {
          const next = event.key === "ArrowRight" ? (index + 1) % primaryTabs.length
            : event.key === "ArrowLeft" ? (index + primaryTabs.length - 1) % primaryTabs.length
            : event.key === "Home" ? 0 : event.key === "End" ? primaryTabs.length - 1 : null;
          if (next === null) return;
          event.preventDefault();
          const destination = primaryTabs[next][0];
          onChange(destination);
          document.getElementById(tabId(destination))?.focus();
        }}>{label}</button>)}
    </div>
    <details ref={advanced} className="geometry-object-inspector-advanced" data-testid="geometry-inspector-advanced">
      <summary>Advanced</summary>
      <div className="geometry-object-inspector-buttons">
        {advancedTabs.map(([id, label]) => <button key={id} type="button" id={tabId(id)} data-testid={tabId(id)}
          aria-pressed={tab === id} onClick={() => onChange(id)}>{label}</button>)}
      </div>
    </details>
  </header>;
}

export function GeometryInspectorSection({ title, children, testId }: { title: string; children: ReactNode; testId?: string }) {
  return <section className="geometry-object-inspector-section" data-testid={testId}><h3>{title}</h3>{children}</section>;
}

export function GeometryInspectorFacts({ rows }: { rows: readonly { label: string; value: ReactNode }[] }) {
  return <dl className="geometry-object-inspector-facts">
    {rows.map(({ label, value }) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
  </dl>;
}

function NumberField({ label, value, onChange, min, max, step = "any" }: {
  label: string; value: number; onChange: (value: number) => void; min?: number; max?: number; step?: number | "any";
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return <label className="geometry-object-inspector-field">{label}
    <input type="number" value={draft ?? value} min={min} max={max} step={step} onChange={event => setDraft(event.currentTarget.value)}
      onBlur={event => {
        const next = event.currentTarget.valueAsNumber;
        if (Number.isFinite(next) && next !== value) onChange(Math.min(max ?? Infinity, Math.max(min ?? -Infinity, next)));
        setDraft(null);
      }}
      onKeyDown={event => {
        if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); }
        if (event.key === "Escape") { event.currentTarget.value = String(value); event.currentTarget.blur(); }
      }} />
  </label>;
}

function ParameterField({ definition, value, onChange }: {
  definition: GeometryParamDef; value: number | boolean | string | undefined; onChange: (value: number | boolean | string) => void;
}) {
  const { label, kind, options, min, max, step } = definition;
  if (kind === "toggle") return <label className="geometry-object-inspector-checkbox">
    <input type="checkbox" checked={Boolean(value)} onChange={event => onChange(event.currentTarget.checked)} />{label}
  </label>;
  if (kind === "select") return <label className="geometry-object-inspector-field">{label}
    <select value={String(value ?? "")} onChange={event => onChange(event.currentTarget.value)}>
      {options?.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  </label>;
  return <NumberField label={label} value={Number(value ?? 0)} min={min} max={max} step={step}
    onChange={next => onChange(step === 1 ? Math.round(next) : next)} />;
}

export function GeometryInspectorDefinition({ entry, object, centre, diameter, locked, onPosition, onParameter, drafts, applyParameters, representation, more }: {
  entry: SceneExplorerEntry | null; object: GeometryObject | null; centre?: Vec3; diameter?: number; locked?: boolean;
  onPosition?: (axis: keyof Vec3, value: number) => void; onParameter?: (key: string, value: number | boolean | string) => void;
  drafts?: GeometryObject["params"]; applyParameters?: () => void;
  representation?: ReactNode; more?: ReactNode;
}) {
  if (!entry) return <p className="geometry-object-inspector-empty">Select an object in the scene to inspect its definition.</p>;
  const registry = object && GEOMETRY_OBJECT_REGISTRY[object.type];
  const sphere = object?.type === "sphere" && !isGeometryScenePoint(object);
  const scaledRadius = Boolean(object && sphere && diameter != null && Number(object.params.radius ?? 1) * 2 !== diameter);
  const parameters = registry?.params.filter(parameter => object && !isGeometryScenePoint(object)
    && (object.type !== "sphere" || parameter.id === "radius")) ?? [];
  const field = (definition: GeometryParamDef) => object && <ParameterField key={definition.id}
    definition={definition.id === "radius" && scaledRadius
      ? { ...definition, label: "Definition radius" } : definition}
    value={drafts?.[definition.id] ?? object.params[definition.id] ?? registry?.defaultParams[definition.id]}
    onChange={value => onParameter?.(definition.id, value)} />;
  return <>
    <GeometryInspectorSection title="Definition" testId="geometry-properties-selected-object">
      <div className="geometry-object-inspector-formula" data-testid="geometry-inspector-object-definition">{entry.definition}</div>
      {entry.value && entry.value !== entry.definition && <p>{entry.value}</p>}
      <fieldset disabled={locked} className="geometry-object-inspector-fields">
        {centre && axes.map(axis => <NumberField key={axis} label={`Centre ${axis.toUpperCase()}`} value={centre[axis]}
          onChange={value => onPosition?.(axis, value)} />)}
        {parameters.map(field)}
        {object?.type === "sphere" && sphere && <details>
          <summary>Tessellation settings</summary>
          {GEOMETRY_OBJECT_REGISTRY.sphere.params.filter(parameter => parameter.id !== "radius").map(parameter =>
            field({ ...parameter, label: parameter.id === "widthSegments" ? "Longitude segments" : "Latitude segments" }))}
        </details>}
        {applyParameters && <button type="button" disabled={!drafts} onClick={applyParameters}>Apply parameters</button>}
      </fieldset>
      {diameter != null && <GeometryInspectorFacts rows={[
        ...(scaledRadius ? [{ label: "World radius", value: diameter / 2 }] : []),
        { label: "Diameter", value: diameter },
      ]} />}
    </GeometryInspectorSection>
    {sphere && <PlaneInspector key={String(object.params.radius)} source={"Sphere[" + Number(object.params.radius ?? 1) + "]"} />}
    {object?.type === "torus" && Number(object.params.arc ?? 2*Math.PI) === 2*Math.PI &&
      <PlaneInspector key={JSON.stringify(object.params)} source={"Torus[" + [Number(object.params.radius ?? 1),Number(object.params.tube ?? .35)].join(",") + "]"} />}
    {representation}
    {more}
  </>;
}

export function GeometryInspectorTransform({ transform, locked, patch, space, onSpace, uniformScale, onUniformScale }: {
  transform: GeometryObjectTransform; locked: boolean; patch: (key: keyof GeometryObjectTransform, axis: keyof Vec3, value: number) => void;
  space: "world" | "local" | "parent"; onSpace: (space: "world" | "local" | "parent") => void;
  uniformScale: boolean; onUniformScale: (value: boolean) => void;
}) {
  return <GeometryInspectorSection title="Transform">
    <label className="geometry-object-inspector-field">Handle coordinates
      <select value={space} onChange={event => onSpace(event.currentTarget.value as typeof space)}>
        <option value="world">World</option><option value="local">Object local</option><option value="parent">Parent</option>
      </select>
    </label>
    {([["position", "World position"], ["rotation", "Rotation (°)"], ["scale", "Local scale"]] as const).map(([key, title]) =>
      <fieldset key={key} className="geometry-object-inspector-fields geometry-object-inspector-axis-fields" disabled={locked}>
        <legend>{title}</legend>
        {axes.map(axis => <NumberField key={axis} label={`${title} ${axis.toUpperCase()}`} value={transform[key][axis]}
          min={key === "scale" ? 0.000001 : undefined} onChange={value => patch(key, axis, value)} />)}
      </fieldset>)}
    <label className="geometry-object-inspector-checkbox"><input type="checkbox" checked={uniformScale} disabled={locked}
      onChange={event => onUniformScale(event.currentTarget.checked)} />Uniform scale</label>
  </GeometryInspectorSection>;
}

export function GeometryInspectorAppearance({ entry, material, onMaterial, onColor, onLabel, onVisible }: {
  entry: SceneExplorerEntry; material?: GeometryObjectMaterial; onMaterial: (patch: GeometryObjectMaterial) => void;
  onColor: (color: string) => void; onLabel: () => void; onVisible: () => void;
}) {
  return <GeometryInspectorSection title="Appearance">
    <fieldset className="geometry-object-inspector-fields" disabled={entry.locked}>
      <label className="geometry-object-inspector-field">Material color
        <input aria-label="Material color" type="color" value={entry.color} onChange={event => onColor(event.currentTarget.value)} />
      </label>
      {material && (["opacity", "roughness", "metalness"] as const).map(key =>
        <NumberField key={key} label={key[0].toUpperCase() + key.slice(1)} value={material[key] ?? 1}
          min={0} max={1} step={0.05} onChange={value => onMaterial({ [key]: value })} />)}
      <label className="geometry-object-inspector-checkbox"><input type="checkbox" checked={entry.visible} onChange={onVisible} />Visible in scene</label>
      <label className="geometry-object-inspector-checkbox"><input type="checkbox" checked={entry.showLabel} onChange={onLabel} />Show label</label>
    </fieldset>
  </GeometryInspectorSection>;
}

export function GeometryInspectorMathematics({ definition, data, representation, actions }: {
  definition: string; data: ReturnType<typeof inspectGeometryDefinition>; representation?: ReactNode; actions?: ReactNode;
}) {
  return <>
    <GeometryInspectorSection title="Mathematical representation">
      <div className="geometry-object-inspector-formula" data-testid="geometry-inspector-equation">{data.equation ?? definition}</div>
      {data.derivatives.length > 0 && <GeometryInspectorFacts rows={data.derivatives} />}
    </GeometryInspectorSection>
    {data.invariants.length > 0 && <GeometryInspectorInvariants invariants={data.invariants} />}
    {representation}
    {actions}
  </>;
}

export function GeometryInspectorInvariants({ invariants }: { invariants: readonly GeometryInvariant[] }) {
  return <GeometryInspectorSection title="Geometric properties">
    <table className="geometry-object-inspector-invariants" data-testid="geometry-inspector-invariants">
      <thead><tr><th scope="col">Property</th><th scope="col">Exact</th><th scope="col">Numerical</th></tr></thead>
      <tbody>{invariants.map(row => <tr key={row.label}><th scope="row">{row.label}</th><td>{row.exact}</td>
        <td>{row.label.startsWith("Euler characteristic") ? row.value : numeric.format(row.value)}</td></tr>)}</tbody>
    </table>
  </GeometryInspectorSection>;
}

export function GeometryInspectorDependencies({ inputs, outputs, canOpen, onOpen, constraintEditor }: {
  inputs: readonly SceneExplorerLink[]; outputs: readonly SceneExplorerLink[];
  canOpen: (id: string) => boolean; onOpen: (id: string) => void; constraintEditor?: ReactNode;
}) {
  return <>
    {([["Inputs", inputs, "No scene inputs."], ["Derived objects and results", outputs, "No dependent scene objects or results."]] as const)
      .map(([label, links, empty]) => <GeometryInspectorSection key={label} title={label}>
        {links.length ? <ul className="geometry-object-inspector-links">{links.map(link =>
          <li key={`${link.id}:${link.reference ?? ""}`}>
            {canOpen(link.id) ? <button type="button" onClick={() => onOpen(link.id)}>{link.label}</button> : <strong>{link.label}</strong>}
            <span>{link.reference ? `${link.reference} · ` : ""}{link.relation.replaceAll("-", " ")}</span>
          </li>)}</ul> : <p>{empty}</p>}
      </GeometryInspectorSection>)}
    {constraintEditor}
  </>;
}

export function GeometryInspectorHistory({ operations, revision, children }: {
  operations: readonly { id: string; label: string; at: number; operationParameters: string | null; changeSummary: string }[];
  revision?: number; children?: ReactNode;
}) {
  return <GeometryInspectorSection title="Object history">
    {revision != null && <p>Source revision {revision}</p>}
    {operations.length ? <ol className="geometry-object-inspector-links">
      {operations.map(operation => <li key={operation.id}>
        <strong>{operation.label}</strong>
        <span>{operation.operationParameters || operation.changeSummary}</span>
        <time dateTime={new Date(operation.at).toISOString()}>{new Date(operation.at).toLocaleString()}</time>
      </li>)}
    </ol> : <p>No recorded edits for this object.</p>}
    {children}
  </GeometryInspectorSection>;
}
