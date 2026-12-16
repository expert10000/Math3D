# Topology local Z/2Z homology

T07 provides immediate finite-field homology feedback from the shared canonical
pipeline.  It is an exact calculation over the field `Z/2Z`, not an approximation
and not an integral-homology or torsion calculation.

## Authoritative path

```text
TopologyDocument source generation
  -> T03 canonical finite 2-complex
  -> T04 structural/algebra gate
  -> T06 exact sparse integer boundary artifact
  -> T07 bounded sparse reduction modulo 2
  -> compact F06 AnalysisResultEnvelope
```

The result contains the coefficient field and characteristic, chain dimensions,
ranks of `d1` and `d2`, Betti dimensions `beta0` through `beta2`, group notation,
algorithm/engine provenance, exact source revision/hash/generation, and the T06
matrix handle.  Matrix bytes and reduction workspace are never embedded in the
result record or persistent Topology source.

## Bounds and failure behavior

The local engine enforces reviewed cell, nonzero-entry, and reduction-step limits.
A limit produces an explicit `unsupported` result without partial Betti numbers.
Malformed matrices fail, stale source generations are withheld, and only a T06
`topology.cellular-boundary-d1-d2` artifact handle is accepted.

The Algebra view labels the new result `Local finite-field feedback`, always shows
`Z/2Z`, and states that the output does not compute integral homology or torsion.
T08 remains the planned constrained Sage path for integral homology and Smith normal
form under its own provenance.

## Check an integral lift

In **Topology → Algebra View**, select canonical edges in **Mod-2 cocycle
lift** to assign coefficient 1. Select **Check integral lift** to test the
assignment against the current exact signed face boundaries. An odd face
evaluation identifies a failed cocycle condition.

For a cocycle, the checker uses the integral reduction to give an integral
cocycle with the selected parity or an order-two Bockstein obstruction. The
obstruction evidence shows half the integer coboundary and a face chain that
detects it modulo the indicated integer. For a face attached along `a a a a`,
selecting `a` gives the residue 2 mod 4. Checking a cochain leaves the editable
source and undo history intact.

## Build a double cover from the edge assignment

In the same panel, **Preview double cover** shows the two-sheet construction.
Selecting an edge makes a traversal switch sheets in either direction. A face
with odd evaluation blocks construction because its lifted boundary would end
on the other sheet. An integral lift is optional.

**Apply double cover** opens the cover as an editable CW source in Algebra
View. One Undo restores the previous source. For the one-loop example with face
`a a a a`, selecting `a` gives a connected cover with two cells in each
dimension and integral homology `Z, Z/2Z, Z`. With every edge unselected, the
cover is two separate copies of the input. Editing the assignment or source
clears the preview. Lifted cell counts and signed occurrences must stay within
the existing exact analysis limits.

Use **Set reference** to keep one valid assignment while editing the selected
edges. **Compare assignments** verifies whether the same cover can be obtained
by swapping the sheet labels at listed vertices. If the covers differ over the
source, the result gives a signed closed walk and the sheet-change parity for
each assignment. The reference clears when the source changes.

**List cover classes** finds one edge assignment per cover over the current
connected source when mod-2 β₁ is at most four. Each representative has
coefficient zero on the edges of a spanning tree. The zero representative
gives two components, and each other representative gives a connected cover.
Select a representative to preview its cover. Source edits clear the list.

With a cover preview open, **Compute projection on H₁** gives the integral
homology image of each cover generator. The worker verifies that lifted
faces project with the same signed attachments. For the connected cover of
the `a a a a` complex, the nonzero cover generator maps to 2 mod 4.
Changing the assignment clears the result.
