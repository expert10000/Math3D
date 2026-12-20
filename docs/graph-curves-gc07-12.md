# Graph and Curves in Kernel Lab

Open **Kernel Lab → Commands**, enter one command, then choose **Run native command**.
These examples run locally. The command editor and the 3D curve scratch cell in
Notebook share the native command evaluator. Save a scratch result in Curves.
Polynomial notebook exports omit the scratch preview.

## Which editor opens?

| Command | Destination | What to check |
| --- | --- | --- |
| `ParametricPlot3D[{Cos[t],Sin[t],t},{t,0,2 Pi}]` | Curves | Rotate, inspect a quarter turn, open the editor and change the pitch to `2*t`. The original point at a quarter turn is (0, 1, π/2). |
| `ParametricPlot3D[{(3+Cos[v]) Cos[u],(3+Cos[v]) Sin[u],Sin[v]},{u,0,2 Pi},{v,0,2 Pi}]` | Surfaces | The two independent parameters describe the existing torus patch. |
| `PolarPlot[1+Cos[q],{q,0,2 Pi}]` | Graph | Review the radius in the polar editor. At π the speed vanishes. |
| `ContourPlot[x^2+y^2==1,{x,-2,2},{y,-2,2}]` | Graph | Review the residual equation. Preview the unit circle, then create the graph. |

PolarPlot accepts one radius. ContourPlot accepts one equality with a constant on
the right and two distinct local variables. Both take finite increasing bounds.
Options, inequalities and multiple levels are outside these signatures.

## From Graph to Curves

Choose **Promote to Curve** on the selected Graph object.

- An explicit graph retains x as its parameter. Graph `log` is base 10 and
  `ln` is natural. Named Graph parameters are captured at their current values.
- Polar promotion stores the signed radius and both Cartesian coordinates.
  On a double traversal, share the parameter 3π. A position alone cannot tell
  the first visit from the second. Project reopening preserves that distinction.
- For an implicit curve, choose a branch, optionally restrict the sample range
  and reverse the walk. The preview reports clipping, unresolved cells and
  the maximum residual at corrected samples. The saved Curve is a polyline.
  The residual does not bound the error between samples or certify that every
  component was found. Adjust the Graph viewport if a branch is unresolved.
  Regeneration requires a unique match to the saved walk. If the walk changes,
  review the new geometry and choose a branch again.

## Exact results and measured traversal

| Command | Result |
| --- | --- |
| `ArcLength[{Cos[t],Sin[t]},{t,0,2 Pi}]` | 2π exactly |
| `ArcLength[{Cos[t],Sin[t],t},{t,0,2 Pi}]` | 2π√2 exactly |
| `M3DTraversalLength[{Cos[t],Sin[t]},{t,0,4 Pi}]` | Approximately 4π, counting both turns |
| `FrenetSerretSystem[{Cos[t],Sin[t],t},t]` | Curvature and torsion 1/2, followed by the ordered tangent, normal and binormal |

Exact length supports the two listed coordinate patterns between 0 and 2π in
either direction. The exact moving frame supports the unit helix. The numerical
study integrates speed using nested Simpson estimates and a second sample grid.
The displayed tolerance is an error estimate. Budget exhaustion or undefined
speed produces an incomplete result with no published distance.

Expand **Speed, distance and Frenet frame** to inspect a helix visit. The
numerical inspector uses automatic first and second derivatives. Interior torsion
uses a centered difference of acceleration. A straight line has zero curvature
and no Frenet normal. A stationary point has no unit tangent. The inspector
does not switch to a different frame.

## Repeat the acceptance checks

From the repository root with dependencies installed, run

```sh
npm run typecheck:noemit
npm --prefix renderer test -- src/math/nativeCurveCommands.test.ts src/math/nativeSurfaceCommands.test.ts src/math/graphCurveContinuity.test.ts src/graph2d/implicitComponent.test.ts src/graph2d/graphCurveCursor.test.ts src/graph2d/graph2dInterop.test.ts
```

The Atlas snapshot tracks 111 original direct promotions and 43 polar lifts.
The implicit snapshot records 15 presets with the number of walks, correction
stops, unresolved cells and any reason for withholding a result. The browser
cases in `tests/kernel-web/lab-workspace.spec.ts` exercise the editor handoffs,
helix rotation and pitch editing, and exact versus numerical output.
