import { useEffect, useRef, useState } from "react";

export function SceneObjectNameEditor({ name, onCommit, onCancel }: {
  name: string; onCommit: (name: string) => void; onCancel: () => void;
}) {
  const [value, setValue] = useState(name);
  const [invalid, setInvalid] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus(); input.current?.select(); }, []);
  return <form aria-label="Rename scene object" style={{ display: "flex", flexWrap: "wrap", gap: 5, minWidth: 0 }}
    onSubmit={event => { event.preventDefault(); const next = value.trim(); if (!next) { setInvalid(true); input.current?.focus(); return; } onCommit(next); }}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) onCancel(); }}
    onKeyDown={event => { event.stopPropagation(); if (event.key === "Escape") { event.preventDefault(); onCancel(); } }}>
    <input ref={input} aria-label="Object name" aria-invalid={invalid} value={value}
      onChange={event => { setValue(event.target.value); setInvalid(false); }}
      style={{ flex: "1 1 100px", width: 0, minWidth: 70, padding: "4px 6px", font: "inherit" }} />
    <button type="submit" style={{ padding: "3px 6px", fontSize: 11 }}>Save</button>
    <button type="button" onClick={onCancel} style={{ padding: "3px 6px", fontSize: 11 }}>Cancel</button>
    {invalid && <span role="alert" style={{ flexBasis: "100%", color: "#b42318", fontSize: 11 }}>Enter an object name.</span>}
  </form>;
}
