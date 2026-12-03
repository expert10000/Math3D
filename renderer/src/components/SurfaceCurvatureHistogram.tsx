import { useMemo } from "react";
import type { SurfaceCurvatureFieldPayload } from "../surfaceAnalysis/contracts";
import { reportHistogramSamples, type ReportCurvatureField } from "../surfaceAnalysis/surfaceReportInteraction";

export function SurfaceCurvatureHistogram({ field, scalar, selection, onSelect, idPrefix }: {
  field: SurfaceCurvatureFieldPayload;
  scalar: ReportCurvatureField;
  selection?: Uint8Array | null;
  onSelect?: (indices: readonly number[]) => void;
  idPrefix: string;
}) {
  const statistics = field.statistics[scalar];
  const linked = !!onSelect;
  const bins = useMemo(() => linked ? reportHistogramSamples(field, scalar) : [], [field, scalar, linked]);
  const selectedPerBin = useMemo(() => selection
    ? reportHistogramSamples(field, scalar, selection).map((indices) => indices.length) : [], [field, scalar, selection]);
  if (!statistics) return null;
  const peak = Math.max(1, ...statistics.histogram.map((bin) => bin.count));
  return <div className="surface-report-histogram" role="group" aria-label={`${scalar} sampled distribution`}>
    {statistics.histogram.map((bin, index) => {
      const selected = selectedPerBin[index] ?? 0;
      const label = `${bin.min.toPrecision(5)} to ${bin.max.toPrecision(5)} · ${bin.count} samples${selection ? ` · ${selected} selected` : ""}`;
      return <button key={index} type="button" aria-label={label} title={label} data-testid={`${idPrefix}-bin-${index}`}
        disabled={!bins[index]?.length || !onSelect} onClick={() => onSelect?.(bins[index])}
        style={{ height: `${Math.max(3, 100 * bin.count / peak)}%` }}>
        {selected > 0 && <span style={{ height: `${100 * selected / bin.count}%` }} />}
      </button>;
    })}
  </div>;
}
