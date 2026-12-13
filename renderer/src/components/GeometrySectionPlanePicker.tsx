import { useState } from "react";

type PlaneOption = { id: string; label: string; available: boolean };

export function GeometrySectionPlanePicker({ planes, onApply }: {
  planes: readonly PlaneOption[];
  onApply: (id: string) => void;
}) {
  const [selectedId, setSelectedId] = useState("");
  const selected = planes.find((plane) => plane.id === selectedId);
  if (!planes.length) return <p>Create a plane in Construct to use it for this section.</p>;

  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "end", gap: 6 }}>
      <label style={{ display: "grid", gap: 4, flex: "1 1 11rem", minWidth: 0 }}>
        Construction plane
        <select
          style={{ minWidth: 0, width: "100%" }}
          value={selected?.id ?? ""}
          onChange={(event) => setSelectedId(event.currentTarget.value)}
        >
          <option value="">Select a plane</option>
          {planes.map(({ id, label, available }) => (
            <option key={id} value={id} disabled={!available}>
              {label}{available ? "" : " · unavailable"}
            </option>
          ))}
        </select>
      </label>
      <button type="button" disabled={!selected?.available} onClick={() => onApply(selectedId)}>
        Use construction plane
      </button>
      {(!planes.some((plane) => plane.available) || selected?.available === false) && (
        <span role="status" style={{ flexBasis: "100%" }}>A current or frozen construction plane is required.</span>
      )}
    </div>
  );
}
