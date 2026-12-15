# MK-C01 — Portable bounded numerical evaluator

Status: native scalar binary64 evaluator, reusable safe evaluation plans, opt-in Graph and Surface preview bridges and reproducible benchmark. Builds on A02/A05/A07 and B02 without an external runtime. No changes to persisted expression or Project schemas and no broker/backend registration.

## Public contracts

- `compileMathematicalNumericExpression(ast, { domain, assumptions })` validates the portable AST and creates an immutable plan with a version, identity hash, symbol slots, instruction count and `evaluate(bindings, { maxOperations, deadlineMs })` method. Unsupported or invalid compilation throws; the convenience API below reports structured outcomes instead.
- `evaluateMathematicalNumericExpression(ast, bindings, options, budget)` compiles/reuses a plan and returns a finite scalar value or an explicit invalid, unsupported or limit result.
- `clearMathematicalNumericPlanCache()` resets the bounded 32-entry LRU. The key hashes the immutable validated AST, numeric domain, version, principal branch policy and validated assumptions. Binding values are not part of a plan key, so parameter changes do not recompile the mathematical recipe.
- `compileGraph2DNumericPreview(ast, variables)` and `compileRealNumericPreview(source, variables)` bridge the existing safe parsing profiles. A null result means the existing evaluator must remain in use.

Values are approximate IEEE-754 binary64, `precision: "binary64", exact: false`, even when the input is an exact integer or rational. Complex mode returns explicit finite `{ re, im }` values; real mode accepts finite numbers only. No implicit complex-to-real conversion. No arbitrary JavaScript evaluation or backend executable source.

The plan compiles a bounded immutable AST to private stack instructions, with constant values and symbol indices resolved once. Each evaluation checks only referenced symbols and assumptions. Bindings must be own data fields (no accessor reads); an invalid binding, undefined operation or nonfinite intermediate aborts the scalar result. Assumption comparisons check the actually represented binary64 number against exact rational bounds without rounding the bound to a double; all finite real doubles are rational values, integer membership uses integer-valued doubles. Complex input with a nonzero imaginary component cannot satisfy an ordered real comparison. Assumptions guard evaluation; they are not used to rewrite the recipe or assert new exact identities.

## Supported function table

| Expression | Real domain | Complex domain |
| --- | --- | --- |
| Integer, rational, decimal, pi, e | Approximate scalar | Approximate complex scalar |
| i | Unsupported | Imaginary unit |
| Add, negate, multiply, divide | Binary64; zero denominator invalid | Complex binary64; zero denominator invalid |
| Power | Negative base requires integer exponent; zero to nonpositive power is invalid | Principal power (integer real-axis powers retain real results); zero only admits positive real exponent |
| sin, cos, tan | Supported; tan pole threshold | Supported; scaled large-imaginary tan |
| sinh, cosh, tanh | Supported | Supported; scaled large-real tanh |
| asin, acos, atan | Supported, asin/acos restricted to [-1,1] | Explicitly unsupported in this initial numeric version |
| sqrt | Nonnegative real arguments | Principal branch, negative real axis gives positive imaginary root |
| ln, log10, log2 | Positive real arguments | Principal logarithm, zero invalid |
| exp, abs | Supported | Supported; abs is modulus with zero imaginary part |
| Equations/lists/matrices | Unsupported scalar recipe | Unsupported scalar recipe |

The complex principal argument convention is (-pi, pi], treating signed zero on the negative real axis as the upper side. Points below the cut can have a negative imaginary logarithm. The result is not interval arithmetic, arbitrary precision or certified branch continuation. Near poles on the real tangent axis, abs(cos(x)) < 1e-12 is treated as an invalid sample (the established Graph threshold); this is a numerical guard, not an exact root proof or a general solver residual tolerance. Domain checks do not silently clamp values. Extreme values may overflow, underflow, or lose precision under binary64; nonfinite results are explicitly rejected, and underflow to a finite zero is not an exact assertion.

## Work and failure policy

The hard plan/evaluation limit is 4,096 charged operations (opcodes, binding loads and assumption checks), on top of A02 AST limits (2,048 nodes, depth 64, bounded literals and JSON). Optional smaller evaluation work limit and absolute deadline are checked before execution, periodically and before publication. No partial scalar values, unbounded loops, recursive evaluation of raw trees, custom opcodes or dynamic code generation. This bounds admitted algorithmic work, not a strict real-time guarantee. Plan caching is bounded to 32 entries.

Outcome status: `value`, `invalid`, `unsupported`, `limit`. Failure codes distinguish missing binding, invalid input, violated assumption, singularity, domain, nonfinite value, unsupported operation and limit. Invalid samples are not converted to zero or retried with another evaluator.

## Preview integration and rollout

Default behavior remains legacy. Build the renderer with `VITE_MATH3D_NATIVE_NUMERIC_PREVIEW=1` to opt in. Graph's explicit Cartesian interactive/draft/continuation/buffer/edge-extension requests pass the switch through the existing sampling worker, sampling cache key and core sampler. The original Graph AST is translated directly from the validated legacy tree; original depth bounds and Graph log=log10 semantics are preserved. Other Graph object families and deterministic publication remain on their established paths. No new worker protocol is needed; plans compile and cache in the existing worker or local fallback. Unsupported dialect functions such as sec/tau fall back before sampling rather than broadening the new AST.

Surface custom height and parametric coordinate viewers select a native plan after legacy Real parser acceptance (Real log is natural, implicit multiplication retained). Surface source text, baking, scientific reports, and implicit-surface execution stay on their existing paths. Unsupported Real functions such as min/max fall back before sampling. The viewer adapter returns NaN for invalid native samples so the established validity mask excludes triangles and samples; no coordinate fallback is used once a plan is selected. Native preview can intentionally be stricter than legacy, e.g. 0^0 is undefined and intermediate overflow is rejected.

Graph's adaptive sampler also retains a gap at an observed invalid quarter-point even when depth is exhausted, rather than joining valid endpoints across a known hole. Sampling remains bounded and may miss unsampled narrow discontinuities; this is not a proof of continuity. Default sampling shares this correctness fix.

## Verification and benchmark

- 58 new focused tests; 477 cumulative mathematical-kernel tests across 17 files.
- 45 additional Graph sampling/scene/cache/path/plot and Surface/expression regressions across seven files.
- Parity on seeded Graph formulas and Surface coordinates, legacy fallback, real/complex branches, exact-assumption checks, rejection of malformed/accessor data, budget/deadline limits, gap preservation, saved source identity, deterministic publication exclusion, and viewer triangle validity.
- Scoped strict TypeScript and dependency-boundary check; interactive installed desktop/mobile qualification and remote CI are separate.

Run `npm run benchmark:math:numeric` after installing the renderer dependencies for a seeded, repeatable 4,096-sample Graph and Surface comparison (seven alternating measured passes after warmup, report median time, operation count, checksum and maximum absolute error). The test suite also contains a deterministic reusable-plan benchmark fixture. In one local Node v24.24.0 run:

| Fixture | Native median | Legacy median | Maximum absolute error |
| --- | ---: | ---: | ---: |
| Graph sin(x)*exp(-x^2/4)+cos(2*x) | 4.56 ms | 5.62 ms | 0 |
| Surface (2+cos(v))*sin(u) | 3.56 ms | 1.33 ms | 0 |

These are warm scalar-evaluation timings for those fixtures, not a general application performance guarantee. Surface overhead motivates retaining opt-in rollout pending optimization and interactive qualification.

Next: MK-C02 — numerical root finding and convergence explorer (bisection, Newton, secant, safeguarded hybrid strategy, bounded iterations, residual and bracket evidence).
