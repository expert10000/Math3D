import { useState } from "react";
import { relativePlacementPoint } from "../geometry/precisePlacement";
import type { Vec3 } from "../geometry/types";

type Frame = { centre: Vec3; rotation: Vec3 };
const axes = ["x", "y", "z"] as const;

export function GeometryRelativePlacement({ references, resolve, onPlace, disabled }: {
  references: readonly { id: string; name: string }[];
  resolve(id: string): Frame | null;
  onPlace(position: Vec3): void;
  disabled?: boolean;
}) {
  const [referenceId, setReferenceId] = useState("");
  const [offsets, setOffsets] = useState({ x: "0", y: "0", z: "0" });
  const [local, setLocal] = useState(false);
  const [message, setMessage] = useState("");
  const reference = references.find(item => item.id === referenceId) ?? references[0];

  return <details className="geometry-precise-controls">
    <summary>Relative placement</summary>
    <form onSubmit={event => {
      event.preventDefault();
      const { x, y, z } = offsets;
      const displacement = { x: Number(x), y: Number(y), z: Number(z) };
      if (!reference || ![x, y, z].every(value => value.trim()) || !Object.values(displacement).every(Number.isFinite)) {
        setMessage("Choose a reference object and enter three finite offsets.");
        return;
      }
      const frame = resolve(reference.id);
      if (!frame) {
        setMessage("The reference object has no available centre.");
        return;
      }
      const position = relativePlacementPoint(frame.centre, displacement, local ? frame.rotation : undefined);
      if (!Object.values(position).every(Number.isFinite)) {
        setMessage("The resulting position is outside the numerical range.");
        return;
      }
      setMessage("");
      onPlace(position);
    }}>
      <label>Reference centre<select aria-label="Reference centre" disabled={disabled || !reference} value={reference?.id ?? ""}
        onChange={event => { setReferenceId(event.currentTarget.value); setMessage(""); }}>
        {!reference && <option value="">Add another object first</option>}
        {references.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>
      <div className="geometry-precise-offsets">
        {axes.map(axis => <label key={axis}>Offset {axis.toUpperCase()}
          <input type="number" step="any" value={offsets[axis]} onChange={event => {
            const value = event.currentTarget.value;
            setOffsets(previous => ({ ...previous, [axis]: value }));
            setMessage("");
          }} />
        </label>)}
      </div>
      <label><input type="checkbox" checked={local} onChange={event => setLocal(event.currentTarget.checked)} />
        Use the reference object’s local axes</label>
      <button type="submit" disabled={disabled || !reference}>Apply relative position</button>
      {message && <small role="alert">{message}</small>}
    </form>
  </details>;
}
