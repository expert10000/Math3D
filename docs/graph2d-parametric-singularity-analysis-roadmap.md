# Math3D — Parametric curve singularity analysis

**Commit roadmap and scientific acceptance specification | 2026-12-15**

Status: implementation contract; PS-01 fixture manifest accompanies the initial feature branch. Individual commit and CI evidence determine qualification. Repository: [expert10000/Math3D](https://github.com/expert10000/Math3D). Native TypeScript first; optional independent engines may verify examples but must not be required for the default feature.

## 1. Verified starting point

- [ff4040b](https://github.com/expert10000/Math3D/commit/ff4040b676c4f97787ba87c46476d71d3f792f4b): transverse self-crossings, Graph Report operation, native API, saved-report and CSV tests.
- [aaf5535](https://github.com/expert10000/Math3D/commit/aaf5535d9436029971cb0406356d86baf06a33ad): capability inventory registration.
- Current [`graph2dParametricSelfCrossings.ts`](https://github.com/expert10000/Math3D/blob/main/packages/core/src/graph2dParametricSelfCrossings.ts) uses fixed-coordinate normalized adaptive sampling, chord intersections, 16 bounded refinement steps, a minimum normalized crossing sine of 1e-4, nonadjacent branch intervals, exclusions for possible domain boundaries and closure seams, budgets (32–12000 parameter evaluations, 128000 pair checks, 64 results). Its result preserves two parameters, coordinates, Euclidean residual, source identity and algorithm provenance. It intentionally refuses parallel tangents and leaves overlapping chords unresolved. Finite scans are not mathematical completeness proofs.
- [`graph2dParametricSelfCrossings.test.ts`](https://github.com/expert10000/Math3D/blob/main/renderer/src/graph2d/graph2dParametricSelfCrossings.test.ts) tests the nodal cubic, an off-grid shift, zoom/log-display independence, restricted interval, circle seam, small budget, quadratic contact, retracing and an off-grid hole. [`graph2d-parametric-self-crossings.spec.ts`](https://github.com/expert10000/Math3D/blob/main/tests/e2e/graph2d-parametric-self-crossings.spec.ts) tests report, locate, save, cold reopen and CSV.
- [`graph2dParametricDifferential.ts`](https://github.com/expert10000/Math3D/blob/main/packages/core/src/graph2dParametricDifferential.ts) evaluates authored coordinates and first/second derivatives, distinguishes regular/singular/undefined/unresolved, withholds curvature and ordinary tangents at zero speed. [`graph2dDerivatives.ts`](https://github.com/expert10000/Math3D/blob/main/packages/core/src/graph2dDerivatives.ts) public derivative orders are 1 | 2; third/higher derivatives need a new bounded jet path.
- [`graph2dParametricSignedArea.ts`](https://github.com/expert10000/Math3D/blob/main/packages/core/src/graph2dParametricSignedArea.ts) integrates 1/2 ∫ (x y' − y x') dt under numerical closure and quadrature validation; v2 does not insert a closing chord. Existing length integrates speed and counts retracing.
- [`graph2dReportWorkspace.ts`](https://github.com/expert10000/Math3D/blob/main/packages/core/src/graph2dReportWorkspace.ts) dispatches bounded synchronous calculations through the host's killable worker. Saved reports are `math3d.graph-report.v1`; validator limits include 384 KiB per report, 16 columns, 4096 rows, 128 warnings and 256 targets per result. New operation must respect these limits and continue reading old reports unchanged.

## 2. Scope and compatibility

Add `parametric-singularities`, not a silent semantic change to `parametric-self-crossings`. Old operation, version, result rows, tolerances, IDs, warnings, and scope remain unchanged. Shared implementation may evolve only after parity tests. New operation classifies:

1. transverse double points (regular disjoint parameter branches);
2. tangential double points: even-order touching or odd-order tangential crossing; contact order only if supported;
3. ordinary cusps (2,3 jets), with higher-order cusp candidates first and a separately qualified symbolic higher-order classifier later;
4. stationary parameter values, regular image / possible reparameterization when evidenced, stationary reversal, ambiguous flat or nonsmooth behavior;
5. possible retraced intervals, same/opposite traversal orientation; no isolated-point inflation;
6. mixed regular/singular branch meetings, multi-visit points, endpoint contacts, unresolved candidates; closure seam distinct from isolated self-intersection.

V1 supports a single authored planar parametric object on an effective finite interval. No symbolic completeness claim for arbitrary expressions, automatic closed-face decomposition, geometric union area, singularity classification of surfaces, or cross-object intersections. Not a replacement for existing polar, explicit or 3D operations. Preserve domain semantics including open endpoints, holes, poles and piecewise/nonsmooth branches. A zero-speed parameter is a property of the parameterization; it is not automatically a singular geometric image.

## 3. Exact mathematics

Let r(t) = (x(t), y(t)). For distinct admissible parameters s < t, F(s,t)=r(s)-r(t), J=[r'(s), -r'(t)]. If both speeds are nonzero and det J ≠ 0, this is a transverse pair with locally isolated solution by the inverse function theorem. Use D=|det(r'(s),r'(t))|/(|r'(s)||r'(t)|) and unsigned tangent-line angle atan2(|det|, |dot|); two antiparallel velocities still represent the same tangent line.

At a regular tangency use a unit common tangent e and normal n. Locally each branch can be represented over common tangent coordinate u=e·(r-p), with w_i(u)=n·(r-p). The inverse parameter relation exists when e·r' is nonzero on each local branch. Let g(u)=w_1(u)-w_2(u). Contact at u=0 means g(0)=g'(0)=0. The first nonzero coefficient at order k≥2 gives even k (same sign on both sides: touch) or odd k (opposite sign: tangential crossing). This classification needs both sides within the admissible domain. In a common orientation w_i''(0)=n·r''/(e·r')² when e is exactly the tangent. Hence unequal normal second derivatives imply quadratic contact *conditional on established contact*. Curvature signed by increasing authored t can agree even when common-oriented graph curvatures differ. A vanishing second-order difference alone does not establish order 3 or retracing.

At a single t0, r'(t0)=0 is stationary. For an ordinary cusp require r''≠0 and det(r'',r''')≠0. Expansion r(t0+h)=p+(1/2)r''h²+(1/6)r'''h³+O(h⁴); tangent projection has the same direction from p on both sides, normal separation has cubic leading order. A limiting unoriented tangent can be reported from r''; do NOT evaluate curvature or normal using the regular zero-speed formula. Where later jets are supported, let m be the first nonzero jet order, n the first independent normal order. Even m with odd n (e.g. 2,5) supports a higher-order cusp in the stated monomial/analytic fixtures; arbitrary higher-order analytic germs require more than parities alone (remove tangential powers, distinguish multiple covering and analyze normalized branches). Odd m may geometrically pass through the point; regular image needs evidence from a local graph/reparameterization, not parity alone. All-zero estimated jets leave degeneracy unresolved. Nonsmooth corners are not ordinary analytic cusps.

Retracing is a non-isolated equality relation: r(s)=r(phi(s)) for an interval and locally monotonic map phi. phi'>0 is same traversal direction, phi'<0 opposite. Finite aligned samples do not certify interval identity; exact or certified evidence may do so only for a restricted supported representation.

## 4. Analytical reference fixtures (22 fixtures, derived from scratch)

All coordinates below are authored, not rendered pixel coordinates. Fixtures should store expression strings, domain inclusion flags, expected parameters or spans, point, class, derivative/contact order evidence, permitted unresolved states and reference tolerances. The equalities in this section are exact mathematical reference values, not observations from an implemented scan.

### F01 — Existing transverse nodal cubic

r(t)=(t²−1, t(t²−1)), t∈[-2,2]. Equal x implies s=±t. For s=-t≠t, equality in y requires t(t²−1)=0, thus {-1,1}. p=(0,0). v(-1)=(-2,2), v(1)=(2,2); determinant -8, D=1. One crossing. Restrict to [0,2]: no distinct pair. Existing behavior and exact report row shape must remain.

### F02 — Off-grid translated crossing

u=t−a, a=.137; r=(u²−1,u(u²−1)), t∈[-2,2]. Substitution into F01 yields a−1 and a+1, p=0, D=1. Seed grid phase must not change classification. Tests repeat a=.173 and negative shifts.

### F03 — Ordinary quadratic tangency (existing unresolved fixture)

r(t)=(t²−1,t(t²−1)²), t∈[-2,2]. Equal x=u again forces s=-t; equal y with t≠0 forces u=0. Only pair (-1,1), p=0; velocities (-2,0),(2,0). Branch graphs w±(u)=±sqrt(1+u)u², gap g=2sqrt(1+u)u²=2u²+u³+O(u⁴), g''(0)=4. Even second-order touch. Old operation MUST return no transverse rows and an unresolved diagnostic; new operation should report a tangential-touch, order 2, with numerical evidence or restricted exact validation.

### F04 — Third-order tangential crossing

r=(t²−1,t(t²−1)³), domain [-2,2]. Same equality argument gives unique pair (-1,1), same tangent velocities. g(u)=2sqrt(1+u)u³=2u³+u⁴+O(u⁵); yes, the branches cross with a common tangent, order 3. Do not mark transverse. Require signed gap evidence across scales, third-order analytic/jet evidence or keep higher order unresolved; target after higher-order milestone.

### F05 — Fourth-order osculating contact

r=(t²−1,t(t²−1)⁴), [-2,2]. Only pair (-1,1); gap 2sqrt(1+u)u⁴, first nonzero gap derivative order 4 is 48. Both g'' and g''' vanish. No transverse row and no retrace claim; order 4 if supported, otherwise higher-order candidate. Test an off-grid shift of F03–F05.

### F06 — Ordinary semicubical cusp

r=(t²,t³), [-1,1]. v=(2t,3t²), zero only at 0; a=(2,0), b=(0,6), det=12. Equal x forces s=-t and equal y then forces t=0, so no distinct pair. p=0, cusp, limiting tangent y=0, regular curvature unavailable at 0; for t≠0, signed curvature 6t²/(4t²+9t⁴)^(3/2), diverging as 3/(4|t|). The single parameter must not be duplicated as a double point.

### F07 — Off-grid transformed cusp

u=t−.137; r=(2+3u², -1+5u³), [-1,1]. v=0 at .137, p=(2,-1), a=(6,0), b=(0,30), det=180. Equal x/y again implies same parameter. Require translation, scale and seed-phase invariance where precision allows.

### F08 — Higher-order cusp

r=(t²,t⁵), [-1,1]. v=(2t,5t⁴), zero only at 0; r''=(2,0), r'''=0, r^(5)=(0,120), independent determinant 240. The gap between normal values at x=u>0 is 2u^(5/2). No distinct self-pair. Ordinary cusp test must fail; later classifier recognizes monomial (2,5) cusp with supported jets; otherwise stationary/higher-order candidate.

### F09 — Smooth image with stationary parameterization

r=(t³,t⁶), [-1,1]. v=(3t²,6t⁵), zero at 0; t↦t³ is bijective, image y=x²; regular parabola parameter u=x has derivative (1,2u). Do not label cusp or retrace. Native result may be stationary with regular-image evidence (from local symbolic graph or verified branch test). No ordinary differential curvature at t=0 from 0/0.

### F10 — Stationary reversal and exact retraced line

r=(t²,0), [-1,1]. v=(2t,0) vanishes at 0; r(-t)=r(t) for 0<t≤1, phi(t)=-t, phi'=-1. Same arc [0,1] on x-axis traced twice in opposite directions, with stationary reversal at 0; not an ordinary cusp. Signed area of whole closed traversal =0; length=2. Return an interval relation, not a continuum of crossing rows.

### F11 — Curved retracing

r=(t²,t⁴), [-1,1]. y=x² and r(-t)=r(t); opposite orientation, stationary reversal at origin. Signed area integrand 1/2(x y'−y x')=t⁵, integral over symmetric interval=0; length positive. An overlap is geometric, not just collinear chords; no double points. Restricted exact equality or numerical retrace candidate with observed spans.

### F12 — Cycloid cusp with transcendental coordinates

r=(t−sin t,1−cos t), [-π,π]. v=(1−cos t,sin t)=0 only at 0 on this interval. r''(0)=(0,1), r'''(0)=(1,0), det=-1. x(t) strictly increasing (its derivative nonnegative and not identically zero on any interval), so no distinct equal points. p=0, vertical limiting tangent x=0, ordinary cusp. Good test of trigonometric differentiation and derivative budgets.

### F13 — One circle, closure seam only

r=(cos t,sin t), [0,2π]. Equality iff t−s∈2πZ; only endpoints match, and all speeds=1. Do not report a double point. Record endpoint seam separately; signed area π. An interval missing either endpoint is not a closed authored traversal.

### F14 — Two traversals of a circle

Same expression on [0,4π]. r(t+2π)=r(t) for t∈[0,2π]; phi'=1. Same-oriented repeated traversal. Return retrace evidence, not 64 isolated tangencies. Signed traversal area 2π, length 4π, union disk area π is a different quantity. The first-to-last closure is a seam but interior/endpoint visits also constitute the interval relation.

### F15 — Near-miss / bifurcation family

rδ=(t²−1, t((t²−1)²+δ)), t∈[-2,2]. Off-diagonal equality requires u²+δ=0 where u=t²−1. For δ>0 no distinct equal points; δ=0 F03; for -1<δ<0, u=±sqrt(-δ), pairs ±sqrt(1+u), coordinates (u,0). At each pair y'=4t²u, x'=2t, so determinant for s=-t and t is -16t³u ≠0. D decreases as δ→0. Test ±1e-2, ±1e-6 and ±1e-12 using suitable tolerances. A gap clearly exceeding the numerical error/tolerance is separated; an indistinguishable tiny positive gap must be unresolved, never an exact asserted touch. Very small negative δ may be unresolved under existing angle or budget thresholds; do not combine two true pairs into one without evidence. A symbolic polynomial check may distinguish these cases exactly when decimal parameters are interpreted according to declared semantics.

### F16 — Three visits at one point

r(t)=(f(t), t f(t)), f=t(t²−1), [-2,2]. Equality with f≠0 implies s=t by y/x. At f=0, parameters -1,0,1 all map to origin. v(-1)=(2,-2), v(0)=(-1,0), v(1)=(2,2), each pair nonparallel. Three distinct pairs, one 3-visit cluster, not a single ordinary node. No stationary parameter because simultaneous v=0 would require f=f'=0, impossible for simple roots. Cluster by parameter pair first; spatial grouping must not erase branches.

### F17 — Mixed cusp and regular branch

r=(t²(t−1),t³(t−1)), [-.5,1.5]. If x≠0, y/x=t, so equal positions imply same parameter. x=0 at t=0,1; both map to origin. At 0, v=0, r''=(-2,0), r'''=(6,-6), det=12; at 1, v=(1,1), regular. Report an ordinary cusp at t=0 and mixed branch meeting (0,1), never fabricate a normalized crossing angle with speed zero.

### Additional mandatory negative and integration fixtures

- F18: r=(t,t³) on [-1,1]. v=(1,3t²) never zero; no distinct equal points. An inflection is not a cusp.
- F19: r=(t²−1,t(t²−1)²+0/(t−1)) on [-2,2]. t=1 is excluded even if simplification would erase its denominator. No contact at (-1,1); retain `possible-domain-boundary`. Repeat with u=t−.137 and hole at 1.137.
- F20: r=(t,abs(t)) on [-1,1]. Corner is not an ordinary cusp; derivative may be unavailable at 0. No stationary claim based on a central difference erasing the corner. r=(0,0) is a constant path, not infinitely many isolated singularities.
- F21: r=(sin t,sin(2t)), [0,2π]. Equality for distinct visits is at the origin t=0,π,2π: since sin s=sin t, alternative is s+t=π modulo 2π; equality in sin 2t then requires sin 2t=0, giving origin or identical extremal parameter. 0 and 2π are the same traversal seam. Retain origin cluster with three parameter visits / two effective regular branches; closure pair itself excluded. Half integrand = -sin³t, lobe areas -4/3 and +4/3, total 0. Do not report geometric union area as 0.
- F22: endpoint cusp (t²,t³), [0,1] and (0,1]. First variant has one-sided stationary endpoint, no two-sided ordinary cusp assertion; second excludes it. Quadratic contact clipped so either branch lacks one common projection side should be endpoint-contact, not fully classified touch/cross by parity.

## 5. Numerical algorithm, including uncertainty

### 5.1 Source and scale

Validate object, expressions, finite interval and domain inclusions (actual effective endpoint flags), finite tolerances, bounded integer work caps. Retain provenance from `ScientificSourceGeneration`. Normalize t to q=(t-a)/(b-a), coordinates by a finite source-derived isotropic scale L and translation (never display bounds); derivatives of normalized coordinates w.r.t. q scale as (b-a)^k/L. Respect raw Euclidean coordinate residual units, report raw and dimensionless residual, speed estimates and explicit thresholds. Detect degenerate scale, extreme coordinates/cancellation and a precision floor using machine epsilon and actual coordinate evaluation magnitude; do not silently widen requested tolerance. For very large authored parameters, use representable minimum separation. Scale changes and coordinate perturbations can legitimately affect numerical confidence. Preserve relative weights between x and y; unequal axis units remain a documented coordinate convention. Domain boundaries can be screened by existing interval helper; unsupported bounds never supply proof of exclusion. Preserve source-domain guards even after symbolic simplification.

### 5.2 Bounded evaluation and candidate discovery

- Keep old crossing operation unchanged. Initially reuse its successful outputs as transverse seeds only if total shared budget is met; prefer new common sampling internals after exact legacy parity. Do not simply run two full independent scans and exceed the user budget.
- Build cached source samples and adaptive cells with curvature/deviation hints, multiple seed phases and near-contact AABBs (expanded by observed chord deviation and precision margin; heuristic unless mathematically enclosed). Pair only distinct cells, except subdivided adjacent cells with distinct parameter interiors; avoid the trivial s=t diagonal while not discarding valid near-diagonal cusps or small loops. Closure-seam policy follows authored endpoint flags, not proximity alone. Split gaps; never join across invalid cells.
- Candidate pairs from intersecting chords, near parallel chord pairs, segment closest approach, derivative direction agreement, and unresolved prior seeds. Use spatial index/sweep with bounded pair cap, deterministic stable order. AABB-only exclusion must disclose heuristic coverage. Near-contact screening must not require intersecting chords. Refine both branches at original source coordinates.
- Independently discover stationary candidates using speed² local minima, derivative zeros/sign structure, intervals for supported analytic expressions, and adaptive multiscale checks. Do NOT depend on sign change of speed² (nonnegative), or on sign changes in both components (e.g. derivative of t³). Constant or nearly constant cells become degenerate-region diagnostics, not thousands of roots.

### 5.3 Branch-pair refinement and tangency

For J well-conditioned use existing-style safeguarded Newton steps solving F=0. Normalize and estimate singular values or use robust 2×2 SVD. Retain per-branch bounds, condition estimate (null if unavailable), residual, step count and convergence evidence. For rank deficiency, minimize 1/2 ||F||² using trust region/damped least squares, bounded steps, multiple seeds and stationarity checks; minimum alone is not contact. In tangent-aligned coordinates invert each branch's tangent projection over nonzero-speed local subintervals (bracketed solve), then analyze common-coordinate gap g(u). Search g=0 (sign changes) AND g'=0 or |g| minima (even contact) with bounded bracketing/subdivision. Refine contact point with both gap and derivative evidence; exact tangent can be inferred only conditionally on equality and derivative evidence. For order 2 compare common-oriented second derivatives, cross-check gap at multiple physical scales. For odd order 3 / higher use jet-supported gap coefficients or stable sign/power evidence; do not infer order from one finite difference. Shrink the common interval and estimate error from projection inversion, coordinate uncertainty and derivative estimates. If local branch projection loses monotonicity, split or mark unresolved.

Candidate promotion requirements: distinct admissible parameters, finite evaluated points, raw residual ≤ requested tolerance and a stricter, scale-aware internal refinement goal, independent local rechecks, derivative evidence separating regular from stationary and tangent from transverse when feasible. If residual is within tolerance but error intervals/scale checks cannot distinguish nonzero gap, mark unresolved rather than claiming exact equality. Numerical tangency evidence is not proof: report `numerically-supported` with the residual, angle interval/estimate and gap behavior; reserve `analytically-verified` for a checked restricted proof mechanism. A positive minimum gap above conservative measured uncertainty and requested tolerance can be rejected locally as separated; no global exclusion follows. Angle threshold bands must incorporate derivative errors; cases crossing the decision boundary are unresolved, not forced into one class.

### 5.4 Jet service and stationary refinement

New pure bounded source jet service: evaluate compiled authored ASTs with symbolic rules where supported (reuse 1st/2nd derivative primitives; iterated first derivative with AST node/degree cap for order 3–5, or validated native AD jets). Current public derivative API supports 1 or 2 only. Optional MK-C05 integration: use a properly qualified higher-order jet adapter; dual numbers alone do not provide order 3–5. Fallback finite differences use domain-aware stencils, multiple step sizes, reliability/error estimates and error propagation; unreliable derivatives return null. Do not treat approximation error as certified bound. Preserve exact domain guards; distinguish at least unavailable, nonsmooth, and finite. Check smoothness in neighborhood, not only a symbolic derivative at the candidate. Charge every underlying raw coordinate or derivative AST evaluation and bound AST operations/checkpoint cancellation. Use normalized jet components, thresholds and propagated errors; limit higher-order work to relevant candidates.

Stationary refinement minimizes speed² with bracketed one-dimensional methods and derivative-root checks. Since a tiny speed may be regular, require credible shared zero of components and local neighborhood evidence. Distinguish ordinary cusp using reliable r'' and determinant(r'',r'''); classify stationary regular-image/reversal only with additional evidence. If endpoint is included use one-sided diagnostic; do not infer two-sided cusp. Return limiting tangent separately from ordinary tangent, with method and uncertainty. If a distinct regular branch meets cusp, retain separate events and cross-reference cluster rather than dividing by zero.

### 5.5 Retracing, clustering, limits

For near-parallel low-gap samples across nontrivial common projection intervals, align branches by local inverse projection or monotone parameter continuation. Require several separated samples and nested nonuniform checks, orientation agreement, measured extent and max residual; report suspected span matches. Merge contiguous compatible spans; stop point enumeration on overlap candidates, but preserve possible contacts at span boundaries. If exact identity is proved by supported factorization/symmetry (e.g. even polynomials), record the proof, domain relation and nonconstant covered arc; no general proof from finite matches. Constant paths get a degenerate-region record. Cluster by ordered parameter pair using refinement intervals/uncertainty, then spatial cluster with parameter membership: do not merge neighboring distinct roots solely on x,y distance. Cross-type records refer to source identity and cluster IDs.

Proposed v1 ceilings: report legacy-style input maxEvaluations=32..12000 (define as *raw coordinate/derivative expression evaluations* for new op; UI explains changed meaning); additionally pairChecks ≤128000, maxDepth ≤12, maxRefinementSteps ≤64 per candidate, maxResults ≤64 across event types, maxJetOrder ≤3 initial (5 later), AST complexity limit and host killable worker/cancellation. Choose deterministic fair budget slices for sampling, branch and stationary refinement, with unused budget transferable. A cap, cancellation, domain gap, insufficient coverage or unresolved candidate marks scan incomplete; retained results remain individually assessed. `complete` means finite policy ran without known unresolved work, not the curve is free of singularities. For no rows: “No singularity candidates detected within the stated scan limits.” Record bounded coverage statistics, seed phases, tolerances, derivative methods, precision floor, work-limit cause, algorithm version, source hash and interval flags. Use no NaN/Infinity in serialized fields. Limit per-event diagnostics and keep bounded envelope size below Project/report limits; truncate with transparent counts and incomplete status.

## 6. Proposed native interfaces

All names below except cited existing APIs are proposed. Use discriminated unions to prevent point/segment and one/two-parameter ambiguity. Public v1 result schema and method version are separate from document/report format.

```ts
export type Interval = Readonly<{min: number; max: number;
  includeMin: boolean; includeMax: boolean}>;
export type Point = Readonly<{x: number; y: number}>;
export type EvidenceLevel = 'numerically-supported' | 'candidate' |
  'analytically-verified' | 'unresolved';
export type JetOrder = 0 | 1 | 2 | 3 | 4 | 5;
export type Jet = { order: JetOrder; value: Point | null;
  method: 'symbolic-rules' | 'native-ad-jet' | 'finite-difference' | 'unavailable';
  estimatedError: number | null; step: number | null; reliable: boolean };
export type ParameterEstimate = { t: number; searchInterval: Interval;
  estimatedError: number | null; speed: number | null };
export type ClassEvidence = { level: EvidenceLevel; residual: number | null;
  normalizedResidual: number | null; tangentSine: number | null;
  angleRadians: number | null; conditionEstimate: number | null;
  contactOrder: number | null; gapCoefficients: readonly number[];
  diagnostics: readonly string[]; derivativeMethods: readonly Jet['method'][] };
export type EventBase = { id: string; clusterId: string | null;
  evidence: ClassEvidence };
export type SingularityEvent =
  | (EventBase & {kind: 'transverse' | 'tangential-touch' |
      'tangential-cross' | 'tangential-undetermined' | 'mixed-branch-meeting' |
      'endpoint-contact'; point: Point; parameters: readonly [ParameterEstimate, ParameterEstimate]})
  | (EventBase & {kind: 'ordinary-cusp' | 'higher-cusp' | 'stationary' |
      'stationary-regular-image' | 'stationary-reversal'; point: Point;
      parameter: ParameterEstimate; limitingTangent: Point | null; jets: readonly Jet[]})
  | (EventBase & {kind: 'retraced-segment'; intervals: readonly [Interval, Interval];
      orientation: 'same' | 'opposite' | 'unknown'; observedExtent: number | null})
  | (EventBase & {kind: 'unresolved' | 'degenerate-region'; interval: Interval;
      otherInterval?: Interval; point: Point | null});
export type SingularityOptions = { document: Graph2DDocument; objectId: string;
  interval: Interval; tolerance: number; maxEvaluations: number;
  maxJetOrder?: 3 | 5; parameterTolerance?: number;
  // optional runtime cooperative cancellation, not serialized or hashed as a function
  signal?: AbortSignal };
export type ParametricSingularityResult = {resultId: string; method: string;
  status: 'complete' | 'incomplete' | 'unsupported'; interval: Interval;
  events: readonly SingularityEvent[];
  work: {rawEvaluations: number; pairChecks: number; sampledCells: number;
    unresolvedCells: number; skippedPairs: number; stoppedBy: string | null};
  publication: AnalysisResultEnvelope };
export function analyzeGraph2DParametricSingularities(
  options: SingularityOptions): ParametricSingularityResult;
```

Internals: `createParametricJetPlan`, `createBoundedCurveEvaluator`, `findParametricStationaryCandidates`, `findParametricPairCandidates`, `refineRegularPair`, `refineTangentContact`, `classifyStationaryJet`, `traceRetraceCandidate`, `clusterSingularityEvents`. Use deterministic normalized help, no view-state dependency; stable ID hashes include source identity, operation, validated options, algorithm version, not elapsed time or signal. Search intervals are *not* certified parameter enclosures. Evidence confidence is categorical, never invented probabilities. Angle and contact order null when unavailable; `analytically-verified` disabled unless proof checks actually exist. Include explicit reasons for unsupported inputs and limits. Retain old APIs and old analysis operation version 1.

## 7. Graph Report and user interaction

New checkbox in Graph Report → Analysis → Operations: **Parametric singularities** (parametric only). Existing Parametric self-crossings stays available. Settings: effective t range, coordinate residual tolerance, total work budget; advanced optional derivative order/parameter tolerance only after validation support. Display concise warning “Finite numerical search — candidate detection is not a proof of absence.” Use authored-coordinate geometry independently of viewport, log axis, zoom, style and hidden display state.

Evidence table: Type | t₁ / from | t₂ / to | x | y | Residual | Angle | Order | Evidence. For interval overlaps, render pair of intervals in evidence detail, not misleading point row; null in inapplicable point/angle cells. Use separate detail pane or compact typed summary with branch speeds, jet evidence, parameter search intervals, normal gap samples, convergence and reasons. Table/provenance/CSV/PDF must represent unresolved candidates honestly, with units and source/algorithm metadata. Keep within existing 16-column/384 KiB validator, preserve old v1 parsing and old self-crossing exports. If optional settings are extended, validate and preserve absent fields in historical records. Source edit invalidates live overlay and flags stale result; view change does not. Save to Project and cold reopen preserves full bounded evidence; saved historical results are not silently reclassified. Display algorithm version mismatch as rerun required. Basic point and interval Locate use existing `GraphReportTarget`; branch-specific parameter navigation can read typed evidence or add a separately validated optional target field if necessary, never change the meaning of current targets.

On plot: transverse = intersecting strokes + point; touch = amber outlined marker and common-tangent line; cusp = diamond with limiting tangent (explicitly different from regular tangent); stationary = hollow marker; retraced = paired highlighted intervals / direction arrows; unresolved = dashed outline. Accessible text and symbol differentiate status, not color alone. On selecting multi-visit row, provide explicit branch t values and local probe per parameter; no parameter inferred from pixel coordinate. No fabricated normal at cusp. A tiny classification demo gallery uses original F01/F03/F04/F06/F09/F10/F12 expressions and click-to-author, with expected and computed evidence compared.

Register in `graph2dPlatformFunctions.ts`, `renderer/src/components/moduleWorkspaceFeatures.ts`, `packages/core/src/index.ts`; wire `graph2dReportAnalysis.ts`, `graph2dReportWorkspace.ts`, `renderer/src/graph2d/Graph2DReport.tsx`, publication/table/worker routing as needed. Ensure compatibility checks and scene-scope operation selection do not apply the new op to explicit, implicit, polar, data or ODE objects. No required Wolfram/Sage backend.

## 8. Differential geometry and area integration

**Differential geometry:** existing regular result formula κ=det(r',r'')/||r'||³ applies only when speed nonzero. Add linked local singularity evidence for a selected t0 (new jet analyzer with bounded budget), limiting tangent and one-sided behavior. Keep legacy speed/tangent/curvature unavailable fields at singular probes unchanged; optionally expose independently established local jet diagnostics. At regular tangency compare both normal graph derivatives using a common tangent orientation, not only existing signed curvature. A mixed cusp/regular event shows two branch probes.

**Signed area:** for a detected pair s<t with closure residual within the existing closure tolerance and no suspect discontinuity in [s,t], propose `Compute signed loop area on [s,t]` using the existing signed-area kernel; reject open or unsupported intervals, no artificial closing segment. Require user selection, separate work budget, result provenance and numerical closure/error. A detected crossing does not guarantee simple loop, positive area or no internal crossings. For overlapping/repeated traversals report algebraic oriented integral and length, not union/face area. Keep original whole-interval result untouched. Later loop graph: ordered parameter visits as edges, clusters as nodes, seam equivalence, topology uncertainty; only qualified isolated/supported cycles are offered, and face decomposition remains separate.

Exact integration tests:
- F01 on [-1,1]: x y'−y x'=(t²−1)². A=1/2 ∫ (t⁴−2t²+1)dt=8/15. Whole [-2,2] is open and must not yield full loop area.
- F03 on [-1,1]: x y'−y x'=(t²−1)²(3t²−1). A=3/7−7/5+5/3−1=−32/105. Tangential closure allowed if numerical closure passes, not proof simple.
- F10/F11: opposite traversal cancels signed area but not length. F13/F14: π and 2π respectively for single/double authored traversal (not disk union). F21: opposite signed lobes (−4/3,+4/3), net zero; no false zero geometric union.

## 9. Individual implementation commits and acceptance criteria

Proposed branch `feature/graph2d-parametric-singularities` based on current main, recheck branch HEAD before implementation. Each commit should include its own tests and remain buildable. Commit names are proposals, **not Git SHAs**. Prefix `PS` = parametric singularities. Do not mix unrelated MK changes into this branch.

| Commit | Proposed change | Required acceptance before next commit |
|---|---|---|
| PS-01 `docs(graph): define parametric singularity contract and reference fixtures` | This specification; native fixture manifest with expressions, domains, expected classifications, parameters, residual targets and mathematical derivations. Add a baseline legacy snapshot (old rows, statuses, IDs excluding elapsed time). | F01/F02/F03/F10 and original current self-crossing tests still pass. Baseline E2E and CI commands recorded with commit and environment; no algorithm changes. |
| PS-02 `feat(core): add bounded parametric jet evaluator` | New `graph2dParametricJets.ts`; shared cache and raw evaluation accounting, source-domain checks, symbolic 1–3 jets with guarded AST size; finite difference fallback has error estimates, handles cancellation and invalid domain. Document current MK-C05 capability differences. | F01 derivatives at ±1; F03 v and common normal second derivatives; F06/F07 third derivatives; F12 trig jet, F19 hole, F20 nonsmooth corner. Null for unreliable jets, finite-only serialization; budget counts all probes. Old differential results unchanged. |
| PS-03 `feat(core): discover stationary parameters and ordinary cusps` | `graph2dParametricStationary.ts`; speed² candidate search and bounded refinement including off-grid flat zero minima, local cusp jet test, stationary/extremal/constant diagnostics and endpoint policy. | F06/F07/F12 ordinary cusps at correct parameters; F09 not cusp, F08 not ordinary cusp, F10 reversal candidate, F18 regular, F20 constant/corner, F22 endpoint handling. Budget exhaustion incomplete. |
| PS-04 `feat(core): discover near-contact branch pairs` | `graph2dParametricBranchCandidates.ts`; source-scaled AABB expansion and closest-chord seeds, adaptive phase shifts, diagonal/seam exclusions, domain gap handling and shared budget. Legacy crossing code untouched. | Includes F03 shifted tangent with no polygonal chord intersection as potential seed; F01/F02 recognized; F13 seam excluded; F19 missing value excluded; large budget cap and fair split; no sampling-as-proof labels. |
| PS-05 `feat(core): refine and classify regular tangencies` | `graph2dParametricTangencies.ts`; damped distance solve, common tangent-coordinate inversion, normal gap minima and signs, stable order-2 classifier, angular uncertainty and local residual verification; integrate transverse evidence. | F03 order-2 touch at (-1,1); shifted F03, residual and angle consistency across phases; F15 positive near-miss never promoted solely on residual; δ<0 resolvable case gives two crossings. F04/F05 not forced into quadratic or transverse; uncertain angle near threshold unresolved. |
| PS-06 `feat(core): recognize supported higher-order contact and cusps` | Bounded order-4/5 symbolic/native jet plans, contact order verification using common-coordinate derivatives, restrict higher-cusp acceptance to qualified representation/branch evidence; retain unresolved fallback for unsupported/high-order germs. | F04 order-3 tangential crossing, F05 order-4 touch, F08 order-(2,5) cusp; F09 not cusp; case where higher derivative becomes noisy remains candidate; complexity/precision guard tested. |
| PS-07 `feat(core): track retraced intervals and multibranch meetings` | `graph2dParametricRetracing.ts`; aligned branch spans, same/opposite orientation, restricted exact symmetry checks where implemented, cluster pair/visit records, no duplicate seam crossing; mixed stationary/regular handling. | F10/F11 opposite span, F14 same orientation, F13 none, F16 three pairs/one cluster, F17 cusp plus mixed meeting. No unbounded point explosion; finite matches labeled candidate, proof claim requires checked identity. |
| PS-08 `feat(core): publish parametric singularity analysis envelope` | `graph2dParametricSingularities.ts`; orchestration, typed events, work counters, deterministic IDs, source hash, options, precision, gap/jet evidence, incompleteness and diagnostics; export in index. | Apply all supported fixture expectations at public entry. Old operation byte-stable for substantive fields. Budget/cancellation/no NaN, domain boundaries, deterministic sort, no unsupported proof claims. |
| PS-09 `feat(graph-report): expose parametric singularities operation` | Operation dispatch/settings validation, table/evidence mapping, compatibility, worker path, registry/inventory, version warnings, report serialization. Maintain `math3d.graph-report.v1`. | Graph Report outputs normalized publication and all shown values, preserves old saved reports. Unsupported object/type handled; source currency independent of display. Size, column/row and target caps respected. |
| PS-10 `feat(graph): locate singularity branches and limiting tangents` | UI row selection, per-branch t probe, symbols, common and limiting tangent overlay, retrace ranges and directions, unresolved styling, accessible legends/labels, optional reference gallery. Integrate with local differential using separate evidence, not fake speed/curvature. | Locate relevant event on graph at zoom/log scales; curve edits invalidate overlays; a saved result is historical only; F06 cusp limiting line and unavailable regular curvature; F03 branch probes ±1. Hidden object overlay suppressed. |
| PS-11 `feat(graph-report): connect singularities to signed loop area` | Explicit user action on suitable pair, closure validation, reuse signed-area v2 and arc-length operations, link parent event and source provenance, distinguish signed integral from area of faces. | F01 8/15, F03 −32/105, F10/F11 zero with positive length, F14 2π, F21 lobe ±4/3; invalid, open or stale intervals blocked or unresolved; no closing chord. |
| PS-12 `test(graph): qualify singularity evidence and saved reports` | End-to-end desktop and relevant web/workers, export CSV/PDF, project save and cold reopen, stale-source and algorithm-version warning, deterministic no-view dependency, bounded stress and near-miss suite. Publish screenshots/test logs, CI SHA and limits. | All previous regression tests, new native and UI tests, release-supported CI; repeatable evidence for all classes, explicit remaining uncertainty. Promote only qualified classes. |

### Recommended sequence and releases

- **PS-01–PS-05 (MVP):** ordinary cusps and quadratic tangencies; transverse compatibility; high-order/overlap labeled unresolved. No public new operation until PS-08/PS-09 are ready (or split PS-08/09 into a minimal MVP first). This meets the immediate user-facing feature without claiming high-order coverage.
- **PS-06–PS-08 (scientific expansion):** higher-order supported contacts/cusps, retrace and multi-visit evidence; typed native public contract.
- **PS-09–PS-12 (product integration/qualification):** complete Graph Report, saved data, local geometry, signed area, acceptance and evidence.
- If faster delivery matters: implement minimal PS-08/09 after PS-05, then PS-06/07 as incremental algorithm versions; keep persisted historical evidence intact and version warning. Future optional exact isolation / interval certification only after explicit supported-expression proof rules.

## 10. Regression matrix and measurable gates

Default high-budget standard fixtures: tolerance 1e-6 in raw graph coordinates, use up to 12000 raw evaluation units under the new budget policy, deterministic fixed seeds. Propose |t−t_ref|≤1e-5 for standard isolated well-conditioned numerical fixtures, point distance ≤1e-6 and residual ≤1e-6; higher-order contact is ill-conditioned, use documented class-specific parameter accuracy (initial 1e-4 for order 2, 1e-3 for higher order) plus independent gap/order evidence, or explicit unresolved. Do not lower existing crossing accuracy. For F01/F02 legacy tests retain original 7-decimal checks. Tolerances are acceptance proposals to validate on hardware; do not broaden them silently merely to pass. Analytic checks use exact symbolic fixtures where supported. Verify scaled/translated and shifted references with tolerance adjusted to meaningful physical scale; extreme scale with loss of representable precision must yield uncertainty, not an asserted class.

| Gate | Fixture(s) | Expected |
|---|---|---|
| R01 Legacy parity | F01/F02/F03/F10/F13/F19 | Original crossing rows, warning/diagnostics and source IDs unchanged; zoom invariance and saved reopen unchanged. |
| R02 Basic nodal pair | F01/F02 | Exactly one transverse pair in full interval; no candidate outside restricted domain; D≈1 for untransformed example. |
| R03 Touch | F03 and shifted F03 | One order-2 contact, both regular, t₁≈-1 and t₂≈1, p≈0, small residual and common normal gap even. |
| R04 Higher contact | F04/F05 | Distinguish order 3 vs 4 after PS-06; unresolved earlier; never transverse merely because sampled secants cross. |
| R05 Ordinary cusp | F06/F07/F12 | One event each with single t, reliable jets, nonzero determinant, limiting tangent, no division by speed zero. |
| R06 Degeneracy | F08/F09/F10/F18/F20/F22 | Distinct outcomes, no false cusp; order 2,5 only supported after PS-06; endpoint and non-smooth cases explicit. |
| R07 Near miss | F15 | For δ=0 contact; positive wide gap no asserted contact; tiny positive may be unresolved; resolvable δ<0 has two distinct true pairs. Test many grid phases. |
| R08 Retracing | F10/F11/F13/F14 | Opposite/same orientation correctly distinguished; repeated circle not a pile of isolated events; seam alone excluded. |
| R09 Multiple branches | F16/F17/F21 | Three independent ordered pairs at triple point, separate cusp and mixed event, seam equivalence without erasing valid origin visits. |
| R10 Domain | F19/F20/F22 | No hole bridging, no open endpoint event, no invalid derivative claims. |
| R11 Numerical conditioning | apply large/small coordinate scales and t offsets; anisotropic linear transform, parameter reversal | Stable class when resolvable; residual in raw units; signed orientation adjusted; ambiguity diagnosed when precision/angle insufficient. |
| R12 Budget | 32, 40, 96, 512, 12000 eval limits; dense oscillatory curve; overlarge AST; cancellation | Counters never exceed configured limits, deterministic bounds, incomplete on known skipped/refinement work, no unbounded memory or false completeness. |
| R13 Identity | same source, pan/zoom, log axis, change style / variable value / source expression | No dependence on viewport; source edits/variables trigger new provenance; deterministic event ordering and result IDs excluding elapsed runtime. |
| R14 Persistence | new + historic graph-report.v1 fixtures, save/cold reopen, CSV, PDF, algorithm mismatch | Parser accepts valid historic reports; verifies bounded full evidence and stable identifiers. Exports label candidate vs supported and do not silently rewrite values. |
| R15 Integration | F01/F03/F10/F11/F13/F14/F21 | Signed area benchmarks within quadrature tolerance plus numeric closure allowance; no union-area claims, no fabricated chord; differential singular values not misrepresented. |

Additional adversarial cases: grid-aligned and off-grid contacts; narrow loops; small parameter separation above representable resolution; nearly regular zero speed vs true stationarity; tiny coordinate amplitude; large translation causing subtractive cancellation; piecewise/abs derivative discontinuity; undefined values inside apparent chord; high-frequency repeated passes; open boundary and clipped interval; triple visits; tangent curves with same and opposite velocities. Test no-result messages always retain finite-search disclaimer. For a finite budget, detection rate is an empirical result, not an exhaustive theorem. Run unit/typecheck and existing Playwright harness from repository's actual scripts, then supported CI. Record test commands and outcome rather than assuming package script names.

## 11. Proposed diagnostic codes and release evidence

`candidate-near-miss`, `tangency-gap-unresolved`, `crossing-angle-uncertain`, `zero-speed-uncertain`, `stationary-jet-unresolved`, `higher-order-unresolved`, `nonsmooth-neighborhood`, `one-sided-endpoint`, `mixed-branch-meeting`, `possible-retracing`, `degenerate-region`, `closure-seam`, `possible-domain-boundary`, `sampling-incomplete`, `precision-floor`, `parameter-resolution`, `refinement-incomplete`, `work-limit`, `result-truncated`, `cancelled`. Aggregate counts and capped details. Distinguish diagnostics about candidate precision from coverage limitations affecting entire scan.

Release evidence: before/after old regression outputs; analytical fixture manifest and observed table with tolerances, work counts and unresolved cases; native unit summary; test commands; reviewer notes on false positives; screenshot of Graph Report and each type overlay; CSV and PDF records; cold reopened Project screenshot; CI SHA/workflow runs. Compare with current Math3D 2.0 scientific/installed-app qualification separately: this feature's unit/e2e evidence is not evidence that the packaged installer or runtime recovery passes.

## 12. Implementation decisions and unresolved limits

- New operation rather than changing the old feature; native core first. Initial UI uses existing report/settings infrastructure and restrained advanced controls.
- Coordinate/tangent error estimates from finite differences are not guaranteed mathematical bounds. Tangency/retrace exactness may be indeterminate for arbitrary floating-point curves. No probabilities or proof-of-absence language; `analytically-verified` only when genuinely checked.
- Higher-order derivative support is proposed, not currently available from the public 1/2 derivative interface. Exact verification and automatic loop topology must be treated as separate work.
- Proposed work thresholds and tolerances must be calibrated against CI fixtures and performance, transparently versioned; do not retroactively label earlier saved results verified.
- This roadmap was originally checked against repository source and tests; subsequent PS commits are tracked separately. Proposed thresholds and unimplemented steps must not be interpreted as executed evidence.

## Implementation evidence

- [PS-01–PS-05 initial native evidence](graph2d-parametric-singularity-ps01-05-evidence.md).
- [PS-06–PS-09 expansion and Graph Report evidence](graph2d-parametric-singularity-ps06-09-evidence.md).

- [PS-10–PS-12 inspection, linked traversal and qualification evidence](graph2d-parametric-singularity-ps10-12-evidence.md).
