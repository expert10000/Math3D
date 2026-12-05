# Mesh scientific reports

Open **Mesh → Reports** for the full-width report workspace. Saved native Mesh documents also expose a **Reports** button. Closing the workspace returns to the Mesh tools; selecting Reports opens it again.

## Report workflow

1. **Overview** combines measurements on the represented triangles, edge-incidence topology, recorded triangle quality, and analysis completeness. Missing, stale, failed, and unavailable analyses remain explicit. Use **Open Analysis** to compute missing results.
2. **Visual evidence** includes a fixed isometric illustration, a Gaussian curvature map when supported scalar values exist, recorded quality defect locations, and selectable distribution histograms. **Capture viewport** adds the active camera and visible overlays. Captions distinguish illustrations, sampled displays, bounded defect lists, and actual viewport captures.
3. **Saved snapshots** retains immutable measurements, distributions, figures, publication settings, and verification evidence inside the Project. Each snapshot records its source fingerprint and native Mesh document revision when available. Saving also archives the Project's required binary resources transactionally. Reopening does not require the original live analysis cache.
4. **Compare** matches a saved baseline against the active Mesh or another saved snapshot. It reports before, after, absolute delta, and percent change for matching quantities, analysis variants, and units. Percent change is unavailable for zero baselines. Save before subdivision, smoothing, decimation, or repair, then compare after the operation. Matching document identity indicates lineage, not proof of operation causality.
5. **Publication** provides a title, author, notes, A4 orientation, and section selection. **Export PDF** saves a paginated desktop PDF with repeated page and table headers, captions, and numbered footers. The embedded preview displays the same bytes. HTML, combined CSV, and JSON exports are also available.

## Numerical verification

**Verification** is separate from freshness and topology checks. Choose an explicit sphere, ring torus, or XY-plane reference, its center and dimensions, reference-fit tolerance, curvature tolerances, and up to two projected refinements. A reference mismatch produces no analytic accuracy claim.

The production discrete curvature algorithm is compared with analytic Gaussian and mean curvature. This is an independent analytic reference, not an independent algorithm implementation. The source-level assessment uses per-sample absolute plus relative tolerance. Reports count valid and excluded samples, report error statistics, and label partial coverage. Boundary, invalid, non-manifold, degenerate, and inconsistent-orientation scalar neighborhoods are excluded.

Refinement splits triangle edges and projects new vertices onto the chosen reference without changing the source Mesh. Observed order uses the dimensionless face-count proxy `1/sqrt(F)` and describes only that sequence. Verification stops before exceeding 80,000 faces. Separate sphere and torus algorithm benchmarks do not verify the active Mesh.

## Evidence limits

- Statistics use all supported represented triangles or valid scalar samples; display illustrations draw at most 5,000 faces.
- Edge incidence does not prove absence of self intersections or non-manifold vertices. Signed volume is withheld for unsupported closure or winding; overlaps and cavities need separate validation.
- Mesh units are retained; physical units are not inferred.
- Projects retain up to eight snapshots within a combined 4 MiB budget, with at most 1 MiB per snapshot. Oversized evidence can still be exported. Direct PDF export requires Math3D desktop; publication HTML supports browser printing.
- A frozen report describes its original revision. Its recorded freshness does not certify the currently active Mesh or supply a universal numerical error bound.
