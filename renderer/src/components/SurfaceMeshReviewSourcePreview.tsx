import { useMemo } from "react";
import type { Math3DProject, ProjectCompositionMember } from "@math3d/core";
import type { VerifiedProjectResources } from "../projects/projectResources";
import { ComparisonPane, resolveProjectCompositionMember } from "./ProjectCompositionView";
import type { SurfaceMeshReviewStep } from "./SurfaceMeshReviewJourney";

/** Read-only render of the same saved generation opened by the main-viewer action. */
export function SurfaceMeshReviewSourcePreview({ project, entry, resources, module, compact = false }: {
  project: Math3DProject; entry: Math3DProject["workspace"]["entries"][number];
  resources?: VerifiedProjectResources; module: SurfaceMeshReviewStep; compact?: boolean;
}) {
  const preview = useMemo(() => {
    const member: ProjectCompositionMember = { documentId: entry.expected.id, expected: entry.expected,
      visible: true, color: module === "surface" ? "#3976d7" : module === "mesh" ? "#e8793a" : "#2fa895",
      opacity: 1 };
    try {
      return { source: resolveProjectCompositionMember(project, member, item => resources?.bytes(item) ?? null) };
    } catch (error) { return { error: `Saved ${module} preview unavailable: ${(error as Error).message}` }; }
  }, [project, entry, resources, module]);
  if (!preview.source) return <p role="status" data-testid={`surface-mesh-review-${module}-preview-status`}>
    {preview.error}</p>;
  return <section data-testid={`surface-mesh-review-${module}-preview`} aria-label={`Saved ${module} source preview`}>
    <ComparisonPane members={[preview.source]} label={`${module[0]!.toUpperCase()}${module.slice(1)} · ${preview.source.title}`}
      onPick={() => {}} height={compact ? 210 : 340} surfaceResolution={compact ? 20 : 32} />
    <p>Read-only saved source. Open it in the main viewer for its tools and analysis.</p>
  </section>;
}
