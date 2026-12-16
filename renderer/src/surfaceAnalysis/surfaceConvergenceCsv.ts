import type { SavedSurfaceSnapshot } from "./savedSurfaceSnapshot";

function csvCell(value: string | number | null): string {
  if (value === null) return "";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return "";
    return Object.is(value, -0) ? "-0" : String(value);
  }
  // Protect imported text in spreadsheets while keeping signed numeric cells numeric.
  const text = /^\s*[=+\-@]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** A worksheet derived solely from the saved evidence, with one row per resolution. */
export function recordedSurfaceConvergenceCsv(snapshot: SavedSurfaceSnapshot): string | null {
  const report = snapshot.report;
  const study = report?.convergence;
  if (!report || !study?.rows.length) return null;

  const studySection = report.sections.find(section => section.kind === "surface-convergence");
  const source = report.definition;
  const metadata = {
    surface_id: source.identity.surfaceId,
    surface_revision: source.identity.surfaceRevision,
    report_version: snapshot.result.resultVersion,
    report_recorded_at_ms: snapshot.result.updatedAt,
    study_result_version: studySection?.resultVersion ?? null,
    scope: study.scope,
    method: study.method,
    ...(study.areaQualification ? { area_qualification: study.areaQualification } : {}),
    length_unit: source.units.length,
    selected_original_samples: study.footprint?.selected.reduce((count, flag) => count + Number(flag !== 0), 0) ?? null,
    coverage_unit: study.method === "chart-midpoint" ? "parameter_cells" : "grid_points",
  };
  const volumeReference = study.torusVolumeReference;
  const rows = study.rows.map(row => ({
    ...metadata,
    intervals_per_axis: row.resolution,
    chart_area: row.measured.area,
    mesh_area: row.measured.meshArea,
    gaussian_integral: row.measured.gaussian,
    mean_integral: row.measured.mean,
    chart_area_change: row.change.area,
    mesh_area_change: row.change.meshArea,
    gaussian_integral_change: row.change.gaussian,
    mean_integral_change: row.change.mean,
    mesh_minus_chart_area: row.chartMeshDifference,
    coverage_requested: row.coverage.requested,
    coverage_chart: row.coverage.chart,
    coverage_curvature: row.coverage.curvature,
    coverage_mesh: row.coverage.mesh,
    mesh_triangles: row.meshTriangles,
    ...(study.fluxField ? {
      flux_fx: study.fluxField.x, flux_fy: study.fluxField.y, flux_fz: study.fluxField.z,
      signed_flux: row.flux?.value ?? null, coverage_flux: row.flux?.covered ?? null,
      ...(study.fluxQualification ? { flux_qualification: study.fluxQualification } : {}),
    } : {}),
    reference_area: study.reference?.area ?? null,
    reference_gaussian_integral: study.reference?.gaussian ?? null,
    reference_label: study.reference?.label ?? null,
    ...(volumeReference === undefined ? {} : {
      signed_mesh_volume: row.signedMeshVolume ?? null,
      reference_volume: volumeReference,
      mesh_minus_reference_volume: row.signedMeshVolume == null ? null : row.signedMeshVolume - volumeReference,
      relative_volume_error_percent: row.signedMeshVolume == null ? null : 100 * (row.signedMeshVolume - volumeReference) / volumeReference,
    }),
  }));
  return [Object.keys(rows[0]).join(","), ...rows.map(row => Object.values(row).map(csvCell).join(","))].join("\r\n") + "\r\n";
}
