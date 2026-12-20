# Enclose the area of implicit regions

In Graph select an implicit polynomial and open **Implicit region area**. Use **Bound region area** on the default square for the unit circle. The interval for F < 0 encloses π. Increase the subdivision depth and compute again. Save the summary and verify it against the same equation, window and depth. An edit clears the previous result.

## How to read the evidence

- GC-43 evaluates the polynomial over whole closed cells. It accepts the existing degree-eight integer polynomial subset and integer bounds in [−1000,1000].
- GC-44 uses exact integer endpoints. For a depth d grid, each coordinate has denominator 2^d and the polynomial range uses a common denominator 2^(8d). Odd powers preserve order. Even powers take zero as the lower endpoint if their input straddles zero.
- GC-45 classifies a cell only when the entire enclosure excludes zero. Dependency between terms can widen a range. This is safe even when the curve has tiny components, repeated factors, or zeroes between sample points.
- GC-46 subdivides unresolved cells breadth-first to depth 1–8 with a maximum of 8193 visited cells. Unsplit cells that cannot be classified stay unresolved. The lower area sums classified cells of the chosen sign. The upper area includes all unresolved cells. Shared edges have zero planar area.
- GC-47 draws cells in world aspect ratio with increasing y upwards. Negating the polynomial exchanges positive and negative. These areas are clipped to the selected rectangle and say nothing about the outside.
- GC-48 saves integer area numerators, the common denominator, the input and the budget outcome. Verification recomputes the original summary. JSON must match the canonical export, up to surrounding whitespace. This is a consistency check without author authentication.

Run `node tools/math/curveAcceptance.mjs` for the inventory and native tests. After building the web app, run the kernel Playwright scenario matching `GC-11 creates an editable contour graph`. It checks coverage of π, file verification, invalidation on a depth change and rejection of reversed bounds.
