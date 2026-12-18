# MK-E02–E05 · Local mathematical execution

Open **Scientific Computation → Scientific execution · Runtime Manager** in the inspector.
The default local inventory includes Native. Choose **Discover runtimes** to probe optional
desktop processes. To check a licensed developer Wolfram installation, first clear Offline
and Open source only. No engine installer or activation is included.

## Portable operations

Use `parseOperation` for text or `fromPolynomialAst` for a portable AST with symbol ID x.
Pass the resulting request to `executeMath` with a policy, discovered inventory,
optional desktop bridge, AbortSignal and optionally a document generation and current
source resolver. F08 routes each job through the scientific job service. The standalone
inspector uses the request hash as its source. Save execution record exports JSON with
the request, policy, source, versions, methods, attempts, outputs and comparison.
This panel does not modify existing workbench documents or the torus journey.

* Inputs are rational polynomials of degree at most 12 and rational matrices up to
  8 by 8. Enter `(x^2-1)/2` or `1/2 1; 1 2`. Each numerator and denominator has at
  most 12 digits. Coefficient vectors start with the constant term. Matrices use rows.
  The shared AST conversion performs normalization before dispatch. Simplification
  and expansion exercise this common form and do not independently test the parser.
* All four providers support differentiation, simplification, Q factorization,
  rank and determinant. Native may decline incomplete factorizations. A factorization
  starts with a constant unit and repeats factors according to multiplicity.
  Both products are reconstructed exactly for comparison. This checks equality,
  not a certificate of irreducibility.
* Native, Python and Wolfram support expansion, a zero-constant primitive and the
  right limit at zero. Wolfram additionally accepts FullSimplify and Solve with
  real or positive x. Only rational solution lists are accepted. Each returned root
  is checked by exact substitution. Completeness requires a separate proof.
* Python adds 50-digit evaluation at 1/2, singular values, Brent root finding,
  bounded minimization, six-node cubic spline interpolation at 1/2 and the initial
  value problem y' = p(t)y, y(0) = 1. Numerical experiments use [0,1].
  Native and SciPy quadrature compare integral values at tolerance
  1e-9 times max(1, |a|, |b|). Their error estimates are recorded separately.
* Automatic order is Native, Sage, Python, Wolfram after filtering. All workers run
  locally. Offline also excludes Wolfram discovery because activation may need connectivity.
  Binary64 methods are unavailable under high precision or exact-only policies.
  With fallback enabled, unavailable pins may be bypassed and a busy host gets one
  retry before F08 tries another provider. Invalid results, mathematical errors,
  cancellation, expired jobs and stale sources stop execution. Verification requires
  a distinct second provider and records disagreement explicitly.

## Local setup and acceptance

1. Set MATH3D_SAGE to a trusted Sage executable or put sage on PATH. Windows defaults
   to sage in the default WSL distribution with ordinary /mnt drive mounts.
   The worker uses sage -python and imports Sage directly. Existing Sage gateway
   operations are unchanged. Compare the derivative of x^2-1, factorization of
   (x^2-1)/2 and rank of the example matrix against Native. Expect 2x, factors
   with roots ±1 and rank 1.
2. Use a separately activated local WolframScript installation in a development
   checkout. MATH3D_WOLFRAMSCRIPT can specify its absolute path. Check those same
   comparisons, the primitive of x^2, and Solve for x^2-1 on the positive domain
   (only 1). Check unavailable and inactive cases separately. Distribution approval
   is outstanding. The packaged host refuses Wolfram and excludes the WLS script.
3. Create an optional Python 3.12 virtual environment. Install
   `services/math-execution/requirements.txt` using its interpreter and set
   MATH3D_SCIENTIFIC_PYTHON to the interpreter's absolute path before launching.
   From the repository root, run the following with the environment active.

```sh
python -m unittest discover -s services/math-execution -v
npm --prefix renderer test -- src/kernel/mathRuntime.test.ts src/kernel/mathRuntimeLive.test.ts
```

The Python live test skips unless MATH3D_SCIENTIFIC_PYTHON is set. Each worker
gets one job, a 30-second timeout and a 64 KiB stdout limit. The host allows four
processes. Input bounds and the managed broker limits do not enforce an OS heap cap.
Test cancellation during an optional run, then repeat the same calculation.
A browser session exposes Native only. Live Sage, licensed Wolfram, Windows WSL,
installed desktop and full UI acceptance remain separate from fixture results.
