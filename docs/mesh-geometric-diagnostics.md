# Geometric mesh diagnostics — MK-N155–158 / MK-I138–141 / GC-127–132 / GUX-73–78

## B08 adjacency and containment

In Graph → Study → Sections or Kernel Lab → Notebook → Sections and continuation, expand **Closed mesh volume check**. Choose **Nested boxes**, check the mesh and expand **Geometric mesh diagnostics**. Run BVH, then change the strategy to Sweep and run again. Compare candidate counts, pruned face pairs and unresolved findings for the same mesh and budget. Sweep charges one box comparison per visit and BVH charges one node-pair visit. Partial searches may cover different pairs. Changing the source clears previous results. Cancel stops the worker.

For the same exercise through the command bar or CLI, supply flat positions, zero-based indices and a list of three numbers giving the budget, BVH flag and containment flag. Each flag accepts 0 or 1.

```text
M3DMeshDiagnostics[{0,0,0,1,0,0,0,1,0,1,1,0},{0,1,2,1,3,2},{10000,1,1}]
```

- **MK-N159–162.** Faces 0 and 1 in the command share edge 1–2. The expected contact has no area. Moving the fourth point to (0.25,0.25,0) creates coplanar overlap beyond the shared edge. Filtered signs are compared to exact integer determinants of the supplied binary64 rationals on a bounded prefix. Near-zero nonzero signs can remain unresolved. The relative tolerance is 1e-10. The sorted candidate, issue, predicate and directed probe lists are individually capped at 1,000. Counts cover visited pairs. A budget of 1 on nested boxes leaves containment ambiguous.
- **MK-I142–145.** Inspect shared IDs and intersection class separately. Rotate the source wireframe to see both highlighted faces in local coordinates. Live meshes must match the measured index and position bytes. The view withholds unsupported world transforms. In nested boxes select 1 → 0 for candidate inside and 0 → 1 for outside. Each probe starts at the source component’s first face vertex and follows the mesh span times (2, 0.53125, 0.2890625). Invalid shells, contacts, incomplete searches, grazing rays and probe budget exhaustion withhold parity. This diagnostic cannot certify a solid.
- **GC-133–138.** Inspect the sign plot and select a mark to trace the face pair. In the directed relation matrix, blank cells have no probe. Only complete, determinate relation sets can publish an inside point table. CSV retains the method, mesh checksum, strategy, tolerance, budget, status and probe evidence even for partial runs.
- **GUX-79–84.** Save and reopen a v2 diagnostic archive on a fresh loaded client with networking disabled. Both the selected candidate and directed probe must survive. Replay checks exact source bytes, recipe, versioned predicates and recomputed results. Older v1 archives use their original nonadjacent search. Invalid evidence leaves the previous study in place.

Build the web client and run `node tools/math/curveAcceptance.mjs --web`. Keep the CLI, native and production browser logs together with the manifest under `output/curve-acceptance/<commit>/`. Record independent reproduction, real Sage and Wolfram runs, installed Windows and Android results separately. An absent provider or device stays unverified.

## Legacy nonadjacent study


In Graph → Study → Sections, or Kernel Lab → Notebook → Sections and continuation, expand **Closed mesh volume check**. Select the closed box, overlapping boxes, touching boxes, or disjoint boxes; alternatively import the flat indexed mesh JSON. Click Check closed mesh, then expand **Geometric mesh diagnostics** and choose **Legacy · nonadjacent only** before running the bounded search. The same panel is available with supported live Mesh and Surface triangle sources.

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

## B09 · Exact shell study

In **Closed mesh volume check**, choose **Box with cavity → Solid validity and shell volumes → Check solid validity**. The outer box contributes 24 u³ and the inward shell contributes −3 u³. Select shell 1, publish the signed contributions in Graph, then save and restore the study in a loaded offline client. The ordinary **Nested boxes** fixture has two outward shells and is invalid under this winding convention. Budget 1 withholds the result.

The command below checks a tetrahedron of volume 1/6.

```text
M3DSolidValidity[{0,0,0,1,0,0,0,1,0,0,0,1},{0,2,1,0,1,3,1,2,3,2,0,3},10000]
```

All input coordinates use their exact binary64 values. The reported exact volume is numerator × 2^exponent / 6. Decimal displays and Graph points are rounded. The BVH uses unexpanded coordinate boxes. Shell parity ignores grazing rays and requires two agreeing strict rays from a choice of five. More than 32 shells, exhausted budgets (including 500,000 ray tests), ambiguous nesting and out-of-range volume prevent a valid result. A valid result describes the supplied mesh under these checks. Independent reproduction and installed-device qualification remain separate.

## B10 · Mesh Boolean operations

In **Closed mesh volume check**, choose **Closed box** and expand **Mesh Boolean operations**. The first mesh is A. Keep **Offset box** as B or import a second indexed JSON mesh in the same local frame. Both operands must pass the B09 checks. The reference B is translated by (1, 0.5, 1).

| Operation | Reference volume (u³) |
|---|---:|
| Union | 40.5 |
| Intersection | 7.5 |
| Difference A − B | 16.5 |

Select a result triangle, inspect the highlighted face and read its source operand and triangle ID. Export the indexed mesh for reuse through **Import mesh JSON**. The CSV records checksums, units by convention (u³), volumes and face lineage. Graph points 0, 1 and 2 represent A, B and result. Save the study and reopen it in a fresh loaded client with networking disabled. Replay uses both archived operands and rechecks the output checksum, measurements and mapping. A live A must match. A new run uses the current controls.

Use the following command to intersect a tetrahedron with itself. Operation codes are 0 for union, 1 for intersection and 2 for A minus B. The last number is the pair budget per validity check.

```text
M3DSolidBoolean[{0,0,0,1,0,0,0,1,0,0,0,1},{0,2,1,0,1,3,1,2,3,2,0,3},{0,0,0,1,0,0,0,1,0,0,0,1},{0,2,1,0,1,3,1,2,3,2,0,3},{1,10000}]
```

These operations use material interiors. A face-only intersection has no material volume and returns **empty** with zero volume. A union joined only at an edge fails the manifold boundary check and returns **withheld** with no volume. Clipping and shared edge cuts use exact integer homogeneous coordinates. Output coordinates are rounded to binary64 and the resulting indexed boundary is checked again. The rounded output is a numerical representation. A validity check does not independently prove equivalence to the ideal set operation.

Limits include 512 input triangles per operand, partition depth 192, 250,000 polygon classifications, 12,000 splits, two million edge reconciliation tests, and 10,000 output vertices or triangles. A limit or ambiguous check withholds publication. All local browser evidence is separate from installed-device checks.
