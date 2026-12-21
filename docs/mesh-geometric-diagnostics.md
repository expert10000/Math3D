# Geometric mesh diagnostics — MK-N155–158 / MK-I138–141 / GC-127–132 / GUX-73–78

## Try the study

In Graph → Study → Sections, or Kernel Lab → Notebook → Sections and continuation, expand **Closed mesh volume check**. Select the closed box, overlapping boxes, touching boxes, or disjoint boxes; alternatively import the flat indexed mesh JSON. Click Check closed mesh, then expand **Geometric mesh diagnostics** and run the bounded search. The same panel is available with supported live Mesh and Surface triangle sources.

A multi-component or open input may fail the previous oriented-shell volume prerequisites and still provide geometric diagnostics. The two results are independent. Component IDs and face indices are zero-based. Select an observed face pair to see its local XY, XZ or YZ projection; this is a source-indexed projection, not the live 3D viewport or independent proof of intersection. Filter the pair table by component or classification. Publish the observed pair-index scatter as a separate editable Graph point-table snapshot, or download CSV including scope/completeness and exact mesh checksum. Counts on a cross-component pair are attributed to both participating components (the global count is once). The table retains up to 1000 pairs and the component summary displays the first 100; global/component counts represent all reached pairs.

Use the unified command language in Kernel Lab or CLI, for example:

```text
M3DMeshGeometry[{0,0,0,1,0,0,0,1,0,0.25,0.25,-1,0.25,0.25,1,0.25,0.8,0},{0,1,2,3,4,5},10000]
```

The same native engine is invoked by the worker and command. The source accepts up to 10,000 indexed vertices and triangles; budget is an integer 1–500,000. The sweep counts examined pairs (including x-axis termination), broad-phase pruned pairs, shared-vertex exclusions, candidate pairs, separated pairs, unvisited pairs and four distinct finding classes. The mesh frame is translated/scaled by the largest bounding extent; the binary64 relative geometric tolerance is 1e-10 in that frame. Distances close to predicate tolerance, near-parallel and degenerate cases can be unresolved. Component signed volumes are algebraic checks conditioned on edge incidence, not solid volumes.

**Scope:** nonadjacent pairs only; pairs sharing vertex IDs are explicitly excluded, so intersection beyond shared topology is not qualified. This is not exact/robust computational geometry certification. Nested containment, overlapping volumes with no boundary intersection, near-degenerate cases, vertex fan validity of individual components and physical installed-device behavior are not inferred. A search completed within its scope is not a clean certificate; an exhausted budget, capped issue list or unresolved evidence is visibly marked. Graph snapshots cannot connect incomplete results; only measured issue points are published, and partial/capped snapshots are blocked.

## Evidence replay

Save a geometry evidence archive from the result. It contains exact little-endian binary mesh bytes and SHA-256, native shell/section recipe and measurements, bounded diagnostic report, scope, selected issue, filter, component and projection. Reopen using the top-level archive input in a fresh loaded client. Replay recomputes native measurements and geometric findings before replacing current state. Changed bytes, altered reports, missing/invalid selection, mismatched live source and misleading platform provenance cause refusal. Checksums detect corruption, not malicious authorship. Imported archives do not authenticate external engines.

Run `node tools/math/curveAcceptance.mjs` and the production browser gate after the intended web build. Fixtures: clean, disjoint, touching and crossing boxes, analytic triangle crossing/coplanar overlap/separation/contact, near-plane and degenerate cases, translation and scaling, cancellation, budget and retained-list cap. Browser tests exercise source change, linked face pair, Graph export, incomplete refusal, CSV and fresh offline portrait restore. Record Windows installed app, Android real device and external engines separately; browser emulation does not qualify installed devices.
