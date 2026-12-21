# Linked sections

Open **Graph → Graph toolstrip → Panel → Study · Sections**. Kernel Lab also exposes the inspector under **Notebook → Sections and continuation**.

## A ring experiment

1. Start with R = 3 and r = 1. At h = 0.6 the two radii are 2.2 and 3.8. Pick a branch on XY and drag the plane on the projected view. At h = ±1 a single tangent circle remains. Outside that range the intersection is empty.
2. Expand **Numerical and provider evidence**. The polygon estimates use 8 to 128 edges. Errors can be zero when a latitude lies on a vertex. K and H compare the nearest latitude on the 32 × 32 mesh with the analytic values at that same latitude. Mesh H is sign-adjusted to the convention where an outward convex sphere has negative H.
3. **Compare Sage and Wolfram** requests the exact determinant of the symmetric matrix with diagonal r and off-diagonal h. Its sign distinguishes two, one or zero circles. Each provider is pinned without fallback and follows the configured engine policy. Agreement concerns the discriminant only. Missing providers remain unverified.
4. Click **Add to Graph**. Use **Select probe in Graph** or **Open 3D Curve**. A new parameter marks the existing target stale until explicit recomputation. A separate Graph edit blocks replacement. For matching full circles use **Read radius from Graph** to recover R at the saved h and r. Detaching leaves Graph objects intact.
5. **Save section** stores the recipe, last link and up to 60 parameter states for this document in this browser. Save the Graph project separately. Reopen the same document and choose Sections again. Undo and redo apply to recipe changes. Graph maintains its own edit history. Missing links can be recreated. Verification jobs and transient inspector inputs are never replayed automatically.

## Height fields and numerical limits

In **Height fields** enter x^2+y^2 and 1+x. Both previews show the same intersections. Constant second heights give level sets. The bounded triangulation can miss sub-grid components and isolated contacts. Counts of coincident cells, gaps and rejected crossings appear beside the endpoint residual. Curve promotion uses a selected regular Graph component in the current viewport. The 3D samples use the first height field. Use **Curve family and envelope** to inspect the lines y = 2ax − a² tangent to y = x².

## Command examples

| Input | Interpretation |
| --- | --- |
| `M3DJacobian[x*y,x^2+y^2,2,1]` | Two rows in x,y order |
| `M3DHessian[x^2-y^2,0,0]` | Saddle and tangent plane |
| `M3DDirectionalDerivative[x*y,2,1,3,4]` | Derivative 2.2 in the unit direction |
| `M3DContinuation[y-x^2,-1,1,0.05,60]` | Follow one branch through a fold, with y as parameter |
| `M3DRingContinuation[3,1,64]` | Ring meridian and height extrema |
| `M3DSurfaceIntersection[x^2+y^2,1+x,3,32]` | Bounded intersection over the square from −3 to 3 on both axes |
| `M3DRingSection[3,1,0.6]` | Analytic radii and equation residual |
| `M3DConvergenceStudy[3,1,0.6]` | Polygon errors against analytic radii |

Continuation uses an absolute residual tolerance of 1e-10 and at most 512 steps. Scale the equation appropriately. Singular gradients and gradient reversals are candidates for investigation. Repeat with smaller steps and verify the local model before concluding a bifurcation occurred.
