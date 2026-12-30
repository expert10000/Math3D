import { useState } from "react";
import type { FieldExplorerDifferenceSlice } from "./fieldExplorerDifferenceSlice";
import type { VectorField3DClipBounds, VectorField3DDocument } from "@math3d/core";

export function FieldRectangleCorner({ document, slice, clip, first, onSelect }: {
  document: VectorField3DDocument;
  slice: FieldExplorerDifferenceSlice;
  clip: VectorField3DClipBounds;
  first?: readonly [number, number, number];
  onSelect: (point: readonly [number, number, number]) => void;
}) {
  const [choices, setChoices] = useState<Partial<Record<number, number>>>({});
  const formatter = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 17, useGrouping: false });
  const point: [number, number, number] = [0, 0, 0];
  point[slice.normalAxis] = slice.fixedCoordinate;
  const options = slice.planeAxes.map((axis, index) => slice.coordinates[index]!.filter(value =>
    value >= clip[axis]![0] && value <= clip[axis]![1] && value !== first?.[axis]));
  for (const [index, axis] of slice.planeAxes.entries()) {
    const values = options[index]!;
    point[axis] = values.includes(choices[axis]!) ? choices[axis]! : (values[0] ?? Number.NaN);
  }
  return <div className="fex-maps fex-corner-inputs" role="group" aria-label="Choose physical corner coordinates">
    {slice.planeAxes.map((axis, index) => {
      const { label, unit } = document.source.axes[axis]!;
      return <label key={axis}>{label} ({unit})
        <select value={point[axis]} onChange={event => setChoices(previous => ({
          ...previous, [axis]: Number(event.target.value),
        }))}>
          {options[index]!.map(value => <option key={value} value={value}>{formatter.format(value)}</option>)}
        </select>
      </label>;
    })}
    <button type="button" disabled={!point.every(Number.isFinite)} onClick={() => onSelect(point)}>
      {first ? "Use second corner" : "Use first corner"}
    </button>
  </div>;
}
