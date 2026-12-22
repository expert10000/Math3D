import { useState } from "react";
import type { Graph2DDocument } from "@math3d/core";
export function InspectorNavigation({
  doc,
  jump,
  report,
  parameters,
  services,
  preview,
}: {
  doc: Graph2DDocument;
  jump: (id: string) => void;
  report: () => void;
  parameters: () => void;
  services: () => void;
  preview: boolean;
}) {
  const selection = doc.source.objects.find((o) => o.id === doc.selection.objectId);
  const kind = selection?.kind;
  const [theory, read] = useState(false);
  const items = [
    ["Properties", () => jump("gux-properties")],
    [
      "Evaluate",
      () =>
        jump(
          kind === "explicit-cartesian"
            ? "graph2d-function-inspector"
            : kind === "parametric" || kind === "implicit" || kind === "polar"
              ? "gux-visit"
              : "graph2d-probes",
        ),
    ],
    [
      "Calculus",
      () => jump(kind === "explicit-cartesian" ? "graph2d-function-inspector" : "graph2d-local-differential"),
    ],
    ["Geometry", () => jump("graph2d-constructions")],
    ["Singularities", kind === "implicit" ? () => jump("gux-visit") : report],
    ["Parameters", parameters],
    ["Dependencies", () => jump("graph2d-constructions")],
    ["Engine", services],
    ["Evidence", report],
    ["Theory", () => read((v) => !v)],
  ] as const;
  return (
    <nav className="gux-jump" aria-label="Inspector sections">
      <select
        aria-label="Inspect section"
        value=""
        onChange={(e) => items.find(([k]) => k === e.target.value)?.[1]()}
      >
        <option disabled value="">
          Go to section…
        </option>
        {items.map(([label]) => (
          <option
            key={label}
            disabled={
              label === "Singularities"
                ? preview || !["parametric", "implicit"].includes(kind ?? "")
                : label === "Calculus"
                  ? preview || !["explicit-cartesian", "polar", "parametric"].includes(kind ?? "")
                  : false
            }
          >
            {label}
          </option>
        ))}
      </select>
      <small>
        Source revision {doc.identity.revision}
        {preview ? " · committed values only" : ""}
      </small>
      {theory && (
        <p>
          {kind === "parametric"
            ? "For a regular curve, signed curvature is (x′y″ − y′x″) / (x′² + y′²)³ᐟ². Zero speed makes this formula undefined. Inspect singularities in Graph Report."
            : kind === "implicit"
              ? "For F = 0 the gradient is normal where it is nonzero. A vanishing gradient requires separate branch analysis."
              : kind === "explicit-cartesian"
                ? "At a differentiable point the tangent has slope f′(x). Signed curvature uses f″(x) / (1 + f′(x)²)³ᐟ²."
                : "A sampled path alone cannot establish continuity or differentiability. Check the source, domain and sampling evidence."}
        </p>
      )}
    </nav>
  );
}
