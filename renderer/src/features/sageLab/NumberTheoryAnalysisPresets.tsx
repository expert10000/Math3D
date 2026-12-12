import { useId } from "react";

export type NumberTheoryAnalysisPreset = "valuation" | "split";

const presets = [
  { id: "valuation", label: "Valuation and integrality", description: "Prime decomposition with field-element valuations." },
  { id: "split", label: "Split branch evaluation", description: "Open a saved split study with its offline evaluator." },
] as const;

type Props = {
  active: NumberTheoryAnalysisPreset | null;
  reasons: Readonly<Record<NumberTheoryAnalysisPreset, string | null>>;
  onApply: (preset: NumberTheoryAnalysisPreset) => void;
};

export default function NumberTheoryAnalysisPresets({ active, reasons, onApply }: Props) {
  const descriptionId = useId();
  return <section className="sage-analysis-presets" aria-label="Analysis presets">
    <h3>Analysis presets</h3>
    <div className="sage-analysis-preset-list">
      {presets.map(({ id, label, description }) => {
        const detailId = `${descriptionId}-${id}`;
        return <button type="button" key={id} aria-label={label} aria-describedby={detailId}
          aria-pressed={active === id} disabled={reasons[id] !== null} onClick={() => onApply(id)}>
          <strong>{label}</strong>
          <span id={detailId}>{reasons[id] ?? description}</span>
        </button>;
      })}
    </div>
  </section>;
}
