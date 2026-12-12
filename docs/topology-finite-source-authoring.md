# Finite CW and simplicial authoring

In **Topology → Editor mode → Finite CW / simplicial authoring**, enter a finite
incidence model without editing JSON or arranging a polygon first.

CW input names vertices and gives directed edges as `edgeId startVertex endVertex`,
one per line. Each 2-cell uses `faceId: a b a^-1 b^-1`. Edge words must be nonempty
closed walks. Loops, repeated edge occurrences, parallel edges, disconnected graphs,
and isolated vertices are supported. This editor covers finite edge-word attachments,
not arbitrary continuous attaching maps or higher-dimensional cells.

Simplicial input names vertices, optional standalone edges as two vertex identifiers
per line, and oriented triangles as three identifiers per line. Triangle edges are
included automatically and shared edges are reused. Degenerate and duplicate
unoriented simplices are rejected, including reversed duplicates. No undeclared
vertices or implicit identifications are introduced.

Identifiers start with a letter, contain letters/digits/underscores, and have at
most 32 characters. Directed CW edges keep distinct labels; vertex positions are
only a schematic layout. The source remains an ordinary editable fundamental
diagram with source-cell maps, so existing v3 save, undo/redo, and replay apply.
Applying is one command, followed by worker analysis in Algebra view. Invalid input
leaves the workspace source unchanged. The editor retains separate drafts for the
two source kinds.

In **Diagram View**, **Add Edge** connects two source vertices and preserves all
signed face boundaries. To change an attachment, use **Edit selected face** in
**Visual Cell Authoring** and apply a closed walk.

The **Controlled CW authoring** attachment field shows signed source edge IDs
with their original case. Enter an exact ID or a unique display label and use
`^-1` to reverse an edge. If a label names multiple edges, the editor lists the
IDs to choose from. Use the visual canvas for imported IDs outside the typed
syntax.

**Subdivide by diagonal** splits a closed walk of at least four occurrences into
two faces sharing a fresh, unpaired edge. Its fixed split positions must meet
distinct source vertices. A broken join reports the offending occurrences and
leaves the source unchanged.

Limits remain 256 cells per dimension and 4096 attaching-word occurrences. Automatic
simplicial edges count toward the edge limit. Tests compare converted CW homology
and representative source maps with direct CW analysis, exercise simplicial disk,
sphere, and circle examples, and verify one-command undo/redo/replay. The desktop
journey authors a torus, undoes/redoes it, then constructs a circle and fills its
triangle while checking exact worker results and rejecting duplicate triangles.
