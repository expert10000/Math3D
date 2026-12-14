# Open Sets & Topologies Explorer

Open **Topology → Open Sets & Topologies** to construct a proposed family of open
subsets on a labeled finite universe. The explorer supports zero to six elements
(at most 64 subsets), independently of the 256-cell homology limit.

Every subset is a keyboard-accessible toggle, also shown in an interactive subset
inclusion diagram. Indiscrete, discrete, and chain examples provide starting points.
Validation checks ∅ and X, binary union closure, and binary intersection closure,
with explicit operands and missing results. Empty union/intersection conditions
are displayed too. For a finite universe these checks imply the full topology
axioms: any family of distinct subsets is finite.

Counterexamples can be highlighted or repaired by adding their missing set. The
completion action repeatedly adjoins ∅, X, unions, and intersections to produce the
smallest topology containing the proposed family. Invalid universe edits leave the
current model unchanged. Blank input explores the empty universe, whose unique
topology is {∅}. This is a finite-set construction, independent of the workspace's
CW diagram and geometric realization. The local explorer state persists separately
across navigation and reload; it is not embedded in diagram save files.

## Minimal open neighborhoods

For a valid topology, intersecting all open sets containing a point gives its
smallest open neighborhood. The explorer groups points with the same smallest
neighborhood, since exactly the same open sets contain those points. A space is
(T_0) when every group is a singleton. The distinct neighborhoods form a basis.
Use **Show neighborhood** to highlight a set in the subset diagram while keeping
the current family. Changing the family or importing an example clears the highlight.

## Order complexes

The **Order complex** panel previews the simplicial complex of the T₀ quotient.
Each group of indistinguishable points gives one vertex. A class is below
another when its minimal open neighborhood contains that class. Every strict
chain gives a simplex, so even comparable classes with a class in between
give an edge.

**Build order complex** applies the preview as one undoable editable source
and opens Algebra View for exact homology. Families that fail an axiom and
order complexes of dimension greater than two have no build action available.

### Continuous self-maps

In the **Order complex** panel, choose an image for every point and select
**Check self-map**. A failure identifies two comparable points whose images
violate the specialization preorder. A continuous map also shows how it moves
each class of indistinguishable points.

For an order complex of dimension at most two with integral H₂ of rank one, the
checker gives the exact multiplier on H₂. Expand **Inspect signed triangle
evidence** to see a generator and its image as integer chains. On the six-point
sphere, identity gives +1, swapping the two maximal points gives −1, and a
constant map gives 0. Editing the topology or point images clears the result.
The check leaves the editable incidence diagram and its history intact.

## Import and export

The **Import / export finite topology** panel downloads the current proposed family
as JSON and accepts a file or pasted JSON. Invalid candidate topologies are preserved
for teaching and further construction; their axioms are recomputed after import.
Malformed files leave the current exploration unchanged. Files are limited to 64 KiB.

```json
{
  "format": "math3d-finite-topology",
  "version": 1,
  "universe": ["a", "b", "c"],
  "openSets": [[], ["a"], ["a", "b", "c"]]
}
```

Universe order is retained. Subsets list their members by label, so no bit-mask
convention is needed to exchange examples. Unknown members, duplicate labels,
duplicate subsets (including reordered duplicates), unsupported versions, unknown
fields, and oversized input are rejected. No imported validity claim or derived
certificate is trusted; only the finite source family is stored.

The validator is checked exhaustively against the full arbitrary-subfamily
definition for every family on three elements. Completion is checked against the
intersection of all valid supersets. The desktop journey exercises both closure
witnesses, repairs, presets, empty-universe behavior, invalid labels, keyboard
interaction, and navigation persistence.
