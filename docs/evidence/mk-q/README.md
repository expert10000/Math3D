# Native quadrature sampling

Both CSVs use the Core parser and numerical integrator on Node 24.24.0 with default budgets and absolute tolerance 1e-8. The baseline uses the solver from PR #167. Bounds are [0,1] except for sin(x) on [0,π]. Absolute errors compare the last complete estimate to zero, 3, 1/3 and 2 respectively. Only converged rows publish a value.

| 27 cases per group | Wrong successes before → after | Converged before → after | Median evaluations | p95 evaluations (nearest rank) |
| --- | --- | --- | --- | --- |
| Cosine grid from #153 and extensions | 18 → 0 | 26 → 15 | 17 → 5111 | 2149 → 16385 |
| Constant, quadratic and sine | 0 → 0 | 25 → 25 | 41 → 61 | 12289 → 12289 |

Independent samples are charged to the same evaluation and operation budgets. Adaptive Simpson prioritizes leaves with high interpolation defects. Composite methods refine the grid. At the maximum trapezoid grid the off-centre split samples also serve as probes. These are heuristic checks. An unobserved peak can still escape a finite grid.
