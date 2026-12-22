import { SectionLab } from "../components/SectionLab";
import { initialCut } from "../components/RingViews";
import { FieldSection, fieldExample } from "./FieldSection";
import { SectionFamily } from "./SectionFamily";
import type { CutSource } from "./linkedSections";

export const startSection: CutSource = { kind: "ring", cut: initialCut };
export function SectionEditor({
  source,
  change,
  onEvidence,
  planeCommit,
}: {
  planeCommit?: (a: import("@math3d/core").Graph2DAuthoringAction) => void;
  source: CutSource;
  onEvidence: (e: import("../components/SectionLab").SectionEvidence) => void;
  change: (s: CutSource) => void;
}) {
  return (
    <>
      <button
        type="button"
        aria-pressed={source.kind === "ring"}
        onClick={() => change(startSection)}
      >
        Ring torus
      </button>
      <button
        type="button"
        aria-pressed={source.kind === "fields"}
        onClick={() => change(fieldExample)}
      >
        Height fields
      </button>
      {source.kind === "ring" ? (
        <SectionLab
          planeCommit={planeCommit}
          value={source.cut}
          onEvidence={onEvidence}
          onChange={(cut) => change({ kind: "ring", cut })}
        />
      ) : (
        <FieldSection value={source} change={change} />
      )}
      <SectionFamily open={change} />
    </>
  );
}
