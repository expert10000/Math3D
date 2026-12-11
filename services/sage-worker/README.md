# SageMath Worker

Dockerized SageMath symbolic/exact backend for Math3D.

MATH3D's Symbolic Mathematics panel has an explicit **Local WSL / Docker service** selector.
Simplify, Factor, Expand, Solve, Gradient, Hessian, Singularities, polynomial factorization,
and exact roots support both choices. Local WSL is the default for those nine operations and uses the bounded desktop
worker or the same-machine web proxy. Matrix, Groebner, number-theory, and bounded algebra-object reconstruction operations
currently use Docker. The Docker polynomial roots endpoint works over the rationals;
choose Local WSL for algebraic root certificates. Switching backends does not start or
install either runtime automatically.

## Local WSL setup on Windows

Install Ubuntu with WSL, then install a SageMath Conda environment inside Ubuntu.
The desktop worker probes `/usr/bin/sage`, `/usr/local/bin/sage`, and a named
`sage` environment under Miniforge, Mambaforge, or Miniconda in the default
Linux user's home directory. It runs Sage only for an explicit computation.

```powershell
wsl --install -d Ubuntu
```

Inside Ubuntu, install Miniforge and create the environment:

Use the [Miniforge installer](https://github.com/conda-forge/miniforge#install)
and the [SageMath installation guide](https://doc.sagemath.org/html/en/installation/index.html)
for the current installer steps. Then run:

```bash
conda create -n sage -c conda-forge sage python=3.12
~/miniforge3/envs/sage/bin/sage --version
```

If the distribution is named differently, set `MATH3D_WSL_DISTRO` before
starting Math3D. A cold WSL startup can take up to a minute; the app reports
missing Sage or WSL startup failures through its local health check.

## Start

```powershell
docker compose -f services/sage-worker/docker-compose.yml up --build
```

Service URL:

- `http://127.0.0.1:8767`

### Direct Number Theory studies and the private gateway

p-adic studies and quadratic local extensions require this **direct worker**.
Number Theory uses the active Project automatically. With no active Project,
it creates and opens a saved **Number Theory** project, so a connected worker
is enough to enable Run on first entry. Reopening the workspace reuses that
project and its saved studies. Use **Switch project** to choose another one.
The private gateway on port 8770 intentionally offers only GCD and modular
inverse. A healthy gateway, or a worker exposing port 8767 only inside Docker,
does not make the direct worker reachable from the desktop app. The compose
file above publishes 8767 to localhost and restarts the worker when Docker
restarts, unless you explicitly stop it.

After updating source, rerun the compose command with `--build`. Check
`http://127.0.0.1:8767/health` for both `sage.numberTheory.padic` and
`sage.numberField.localExtensions`, then choose **Retry** in Number Theory.
A Sage version alone does not establish support: an older worker image can
report SageMath 10.10 while omitting both operations.

The focused real-worker desktop gate (including save and independent reopen) is:

```powershell
npx playwright test --config playwright.sage-live-desktop.config.ts tests/sage-live-desktop/numberTheoryStudyAcceptance.spec.ts
```

The p-adic worker explicitly uses capped relative precision. Project evidence
validation checks each operand's cutoff and propagates it through addition and
multiplication; finite cancellation remains undetermined. Displays are generated
from checked digits and precision. Original Sage text remains in the hashed
evidence record for diagnostics and compatibility with existing valid Projects.
Evidence with unsupported precision or exact-zero claims is rejected on import;
rerun those studies against the current worker.

Run the opt-in browser qualification against the real service:

```powershell
npm run test:sage:live-docker
```

The test runs Simplify, both matrix operations, Gröbner basis, GCD, and modular
inverse in Surface Services, then runs Gröbner basis in Geometry Services. It
checks exact results, a non-invertible modular-inverse diagnostic, and the
corresponding successful and failed Compute jobs. It does not mock `/run`.

The Number Theory workspace has focused live Docker checks on both platforms:

```powershell
npx playwright test --config playwright.sage-live-docker.config.ts --grep 'web Number Theory runs'
npx playwright test --config playwright.sage-live-desktop.config.ts --grep 'live desktop Number Theory runs'
```

These checks run GCD and modular inverse with the workspace defaults (84 and 30,
then 3 modulo 11), verify the exact results in Inspector, and confirm the
reported SageMath version and completed Compute jobs. They contact the real
service on `127.0.0.1:8767` without intercepting its requests.

## API

- `GET /health`
- `GET /operations`
- `POST /run`

`POST /run` accepts only predefined operations:

`sage.algebra.reconstruct` accepts a versioned `math3d.sage-algebra-reconstruction` snapshot of A01 object records in parent-before-child order. The worker checks each exact definition hash and parent revision before constructing `ZZ`, `QQ`, `Z/nZ`, canonical finite fields, polynomial rings, bounded quadratic number fields, or a bounded quadratic extension of a saved quadratic field. For the extension it checks the base inclusion, both defining relations and the absolute degree product. The request is limited to 32 KiB and 32 objects; finite-field cardinality is capped at 65,536 and polynomial rings at eight variables. It returns structured exact metadata, not a serialized Sage object. No user-provided Sage or Python source is evaluated. Local WSL and the private gateway do not advertise this operation yet.

`sage.numberField.elementDossier` and `sage.numberField.primeDecomposition` accept a pinned D01 quadratic-field snapshot through `math3d.sage-number-field-operation` v1. Elements have two canonical integer power-basis coefficients bounded by 4096; rational primes are limited to 2–97. The worker reconstructs the saved field, computes exact norm/trace and embeddings or factors `(p)` into prime ideals with `e`, `f` and norms. Both are Docker-route operations. Local Sage 9.5 worker fixtures exercise the implementation; the B08 live 10.10 comparison is recorded separately in `docs/evidence/sage-b08-live-2026-11-05.md`.

`sage.galois.analyze` accepts `math3d.sage-galois-analysis` v1 for a pinned `QQ[x]` ring. It bounds input to monic irreducible integral polynomials of degree 2–4 with coefficients at most 100 and group order at most 16. The `x^4-2` order-eight result retains its complete ten-subgroup correspondence. Supported larger groups show at most eight sampled subgroup/fixed-field pairs with an explicit omitted count and partial marker; displayed links may skip omitted intermediate subgroups. The app independently checks each shown subgroup and degree relation before retaining Project evidence. The viewer can save its regular action as a revisioned finite-group object pinned to the source ring, polynomial, splitting polynomial and evidence ID. GAP dossier operations on that object use the existing `sage.group.dossier` route and its group-order/action bounds.

`sage.algebra.inspectDomains` accepts two validated reconstruction snapshots from the same Project, up to 60 KiB combined. It returns each pinned parent descriptor (kind, characteristic, field/commutativity/exactness, coefficient-domain reference, variables and monomial order) and checks Sage's canonical coercion in both directions. A canonical map has a deterministic reference tied to both object revisions and definition hashes. A missing map returns `NO_CANONICAL_COERCION` with source and target characteristics; an indeterminate Sage check returns `COERCION_CHECK_FAILED`. It does not assume that abstractly isomorphic parents can be coerced. This operation is currently Docker-only in the application.

On a machine with Sage installed, the constructor and script entry point can be checked with:

```bash
cd services/sage-worker
sage -python -m unittest service.test_algebra_reconstruction -v
```

```json
{
  "operation": "sage.symbolic.simplify",
  "params": {
    "expression": "sin(x)^2 + cos(x)^2",
    "variables": ["x"]
  }
}
```

Result shape:

```json
{
  "engine": "sagemath",
  "operation": "sage.symbolic.simplify",
  "success": true,
  "latex": "...",
  "result": {},
  "warnings": []
}
```

## Supported operations

- `sage.symbolic.simplify`
- `sage.symbolic.factor`
- `sage.symbolic.expand`
- `sage.symbolic.solve`
- `sage.symbolic.gradient` (exact derivatives of a three-variable surface equation)
- `sage.symbolic.hessian` (exact second derivatives)
- `sage.symbolic.singularities` (isolated solutions of F = 0 and grad F = 0 for `x,y` or `x,y,z`, at most 64; or bounded two-generator ideals in three variables, with Jacobian minors and at most 64 isolated rational real singular points)
- `sage.matrix.eigen_exact`
- `sage.matrix.charpoly`
- `sage.matrix.linear_dossier` (bounded exact `QQ` RREF, kernel and image bases, and square-matrix minimal polynomial)
- `sage.matrix.integer_forms` (bounded exact `ZZ` Smith and row-Hermite forms, with verified transformations when available)
- `sage.module.invariantFactors` (pinned `ZZ` module relation map and verified Smith decomposition)
- `sage.chain.homology` (pinned three-degree `ZZ` chain complex; checks `d1*d2=0` and returns Smith witnesses for `H0`, `H1`, `H2`)
- `sage.finiteField.explore` (pinned `GF(p^n)` with at most 64 elements; exact Frobenius, trace, norm, minimal polynomial, primitive elements and a table up to order 16)
- `sage.numberTheory.padic` (bounded `Zp`/`Qp` arithmetic over a pinned `ZZ`/`QQ` parent, with explicit precision, simple-root Hensel lifts, and checked singular residue levels)
- `sage.numberField.localExtensions` (pinned quadratic field; odd primes 3–31 away from the power-basis index, precision 2–16, exact prime ideals and finite-precision `Qp` local models)
- `sage.ellipticCurve.dossier` (pinned nonsingular short Weierstrass curve over `QQ` or prime `GF(p)`, 5 ≤ p ≤ 1009; exact discriminant, `j` and optional sample-point doubling)
- `sage.polynomial.roots_exact`
- `sage.polynomial.factor`
- `sage.polynomial.dossier` (bounded exact `QQ[x]` analysis: factorization, square-free decomposition, derivative, discriminant and rational roots)
- `sage.groebner.compute`
- `sage.numberTheory.gcd`
- `sage.numberTheory.modInverse`
- `sage.topology.integer_homology` (strict canonical sparse-matrix payload only)

The Topology operation is intentionally not a source-code endpoint. It accepts only
the versioned Math3D canonical boundary-matrix schema, enforces cell/nonzero/integer
limits, verifies `d1*d2 = 0`, and returns compact integral groups, Smith diagonals,
SageMath version, and diagnostics.
