import { useState } from "react";
import { commandRegistry, exploreCommands } from "@math3d/core";

export function CommandExplorer({ insert }: { insert: (source: string) => void }) {
  const [query, search] = useState("");
  const matches = exploreCommands(query.trim());
  const selected = matches.find((d) => d.head === query.trim()) ?? matches[0];
  return (
    <>
      <h4>Exact symbolic commands</h4>
      <div className="native-examples">
        {commandRegistry
          .filter((d) => d.handler === "symbolic")
          .map((d) => (
            <button type="button" key={d.id} onClick={() => insert(d.example)}>
              {d.example}
            </button>
          ))}
      </div>
      <details className="command-explorer">
        <summary>Command Explorer · {commandRegistry.length} heads</summary>
        <label>
          Find a command
          <input
            type="search"
            autoComplete="off"
            placeholder="D, Plot, Sphere…"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <div className="native-examples">
          {matches.map((d) => (
            <button type="button" key={d.id} aria-pressed={selected === d} onClick={() => search(d.head)}>
              {d.head}
            </button>
          ))}
        </div>
        {selected ? (
          <article>
            <strong>{selected.syntax}</strong>
            <p>
              {selected.profile} · {selected.help}
            </p>
            {(selected.handler || selected.program) && (
              <>
                <p>
                  {selected.exactness} · {selected.domain} · {selected.effect}
                </p>
                <button type="button" onClick={() => insert(selected.example || selected.head + "[")}>
                  {selected.example ? "Insert " + selected.example : "Insert " + selected.head}
                </button>
              </>
            )}
          </article>
        ) : (
          <p>No matching command</p>
        )}
      </details>
    </>
  );
}
