# Kernel Lab and independent verification

Open **Kernel workspace → Kernel Lab** or use the Kernel Lab tab in Architecture & capabilities.
Native runs without an external engine. In the Runtime Manager, discover installed engines
before selecting a pinned provider. All engine calls use the Phase E F08 path.

## Walkthrough

1. Enter `x^3 - 3*x + 1`, select Differentiate and press Enter. The expected output is
   `3*x^2-3`. Inspect the coefficient identity and the sampled plot.
2. Open the native derivation. Step through the recorded rules and replay the trace.
   A replay checks repeatability. A trace describes the native algorithm even when a
   different provider computed the displayed answer. Truncation and conditions remain visible.
3. Save the run. Reopen Kernel Lab and select it under **Saved runs and timings**.
   Restoring a run reads a historical snapshot without starting an engine.
4. Choose **Create Workbook** for a new independent Workbook with the input, output,
   receipt and evidence. Use the existing Project workflow to adopt it if needed.
5. For a real-domain expression, send a draft to Graph or Algebra and review it in
   the receiving editor. Surface preview renders z = f(x) in the Surface Viewer.
   Send to Surface stages a draft for the formula controls of an explicit Surface
   document. Open that document and choose **Load Kernel Lab formula**, then review
   before applying. Drafts are session-only. No Project source is overwritten on send.
6. Try `sqrt(x^2)` with Simplify on the real and positive domains. The positive-domain
   result cannot be transferred to an editor that would drop the domain restriction.
7. For rank or inverse use a matrix such as `1 2; 3 4`. For quadrature use `x^2`
   on the unit interval. The output shows numerical agreement within a tolerance.

## Architecture views

**Algorithm steps** records one bounded native computation. The inspector shows the
rule, before/after state, conditions, coverage, details and hashes. The six recipes
cover differentiation, simplification, expansion, factorization, integration and solving.
The solver recipe uses the real domain. No intermediate states are inferred for an
engine that does not supply them.

**Compare engines** submits one pinned job per selected eligible provider, with fallback
disabled. A missing second provider leaves independent comparison unavailable.
The first successful job in registry order is the reference. Different normalized
forms may require manual resolution. Equal unchecked answers remain inconclusive.
Export JSON for the complete comparison including failures and job IDs.

## Interpretation and limits

- Exact checks operate on the normalized request. They do not independently verify
  the expression parser. Polynomial checks cover derivative and primitive identities,
  factor products, substitution and selected domain conditions. Root completeness
  is only claimed when distinct roots meet the degree bound. Factor irreducibility
  is outside the product check. Rank and determinant use exact minor expansion.
- Exact matrix products test inverses and compatible boundary maps. The numerical
  eigenpair residual rejects zero vectors. These two specialized checks for boundary
  maps and eigenpairs are callable from code and exercised by fixtures.
- The torus example uses a periodic triangular mesh (major radius 3, minor radius 1)
  at the outer equator. It compares angle defect divided by barycentric area against
  1/4 at two resolutions. Half the change under refinement, floored at 1e-10, is a
  heuristic tolerance. No rigorous enclosure or certification is claimed.
- Individual checks are saved separately under math3d.verification.v1 (100 entries).
  Kernel Lab stores up to 20 explicit snapshots under math3d.kernelLab.v1. A hash
  detects accidental changes and does not authenticate the author. Timing includes
  worker startup and any comparison job. This is observation history, not MK-F03.
- Editing a request invalidates the displayed result. Engine unavailability, errors,
  cancellation and discrepancies are distinct from success. Native synchronous work
  can suppress publication on cancellation but cannot interrupt an active call.

## Qualification

Run the focused renderer tests in the MK execution workflow and the source-built
Playwright test in tests/e2e/kernel-lab-desktop.spec.ts. The latter covers Enter,
verification, plotting, replay, cold restart and Workbook transfer. Live engines and
packaged builds require their own evidence. See [Phase E setup](MK-E02-E05-execution.md).
