import { ScalarColorLegend } from "../components/ScalarColorLegend";
import type { Graph2DDocument } from "@math3d/core";
import {
  GRAPH_CURVE_METRICS, graphMetricOptions, graphMetricReferenceKind,
  type GraphColorSetting, type GraphCurveColor, type GraphCurveMetric, type GraphMetricSource,
} from "./graph2dCurveMetrics";

export function Graph2DColorControls({ document, source, setting, current, onChange }: {
  document: Graph2DDocument;
  source: GraphMetricSource | null;
  setting: GraphColorSetting | undefined;
  current: GraphCurveColor | undefined;
  onChange(setting: GraphColorSetting | undefined): void;
}) {
  const referenceKind = setting && source ? graphMetricReferenceKind(setting.metric, source) : null;
  const references = document.source.objects.filter(object => object.id !== source?.id &&
    (referenceKind === "any" || object.kind === referenceKind));
  const parameterNeeded = setting?.metric === "sensitivity";
  const info = setting ? GRAPH_CURVE_METRICS[setting.metric] : null;
  return <details className="graph2d-layer-menu graph2d-metric-menu">
    <summary>Color map</summary>
    <div className="graph2d-layer-options">
      {source ? <>
        <strong>{source.label}</strong>
        <label>Color by
          <select data-testid="graph2d-color-by" value={setting?.metric ?? ""} onChange={(event) => {
            const metric = event.currentTarget.value as GraphCurveMetric | "";
            if (!metric) { onChange(undefined); return; }
            const kind = graphMetricReferenceKind(metric, source);
            const candidates = document.source.objects.filter(object => object.id !== source.id &&
              (kind === "any" || object.kind === kind));
            onChange({
              metric,
              ...(kind && candidates[0] ? { referenceId: candidates[0].id } : {}),
              ...(metric === "sensitivity" && document.source.variables[0] ? { parameter: document.source.variables[0].name } : {}),
            });
          }}>
            <option value="">Object color</option>
            {graphMetricOptions(source).map(metric => <option key={metric} value={metric}>{GRAPH_CURVE_METRICS[metric].label}</option>)}
          </select>
        </label>
        {referenceKind && setting && <label>Reference object
          <select value={references.some(object => object.id === setting.referenceId) ? setting.referenceId : ""}
            onChange={event => onChange({ ...setting, referenceId: event.currentTarget.value || undefined })}>
            <option value="">Select a reference</option>
            {references.map(object => <option key={object.id} value={object.id}>{object.label}</option>)}
          </select>
        </label>}
        {parameterNeeded && setting && <label>Parameter
          <select value={document.source.variables.some(parameter => parameter.name === setting.parameter) ? setting.parameter : ""}
            onChange={event => onChange({ ...setting, parameter: event.currentTarget.value || undefined })}>
            <option value="">Select a parameter</option>
            {document.source.variables.map(parameter => <option key={parameter.name} value={parameter.name}>{parameter.name}</option>)}
          </select>
        </label>}
        {info && <small>{info.formula}{"note" in info ? ` · ${info.note}` : ""}</small>}
        {setting && !current?.scale && <small role="status">{referenceKind && !references.length
          ? "Add a compatible reference object." : parameterNeeded && !document.source.variables.length
            ? "Add a graph parameter." : "No finite values for the current samples."}</small>}
      </> : <small>Select a Cartesian, parametric, polar, or implicit curve.</small>}
    </div>
  </details>;
}

export function Graph2DColorLegends({ document, colors }: { document: Graph2DDocument; colors: ReadonlyMap<string, GraphCurveColor> }) {
  const active = document.selection.objectId;
  const legends = [...colors.entries()].filter(([, color]) => color.scale)
    .sort(([objectId], [otherId]) => Number(otherId === active) - Number(objectId === active));
  if (!legends.length) return null;
  return <div className="graph2d-color-legends" data-testid="graph2d-color-legend">
    {legends.map(([objectId, color]) => <ScalarColorLegend key={objectId}
      label={`${document.source.objects.find(object => object.id === objectId)?.label ?? objectId} · ${GRAPH_CURVE_METRICS[color.setting.metric].label}`}
      scale={color.scale!} />)}
  </div>;
}
