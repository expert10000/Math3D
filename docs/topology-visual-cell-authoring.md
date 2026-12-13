# Visual cell authoring

Open **Topology → Visual Cell Authoring** to edit the current finite incidence
source on a canvas. Place vertices, draw directed edges or loops, move vertices,
and attach triangular or general CW 2-cells. Source counts are distinct from quotient
counts; existing diagram pairings/identifications remain in effect.

A triangular face takes three distinct source vertices in orientation order. Its
missing edges are added in the same undoable command. Shared edges are reused;
duplicate unoriented triangles and ambiguous parallel-edge choices are rejected.
Use a CW face to choose parallel edges explicitly or attach another 2-cell to an
existing boundary.

CW faces are assembled by choosing edge occurrences in order, independently selecting
Forward or Reverse for each occurrence. The arrows give positive source-edge direction.
The editor requires a nonempty contiguous closed walk before finishing. Occurrences
may repeat, including loops, allowing constructions such as a degree-three Moore space.
An open or disconnected attachment never modifies the source.

To revise a face, select it and choose **Edit selected face**. Select an occurrence
to move, reverse, or remove it, or reverse the whole walk to change its orientation.
Choose more edges on the canvas to append occurrences. **Apply face changes**
requires a closed walk and updates the same face in one undoable edit.
Broken joins mark both signed occurrences and their endpoints on the canvas. A
separate closing gap points from the end of the last occurrence to the start of
the first. The list identifies each pair of occurrence numbers and vertex IDs.
Activate a warning to focus the canvas and see the two numbered traversal arrows.
Repeated uses of the same edge have separate markers. Press Escape or use
**Return to warning** to go back to the list.

**Repair option** lists signed reversals and single existing edges that close the
entire draft. Parallel edges appear by their own IDs. **Preview repair** shows
the proposed signed word and traversal arrow. **Stage repair in draft** copies
the preview into the draft. **Apply face changes** commits it as one undoable edit.

Use **Trace 1-chain** to select signed source edges on the canvas without
creating cells. **Check traced chain** shows their sum in the quotient and the
exact integral result for the current model. A source traversal can become a
cycle after identification. Traversals that map to opposite signs of the same
quotient edge cancel. Select a witness term to inspect its canonical cell in
Complex View. Source changes and Undo clear the trace.

For a checked cycle, **Integral H₁ coordinates** uses the same generator order as
Algebra View. Free coordinates are signed integers, and torsion coordinates are
shown modulo the generator's order. The verified reconstruction filling has
boundary equal to the trace minus the displayed generator combination.

On a certified surface with boundary, **Check relative to boundary** checks the
same trace after choosing one or all boundary components. Their edges and
endpoints form the subcomplex A. The result shows signed endpoints outside A,
or the trace's integral order with a filling or obstruction modulo A.

After checking a cycle, use **Set reference** to keep it while you clear or edit
the current trace. **Compare with reference** checks both vertex boundaries and
computes the current cycle minus the reference. A filling proves the two cycles
represent the same integral homology class. An obstruction proves their classes
differ. Source changes and Undo clear the reference and comparison.

**Find noncontractibility witness** checks the order of the edge occurrences
in the quotient and identifies the first broken join or closing gap. For a closed
walk, it tries permutations on three points that satisfy every face relation.
A nonidentity loop image proves the loop cannot contract. The bounded search
supports up to four presentation generators. An exhausted search is inconclusive.

**Find contraction** searches closed traces of up to 32 edge occurrences. A
verified result shows each removed backtrack or replacement of a longer signed
face segment by its shorter complementary path. Select a step's cell to inspect
it in Complex View. Reaching the search budget or exhausting the available
shortening moves leaves the result inconclusive.

Mouse dragging previews vertex positions locally and commits once on release. Vertex
coordinates, vertex/edge selection and attachment construction are also keyboard
accessible. When deleting a vertex or edge in either editor, review the exact
source cells that depend on it. **Delete listed cells** removes them together
and preserves the boundaries of surviving faces. **Cancel** or Escape closes the
preview without adding an undo step. A cell with no dependents is deleted immediately.
Undo restores all cells and signed attachments from one deletion. Diagram saves and
replay retain the edited source. Return to Diagram View to use the diagram save controls.

The view fits old coordinate scales without changing the source. **Fit source layout**
stores normalized positions as one undoable layout-only edit. New finite text sources
also use the diagram viewer's normalized coordinates. Exact algebra is independent of
layout. The 256-cell-per-dimension and 4096-occurrence limits remain unchanged.

Tests exercise circle-to-disk homology, loop torsion with both attachment signs,
triangle closure, dependency-safe deletion, atomic failures, exact algebra under
layout edits, replay, and a production desktop drawing/dragging/undo journey.
