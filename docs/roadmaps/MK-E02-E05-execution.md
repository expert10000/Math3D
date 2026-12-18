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
gets one job, a 30-second timeout (75 seconds for Sage) and a 64 KiB stdout limit. The host allows four
processes. Input bounds and the managed broker limits do not enforce an OS heap cap.
Test cancellation during an optional run, then repeat the same calculation.
A browser session exposes Native only. Live Sage, licensed Wolfram, Windows WSL,
installed desktop and full UI acceptance remain separate from fixture results.

## MK-E06–E12 · extended execution and acceptance

The extended profile adds exact inverses, rational roots and the monic GCD of p and
its derivative on all four providers. Inverse outputs must multiply back to identity.
Rational roots are distinct, checked by substitution and filtered by the requested domain.
This is a different operation from Wolfram Solve, which rejects a non-rational answer.
The expression parser also accepts sin(p), cos(p) and exp(p) for differentiation and
sqrt(p^2) for simplification. The worker receives a fixed operator and coefficients,
never expression text. A simplifier may conservatively retain |p|. Comparisons are
structural, so different equivalent representations can produce a disagreement.

Python adds symmetric matrix eigenvalues and evaluation at a rational point with
16–150 significant digits. High precision requires at least 50 digits for approximate
evaluation. Binary64 methods are excluded. The initial evaluation point is 1/2.
The eigenvalue profile requires symmetric entries written identically across the diagonal.

Open Compute → Runtimes to set the policy. Local preferences use math3d.execution.policy.v1.
Only validated policy fields persist. Rediscover providers after restarting. The same
panel appears in Graph and Geometry Services, CAS and Number Theory operations, Workbook
formula cells and the Quantum scene inspector. Graph expressions and Workbook formulas
can be copied into the panel. The portable input parser does not accept arbitrary LaTeX.
Quantum offers independent matrix calculations, initially a Pauli X example. Existing
domain tools, dedicated Sage console jobs and scene producers retain their original
execution paths. An execution record describes the input actually run. It is not a
replacement for an existing Project analysis artifact.

The Windows source workflow exercises Native persistence and the live Python worker.
To run acceptance against an installed build, set MATH3D_PACKAGED_APP_EXE to that
executable. Use a configured Python interpreter and installed Sage or the default WSL
distribution. In PowerShell, after building the source or selecting the installed app, run

```powershell
$env:MATH3D_LIVE_PROVIDERS = "python,sage"
npx playwright test tests/e2e/math-runtime-desktop.spec.ts --workers=1
```

For Wolfram, use a separately activated development checkout with no packaged executable
override. Set MATH3D_LIVE_PROVIDERS to wolfram and repeat. For Sage legacy agreement,
from the repository root in the Sage environment run

```sh
sage -python -m unittest discover -s services/math-execution -p test_sage_parity.py -v
```

A skipped provider or missing receipt leaves that acceptance area open. Record each
engine version, source commit, platform and whether the app was installed or source-built.
No Wolfram redistribution rights or installer qualification are inferred.
