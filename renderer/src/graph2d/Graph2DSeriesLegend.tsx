import type { CSSProperties } from "react";
import type { Graph2DDocument } from "@math3d/core";

type Props = Readonly<{
  document: Graph2DDocument;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onToggle?: (id: string) => void;
}>;

/** A view of authored objects and styles; it never creates inferred analysis data. */
export function Graph2DSeriesLegend({ document, selectedId, onSelect, onToggle }: Props) {
  if (!document.source.objects.length) return null;
  return <div className="graph2d-series-legend" role="group" aria-label="Graph series" data-testid="graph2d-series-legend">
    {document.source.objects.map((object, index) => {
      const style = document.display.objects[index];
      if (!style) return null;
      const order = object.kind === "derivative-curve" ? object.order :
        object.kind === "explicit-cartesian" ? object.derivativeOrigin?.order : undefined;
      const kind = order ? `${order === 1 ? "First" : "Second"} derivative` :
        object.kind === "point-series" ? "Data" : object.kind === "explicit-cartesian" ? "Function" :
          object.kind.replace(/-/g, " ");
      return <div key={object.id} className="graph2d-legend-item" data-selected={object.id === selectedId}
        data-visible={style.visible} style={{ "--graph2d-series-color": style.color } as CSSProperties}>
        <span className="graph2d-legend-line" data-line-style={style.lineStyle} aria-hidden="true" />
        <button type="button" className="graph2d-legend-select" aria-current={object.id === selectedId ? "true" : undefined}
          onClick={() => onSelect(object.id)} title={`Select ${object.label}`}>
          <strong>{object.label}</strong><small>{kind}</small>
        </button>
        <button type="button" className="graph2d-legend-visibility" aria-label={`${style.visible ? "Hide" : "Show"} ${object.label}`}
          aria-pressed={style.visible} disabled={!onToggle} onClick={() => onToggle?.(object.id)}>
          {style.visible ? "On" : "Off"}
        </button>
      </div>;
    })}
  </div>;
}
