# Inspect the sign of a plane curve along a line

In Graph, select an implicit polynomial and expand **Local curve geometry**. Use **Find intersections** and expand **Sign intervals and lengths**.

- GC-37 evaluates the polynomial at exact rational midpoints of open gaps between isolated roots.
- GC-38 keeps the entire width of every non-exact root enclosure unassigned, including unresolved clusters. Each strict sign receives a lower bound from known spans and an upper bound that also includes the unassigned width.
- GC-39 multiplies parameter widths by the norm of the line direction. The exported integer numerators and common denominator give exact parameter bounds. The displayed world lengths are rounded estimates. An isolated root contributes zero length. A line contained in the curve contributes its full length to equality.
- GC-40 shows the ordered spans and a strip with root markers. The list retains enclosures smaller than a screen pixel. The sign depends on the equation. For example, negating the polynomial exchanges positive and negative.
- GC-41 verifies a saved comparison against the selected polynomial, point, direction and segment. Original line evidence still reopens through the existing line file control. Sign evidence only verifies the current selection.
- GC-42 adds native and browser coverage. Run `node tools/math/curveAcceptance.mjs` and, with the web build ready, the kernel Playwright tests matching `GC-11`.

For the unit circle with origin (1, 0), direction (1, 0) and −4 ≤ t ≤ 4, the negative part runs from −2 to 0 and has length 2. Changing direction to (0, 1) gives a tangent and zero negative length. The original sign file must then fail verification.

The polynomial degree, integer coordinates, grid precision and direction limits are those of the line inspector. These measurements describe a single segment. They do not determine the area of a planar region.
