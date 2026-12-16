# MESH-04 topology interpretation UI evidence

This slice adds an explicit `Compare interpretations` action in Mesh Inspector Diagnostics. `Indexed source` is shown first. The spatial-weld result states its method, tolerance, counts, and source document/resource identity. It remains marked historical when the mesh or tolerance changes. The comparison does not commit a Mesh command or mutate the input buffers.

The focused native journey `tests/e2e/mesh-topology-interpretation.spec.ts` imports the split-vertex ASCII STL cube, confirms 36 indexed vertices and 36 boundary edges versus 8 position-only interpreted vertices and zero interpreted boundary edges, and compares document ID, revision, structural hash, resource checksum, selection, positions, and indices before and after the request. It then runs explicit Weld on the active Mesh document and Undo, checking the revisioned result and restored original resource checksum, selection, positions, and indices. Undo advances the document revision. The actual Weld preserves normal/UV seams and produces 24 vertices with 24 boundary edges for this cube; the UI states why it differs from the position-only interpretation. This is bounded evidence for M4.1 and part of M4.3; it does not establish full MESH-04 or MESH-05 acceptance.

The M4.2 follow-up journey `tests/e2e/mesh-topology-open-sheet.spec.ts` opens the `15_open_boundary.obj` and `16_non_manifold_edge.obj` fixtures in native Mesh Inspector. It checks indexed boundary edges and loops, manifold/closed/watertight status, closed-solid suitability, triangle validity, and the separate sampled self-intersection status. The open sheet is presented as an open surface unsuitable for a closed solid, without calling its mathematics universally invalid. The non-manifold fixture is identified by its edge incidence while its triangles remain valid. The internal health state continues to express closed-solid validation; the Inspector and Mesh Analyze labels make that scope explicit. Exact-head Windows evidence is recorded on the follow-up PR.

The M4.3 follow-up records Weld's `Replace` destination, tolerance, seam-preserving method, and exact source/result document generations and resource checksums in the Mesh replay command. The Project Mesh editor presents that lineage and marks an undone or superseded result historical. The focused native journey verifies the Project's saved replay before and after Undo; the adapter unit test verifies replay restoration and historical status. This does not qualify cold Project transfer.

## Fast preview and full-mesh comparison

For fast-loaded Mesh imports, Diagnostics identifies the actual preview method and shows its face count alongside the full import count. **Compare preview interpretations** reads the reduced buffers. **Compare full mesh** reads the cached import buffers in the background and shows separate indexed and position-weld counts. It leaves the active Mesh document and viewport on the preview. Neither comparison changes the imported geometry. Preview counts describe the reduced geometry, and zero preview defects cannot establish full-mesh suitability.

The fixtures each contain 52,000 indexed faces, above the 50,000-face fast-preview threshold. The repeated fixture uses 13,000 separate tiles, each with three faces incident on one edge and one near-seam face. The localized fixture replaces all but the final tile with closed tetrahedra. At tolerance 0.0625 in imported coordinate units:

| Defect layout | Compared input | Faces | Boundary edges indexed → interpreted | Non-manifold edges indexed → interpreted | Components indexed → interpreted | Merged vertices |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Repeated | Full import | 52,000 | 117,000 → 104,000 | 13,000 → 13,000 | 26,000 → 13,000 | 26,000 |
| Repeated | Triangle sample | 1,000 | 3,000 → 3,000 | 0 → 0 | 1,000 → 1,000 | 0 |
| Repeated | Connected cluster | 396 | 742 → 742 | 54 → 54 | 745 → 745 | 0 |
| Localized | Full import | 52,000 | 9 → 8 | 1 → 1 | 13,001 → 13,000 | 2 |
| Localized | Triangle sample | 1,000 | 3,000 → 3,000 | 0 → 0 | 1,000 → 1,000 | 0 |
| Localized | Connected cluster | 150 | 450 → 450 | 0 → 0 | 950 → 950 | 0 |

These are deterministic synthetic fixtures. The 1,000-face sampler selects one face from each of 1,000 tiles and does not retain the shared indices. The repeated ordering and placement of the localized defect intentionally expose this blind spot. Cluster component counts include isolated vertices. The measurements are specific to these layouts, the default 1,000-face preview target, and the chosen tolerance. They do not estimate defect recall for other meshes, qualify out-of-core imports, or certify self-intersections or solid validity.

After a full comparison, **Inspect nonmanifold edges** lists up to 32 edges in indexed vertex order and reports the full edge count. Select a row to focus on the exact full-mesh edge and show up to eight incident source triangles, even where the preview omitted the geometry. The displayed incidence count is independent of the patch limit. Inspection leaves the document and editing selection intact. It is tied to the full indexed buffers, so changing the weld tolerance or preview method keeps a current inspection, while replacing the source clears it.

In the localized fixture, edge `v51996–v51997` has endpoints (156, 432, 0) and (157, 432, 0). The native regression checks that all three incident triangles are available to the viewport and that the camera lands at the edge midpoint. The repeated fixture keeps the total at 13,000 and lists 32 edges. This inspection covers indexed edge incidence. Nonmanifold vertices without a marked edge and defects present only after spatial welding require separate inspection.

## Save the full source in Projects

**Save full mesh copy** in Mesh Diagnostics adds a separate document labeled **(full source)** to the active Project. It creates a Project when the workspace has none. The live preview keeps its selection and edit history. The copy uses the complete imported buffers, including normals and UVs when present. Repeating the action reuses the saved copy.

Use **Download with resources** to transfer the copy. The native regression checks the 1,000-face preview and the separate 52,000-face source, verifies the exported sidecar checksum, and reopens the full source in a fresh Electron profile to recover the one localized nonmanifold edge. The transfer requires the source sidecar to pass checksum and shape validation. Project source resources share a 64 MiB limit.

On the reopened copy, **Compare interpretations** offers **Inspect nonmanifold edges** under **Indexed source**. The regression checks that selecting `v51996–v51997` shows the three source triangles and focuses on the edge midpoint. Inspection preserves checksum, selection, and history. Weld clears the list and highlight, and Undo requires a fresh comparison for its new revision.

On the editable indexed source, an edge with exactly three incident faces lets you highlight one source triangle at a time. **Remove selected face** deletes the chosen triangle in one edit. **Undo face removal** restores the original resource. On the localized fixture, removing `f51998` changes the indexed counts from 52,000 faces, nine boundary edges, and one nonmanifold edge to 51,999 faces, seven boundary edges, and zero nonmanifold edges. The remaining boundary still needs assessment. The repair preserves all vertex buffers, including any newly unused vertices. Cached fast-preview sources and edges with more than three incident faces are available for inspection.

## Cap a planar boundary

On an editable indexed mesh with indexed topology available in Diagnostics, expand **Cap a boundary loop** and choose a closed loop with 3–12 edges. The viewport draws its rim and prospective triangles. **Apply cap** adds the triangles as one Mesh revision, using the existing vertices and opposing the source-face winding along the rim. **Undo boundary cap** restores the original resource. A source change clears the preview.

The open-top cube begins with 10 triangles, four boundary edges, and Euler characteristic 1. Its two cap triangles produce 12 triangles, zero boundary edges, consistent winding, and Euler characteristic 2. Qualification rejects nonplanar loops, crossing boundaries, inconsistent rim winding, and coplanar overlap at the boundary.

The preview checks the proposed cap triangles against faces of the full indexed source in the background, up to 1,000,000 face pairs. **Apply cap** requires a complete check with zero proper crossings and zero positive-area coplanar overlaps for the current loop and mesh revision. Proper crossings include penetration through an internal cap diagonal. The check tests each diagonal once per source face. A blocked cap names the first source face for each finding. A tetrahedron piercing the open cube's cap produces three crossings. Resting its base in the cap plane blocks Apply and identifies face `f10`, which overlaps the cap by `1/128` square mesh units. Lifting that tetrahedron by 0.5 units permits the two-triangle cap. Point-only and edge-only contact are allowed.

## Split a shared indexed vertex

On the full editable mesh, open **Mesh → Diagnostics → Indexed source → Inspect nonmanifold vertices**. Select a vertex to focus it. If the vertex joins exactly two closed triangle fans, choose which fan should use the duplicate vertex. The violet fan shows the faces whose indices will change. **Split shared vertex** commits one edit and **Undo vertex split** restores the original resource.

On two tetrahedra joined at one vertex, the split changes seven vertices to eight and one nonmanifold vertex to zero. The eight triangles retain their coordinates, attributes and winding. The shells still touch geometrically at the original point. Vertices with boundary fans, branched links or more than two closed fans are outside this repair.

## Inspect and save one component

In **Mesh → Diagnostics → Indexed source**, **Inspect components** groups triangles by shared indexed edges in the background. Selecting a result highlights and frames it in the main viewport. **Save component to Projects** creates an editable study from that component, with compact indices, the source vertex attributes, and a relation to the exact source revision. The original source and its edit history are preserved. For a sampled preview, save and open the full mesh copy first.

The disconnected fixture has two 12-face cubes and one four-face tetrahedron. Saving the tetrahedron yields four vertices, four faces, zero boundary edges, and Euler characteristic 2. Faces that share only a vertex can belong to separate components. Coincident positions across an indexed seam require a separate weld if they are intended to connect.

Choose **Remove selected component** and confirm the face count to remove the highlighted component from the full editable mesh in one edit. The remaining faces keep their order, winding, positions, normals, and UVs. The edit compacts unused vertices and retains any vertex still referenced by another component. Removing the tetrahedron from the disconnected fixture leaves 16 vertices and 24 faces. **Undo component removal** restores the original resource. The action requires at least two components and a selection from the current revision.

In **Mesh → Analysis → Layer presets**, **Largest component** runs the same inspection, frames the largest component, and opens Diagnostics. Its active state follows the current highlighted component.

**Inspect components** measures signed volume and its magnitude for each closed, consistently wound indexed shell on the full mesh. A shell with an open boundary, inconsistent winding, a nonmanifold edge, or invalid triangle geometry gets a reason in place of a number. Other qualified shells stay measurable.

On two separate unit tetrahedra with opposite winding, Diagnostics shows +1/6 and −1/6 mesh units³. **Mesh Reports → Overview** shows a net signed shell contribution of zero with a cancellation warning. Removing one face withholds the net and reports one of two qualified shells. Shell integrals do not establish the volume of a geometric union or classify cavities.

Select a closed, consistently wound shell and choose **Reverse winding** to preview its signed-volume change. **Apply winding reversal** reverses only those triangles and their stored vertex normals in one undoable edit. Positions and UVs are preserved. In the two-tetrahedron fixture, reversing the second shell changes its contribution to +1/6 and the net to 1/3 mesh units³. A source change clears the preview. Components with shared indexed vertices require a separate topology edit before reversal.

For an inconsistently wound component, **Repair winding** highlights the fewest triangles that need to flip. A closed shell shows the predicted signed volume. If both orientations require the same number of flips, the first source face keeps its winding. **Apply winding repair** recomputes the selected component’s stored normals in one undoable edit. A tetrahedron with one reversed face goes from three inconsistent edges and unavailable volume to zero inconsistent edges and +1/6 mesh units³. The adjacent shell keeps its original buffers. The repair requires an orientable manifold component with exclusive indexed vertices.

On an open component, winding is repaired across shared interior edges. Boundary edges stay intact and volume remains unavailable. In the 10-face open-top unit cube, flipping rim face `f3` clears two interior conflicts and leaves four boundary edges. **Cap a boundary loop** then adds two triangles, yielding zero boundary edges, Euler characteristic 2 and signed volume 1.

In **Inspect components**, select two full indexed components using **Use selected as first** and **Use selected as second**, then choose **Check crossings**. Select a face pair to highlight both source triangles and frame the crossing segment in the viewport. The check leaves the source and edit history intact. Changing the source revision clears the result.

The check looks for transverse intersection segments through both triangle interiors. Coplanar overlap and touch-only contact are outside its scope. It checks up to 1,000,000 face pairs in the background, lists up to 32 examples, and reports incomplete coverage if it reaches the limit before checking every pair.

To inspect folds within one component, select it and use **Check self-crossings**. The folded six-face triangular bipyramid gives two proper crossings, `f1 × f3` and `f1 × f5`. Moving its second apex across the base plane clears both. Each pair can be framed in the viewport. Changing the selected component or source revision clears the result.

Use **Include in Mesh report** to keep one self-crossing check in the live **Mesh Reports → Overview**. Combined JSON and Project report snapshots retain its coverage, exact indexed source revision and resource checksum, and up to 32 face pairs with segment endpoints. Incomplete results describe only the resolved pairs. A source change drops the live evidence. Saved snapshots retain the original findings.

Choose **Show in Mesh** beside a pair in **Overview** with the matching full indexed Mesh open. Math3D rechecks that pair and frames both triangles and the crossing segment in the viewport. The recorded coverage and mesh edit history stay the same. Use **Clear reported crossing** in **Diagnostics → Indexed source** to remove the highlight.

After editing that Mesh, reopen its Project and choose **Show recorded revision** in the saved report. The action verifies the recorded document identity and resource checksum against the saved checkpoint or a matching replay state, then rechecks the pair. Diagnostics labels the historical triangles with their revision and the active Mesh revision. Keep both revisions and their resources in the Project to inspect the crossing. The overlay clears when the active Mesh changes.

The self-crossing check counts unique face pairs. It resolves separated pairs by sorting face bounds along one axis and checks up to 1,000,000 remaining candidates. The 2,000-face strip resolves all 1,999,000 pairs after 4,996 individual checks. Reaching the limit before resolving every pair reports incomplete coverage. Proper crossings can start at a shared vertex. Coplanar overlap and touch-only contact are outside this check.

Use **Check coplanar overlaps** on one selected full indexed component to find faces that cover a common area in the same plane. It uses the same candidate budget and lists up to 32 source face pairs. Select a pair to highlight and frame both triangles. The folded two-triangle sheet resolves 1 of 1 pairs and reports one overlap. Moving its second triangle to the other side of the shared edge gives zero overlaps. The result follows the selected component and mesh revision.

## Editing the full source

**Weld and replace active mesh** requires the full source when a fast preview is loaded. The Weld controls show both face counts and the path to **Save full mesh copy**. Open the copy from Projects to weld it. The native regression checks that Weld records the full resource checksum and that Undo restores the original 52,000 faces and checksum.

The same preview protection applies to **Triangulate**, **Recompute normals**, **Subdivide**, **Center**, and **Normalize scale**. The native regression checks all five disabled controls on the 1,000-face preview, then centers the saved full copy and verifies that all 52,000 faces remain.

## Remaining acceptance gates

- **M4.3 remaining:** Run the Project Mesh editor lineage view natively after opening a saved Project with complete sidecars. The persisted replay and active Mesh Undo path are covered above.
- **M5.1:** From built-in Box, run ready-worker Smooth or Clean with `New object`; check parameters/source/output next to Run, distinct result ID, fixed source hash, result history, and Compare identities.
- **M5.2:** Repeat with `Replace`; Validate/Compare, Undo/Redo, exact resource hashes, committed selection, destination identity/revisions, and last-operation feedback must agree.
- **M5.3:** Save Project, close the Electron process, cold reopen, and verify source/result IDs, selection, operation history, backend/method, warnings, and all sidecar hashes. In a disposable copy, remove one copied sidecar and reopen: metadata remains inspectable, output stays withheld, and relink is explicit.
- **M5.4:** Deliver a result late after its source is edited or replaced and verify it cannot publish as current. Exercise worker unavailable/recovery: the prior result stays inspectable, and Run is disabled with a stated reason until recovery.

No calculation-only or same-process test closes the cold-reopen and sidecar gates.

The M4.3 development journey exposed a separate Project capture blocker for imported STL Mesh: `Download with resources` packed both Mesh replay buffers and the Volume payload, while the Project also captured two preview-only Surface documents whose `meshId` values were import labels with no matching saved Mesh document or resource. Fresh-profile opening was withheld. The 14 analysis artifacts in that Project are optional caches and are intentionally omitted from the source-resource archive. Resolve the Surface capture/restore path before claiming cold-reopen acceptance for this imported Mesh journey.
