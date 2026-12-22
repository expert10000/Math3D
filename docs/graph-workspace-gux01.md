# GUX-01 · Graph workspace audit

Reviewed [main at c51f0a7](https://github.com/expert10000/Math3D/tree/c51f0a7), the [refreshed Graph chain](https://github.com/expert10000/Math3D/tree/184a5919db55d362ade97435fd02417ede032b17) and the [language chain](https://github.com/expert10000/Math3D/tree/f7656966dbebc29a4c0cb0709f34fd498652adca). Source observations below describe the Graph chain. GC-19 onward and MK-L16 onward are pending integration. Runtime qualification is separate.

[GraphsWorkspace](https://github.com/expert10000/Math3D/blob/184a5919db55d362ade97435fd02417ede032b17/renderer/src/graph2d/GraphsWorkspace.tsx) has 5,854 lines. The header, legend and toolbar share vertical space with the plot. The wide inspector and compact details render the same analysis. The More menu hides data import, region studies and field routes. Tools and science shortcuts overlap. The web entry sends a failed WebGL 2 probe to KernelLabWeb and omits the SVG Graph route. A saved Field Explorer session can request 3D on mount.

## Source and test inventory

Tests below are under [renderer/src/graph2d](https://github.com/expert10000/Math3D/tree/184a5919db55d362ade97435fd02417ede032b17/renderer/src/graph2d) unless qualified. Each stem denotes a test file. Shared algorithms are in packages/core/src or the kernel adapter.

|Area and route|Existing mechanism and check|State and constraint|
|---|---|---|
|Functions, Objects or input|graph2dMathInput, graph2dSceneSampling, Graph2DCommandAdapter|Implemented. Explicit, parametric, piecewise and implicit models share the document.|
|Polar, inequalities, samples, tables|graph2dAuthoring, graph2dFieldReference|Partial. Scientific datasets need verified references and platform import.|
|Constructions and probes, Tools|Point, Tangent, Normal, OsculatingCircle, graph2dMathInput and graph2dProbes|Implemented for supported object kinds.|
|Calculus, Function Inspector|graph2dFunctionInspector, graph2dDerivatives, inspectorIntervals|Implemented within admitted expressions and intervals.|
|Singularities, Inspector and Report|PS-01–12, graph2dSingularityInspection and graph2dSingularityLoop|Implemented for supported parametric cases. GC extensions pending.|
|Parameters, sliders and sweep|graph2dParameterSpace, graph2dParameterExpressions|Implemented. Preview values must stay separate from committed evidence.|
|Numerics, Inspector|Roots, Integral, graph2dNumericalRegression|Partial. Numerical observations depend on interval, tolerance and sampling.|
|Dynamics, ODE lab|graph2dSlopeField, graph2dTimeOdeEvents|Implemented. Solver limits remain in the lab.|
|Statistics, point series|graph2dRegression, graph2dNonlinearRegression|Implemented for eligible rows. Sidecars require a data source.|
|Signals, Inspector|graph2dFourier, graph2dReportStudies|Implemented for supported series. Temporal sources must match.|
|Complex, Complex lab|graph2dComplexMapping|Implemented in 2D. Full explorer handoff depends on host.|
|Fields, More and field cursor|GF/SCI, graph2dVectorFieldAnalysis, fieldGraphCursor|Partial. 3D viewer and desktop imports are capability dependent.|
|Promotion and return|graph2dPromotionGeometry, graphCurveCursor, GC and regionBoolean|Pending for newer Curve and Mesh paths. A baked mesh is a copy.|
|Evidence and publication, Graph Report|graph2dReportAnalysis, graph2dReportWorkspace|Implemented. Report persistence needs a project host.|
|Computation, Services or Kernel Lab|MK-L, nativeGraphCommands and kernel/curveReference|Partial. Sage and Wolfram require available runtimes.|
|Small screens, compact details|tests/graph2d-web/tools-canvas.spec.ts|Browser layout is testable. Native Android and installed desktop are unverified.|

## Ownership across the roadmap

GUX-02–06 use the existing document, command adapter, workspace, GEO-G inspector and PS/GC evidence. The graphical selector routes existing labs. Dedicated Graph 3D is missing. GUX-07–12 own embedded 2D fields, the GF/SCI explorer, Graph 3D, linked panes, physical cross-sections and saved layouts. GUX-13–18 extend the MK-L command paths, native jobs and Sage/Wolfram adapters with execution policy, UI parity, result projection and comparison. GUX-19–22 qualify promotions, field transfers, algebraic curves and notebook/report replay over GC and MK-I. GUX-23–24 cover installed platform parity and release qualification. No document migration or Scene Script change is required here.

## GUX-02–06 implementation and acceptance

On the refreshed GC-60 branch, Graph uses its existing document and command adapter in both hosts. In a browser without WebGL 2, open Graph 2D from the header or visit `/?lab=graph`. Enter `f(x) = x^2`, select Evaluate in the Inspector and set x to 2. Check for 4. Save, switch to Kernel Lab, reload, return to Graph and reopen. The fallback can reopen the most recent standalone Graph project in this browser. Mixed projects, linked results, data sidecars and persistent transaction replay require the full host.

Use the mode selector to open Dynamics, Complex or the data gallery. Fields routes to an existing plane or the supported desktop Explorer. A request for an unavailable mode keeps the current work visible and explains the limitation. Dedicated Graph 3D belongs to GUX-09. Browser Back reverses mode changes. The inline actions preference lives outside project data. The expanded actions panel closes with Escape and returns keyboard focus to the selector.

The GraphsWorkspace source decreased from 5,854 to 5,803 lines while adding navigation. The extracted units cover viewer and parameter layout, focus, route decisions, source-bound cursor selection and promotion matching. This is the first controller split. The full workspace still owns scientific jobs, authoring and promotion callbacks. No runtime speedup is inferred from line counts.

|Check|What to verify|
|---|---|
|renderer/src/graph2d/graphRoutes.test.ts|Unsupported modes preserve unsaved work. A saved plane takes precedence over a 3D route.|
|tests/kernel-web/graph-workspace.spec.ts|Graphics-free startup, probe, local project restore, mode history, inline preference and keyboard focus at desktop and 412 px widths.|
|tests/kernel-web/lab-web-entry.spec.ts|Density and Architecture links continue to work.|
|tests/graph2d-web/tools-canvas.spec.ts and parameters.spec.ts|Prerequisite messages, compact focus, transient previews, undo, replay and sampling cancellation.|
|tests/graph2d-web/parametric-singularities.spec.ts|Inspect a cusp, follow its measurements and reload the project.|

Web browser checks do not qualify installed desktop, Android or live Sage and Wolfram sessions.
