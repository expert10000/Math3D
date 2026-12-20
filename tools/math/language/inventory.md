# Native language inventory v1

Baseline 8b6b9543586d4c3867db38c68a287eb670d2f69d. Regenerate from the checkout with `node tools/math/language/inventory.mjs`.

Each listed API resolves to an exported function. Direct only means no dedicated native mathematical broker ID. UI entries identify source wiring. Platform qualification is recorded separately in baseline.md.

| Operation | Callable API | Binding | Validation | Independent oracle | Live comparison | UI |
| --- | --- | --- | --- | --- | --- | --- |
| math.symbolic.differentiate | packages/core/src/nativeMathematicalOperations.ts#executeNativeMathematicalOperation | math3d.math.symbolic.differentiate | native result contract | unrated | unrated | unverified |
| math.symbolic.simplify | packages/core/src/nativeMathematicalOperations.ts#executeNativeMathematicalOperation | math3d.math.symbolic.simplify | native result contract | unrated | unrated | unverified |
| math.numeric.evaluate | packages/core/src/nativeMathematicalOperations.ts#executeNativeMathematicalOperation | math3d.math.numeric.evaluate | native result contract | unrated | unrated | unverified |
| mathematicalPolynomialFromAst | packages/core/src/mathematicalPolynomial.ts#mathematicalPolynomialFromAst | direct only | core unit | unrated | unrated | unverified |
| integrateMathematicalPolynomial | packages/core/src/mathematicalAlgebra.ts#integrateMathematicalPolynomial | direct only | core unit | unrated | unrated | unverified |
| integrateMathematicalNumeric | packages/core/src/mathematicalQuadrature.ts#integrateMathematicalNumeric | direct only | core unit | unrated | unrated | unverified |
| solveMathematicalOde | packages/core/src/mathematicalOde.ts#solveMathematicalOde | direct only | core unit | unrated | unrated | unverified |
| optimizeMathematicalExpression | packages/core/src/mathematicalOptimization.ts#optimizeMathematicalExpression | direct only | core unit | unrated | unrated | unverified |
| numeric | packages/core/src/nativeCommands.ts#runNativeCommand | command adapter | nativeCommands.test.ts | see qualification guide | D-28 pending | Commands |
| graph | packages/core/src/nativeGraphCommands.ts#runGraphCommand | command adapter | nativeGraphCommands.test.ts | see qualification guide | D-32/33 pending | Commands |
| surface | packages/core/src/nativeSurfaceCommands.ts#runSurfaceCommand | command adapter | nativeSurfaceCommands.test.ts | see qualification guide | D-30/31 pending | Commands |
| solid | packages/core/src/nativeSolidCommands.ts#runSolidCommand | command adapter | nativeSolidCommands.test.ts | see qualification guide | D-34/35 pending | Commands |
| symbolic | packages/core/src/nativeSymbolicCommands.ts#runSymbolicCommand | command adapter | nativeSymbolicCommands.test.ts | closed forms over 9 points | D-36/37 pending | Commands, polynomial Notebook |

## Command signatures

Catalog v1 has 89 proposed fixtures for 80 heads. A binding indicates subset support only. No proposal counts as a passed fixture.

| Key | Syntax | Adapter | Linked operation | Fixture IDs | Validation |
| --- | --- | --- | --- | --- | --- |
| native.v1.Abs | Abs[x] | numeric | — | WL006 | executable example |
| native.v1.Exp | Exp[x] | numeric | — | WL009 | executable example |
| native.v1.Log | Log[x] | numeric | — | WL010 | executable example |
| native.v1.Length | Length[a] | numeric | — | WL026 | executable example |
| native.v1.Range | Range[n] | numeric | — | WL031 | executable example |
| native.v1.Plus | Plus[a,b] | numeric | — | WL001 | executable example |
| native.v1.Times | Times[a,b] | numeric | — | WL002 | executable example |
| native.v1.Power | Power[a,b] | numeric | — | WL003 | executable example |
| native.v1.Rational | Rational[n,d] | symbolic | — | WL004 | executable example |
| native.v1.D | D[e,x] or D[e,{x,n}] | symbolic | math.symbolic.differentiate | WL032,WL033 | executable example |
| native.v1.Simplify | Simplify[e] or Simplify[e,assum] | symbolic | math.symbolic.simplify | WL036,WL037 | executable example |
| native.v1.Factor | Factor[p] | symbolic | — | WL035 | executable example |
| native.v1.Expand | Expand[p] | symbolic | — | WL034 | executable example |
| native.v1.Integrate | Integrate[e,x] or Integrate[e,{x,a,b}] | symbolic | — | WL041,WL042 | executable example |
| native.v1.N | N[e] | numeric | — | WL046 | executable example |
| native.v1.Det | Det[m] | numeric | — | WL048 | executable example |
| native.v1.Inverse | Inverse[m] | numeric | — | WL051 | executable example |
| native.v1.DiagonalMatrix | DiagonalMatrix[a1] | numeric | — |  | executable example |
| native.v1.Diagonal | Diagonal[a1] | numeric | — |  | executable example |
| native.v1.HadamardMatrix | HadamardMatrix[a1] | numeric | — |  | executable example |
| native.v1.Conjugate | Conjugate[a1] | numeric | — |  | executable example |
| native.v1.Norm | Norm[a1] | numeric | — |  | executable example |
| native.v1.Normalize | Normalize[a1] | numeric | — |  | executable example |
| native.v1.IdentityMatrix | IdentityMatrix[n] | numeric | — | WL052 | executable example |
| native.v1.PauliMatrix | PauliMatrix[a1] | numeric | — |  | executable example |
| native.v1.Tr | Tr[a1] | numeric | — |  | executable example |
| native.v1.Transpose | Transpose[m] | numeric | — | WL049 | executable example |
| native.v1.ConjugateTranspose | ConjugateTranspose[a1] | numeric | — |  | executable example |
| native.v1.Total | Total[a] | numeric | — | WL030 | executable example |
| native.v1.Sqrt | Sqrt[x] | numeric | — | WL005 | executable example |
| native.v1.Sin | Sin[x] | numeric | — | WL007 | executable example |
| native.v1.Cos | Cos[x] | numeric | — | WL008 | executable example |
| native.v1.M3DCorrelationTensor | M3DCorrelationTensor[a1] | numeric | — |  | executable example |
| native.v1.M3DCHSHMaximum | M3DCHSHMaximum[a1] | numeric | — |  | executable example |
| native.v1.M3DConcurrence | M3DConcurrence[a1] | numeric | — |  | executable example |
| native.v1.M3DTeleportationAverage | M3DTeleportationAverage[a1] | numeric | — |  | executable example |
| native.v1.LinearSolve | LinearSolve[m,b] | numeric | — | WL050 | executable example |
| native.v1.UnitVector | UnitVector[a1,a2] | numeric | — |  | executable example |
| native.v1.MatrixPower | MatrixPower[a1,a2] | numeric | — |  | executable example |
| native.v1.M3DQubitFidelity | M3DQubitFidelity[a1,a2] | numeric | — |  | executable example |
| native.v1.M3DTeleport | M3DTeleport[a1,a2] | numeric | — |  | executable example |
| native.v1.KroneckerProduct | KroneckerProduct[a1,a2] | numeric | — |  | executable example |
| native.v1.Dot | Dot[u,v] | numeric | — | WL047 | executable example |
| native.v1.Eigenvalues | Eigenvalues[a1,…] | numeric | — |  | executable example |
| native.v1.M3DCNOT | M3DCNOT[] | numeric | — |  | executable example |
| native.v1.M3DCorrelation | M3DCorrelation[a1,a2,a3] | numeric | — |  | executable example |
| native.v1.M3DCHSH | M3DCHSH[a1,a2,a3,a4,a5] | numeric | — |  | executable example |
| native.v1.ArcLength | ArcLength[{Cos[t],Sin[t]},{t,0,2 Pi}] | study | — |  | executable example |
| native.v1.FrenetSerretSystem | FrenetSerretSystem[{Cos[t],Sin[t],t},t] | study | — |  | executable example |
| native.v1.M3DTraversalLength | M3DTraversalLength[{Cos[t],Sin[t]},{t,0,4 Pi}] | study | — |  | executable example |
| native.v1.PolarPlot | PolarPlot[r,{q,min,max}] | region | — |  | executable example |
| native.v1.ContourPlot | ContourPlot[f==level,{x,a,b},{y,c,d}] | region | — |  | executable example |
| native.v1.Plot | Plot[e,{x,a,b}] or Plot[{e1,e2},{x,a,b}] | graph | — | WL053,WL054 | executable example |
| native.v1.ParametricPlot | ParametricPlot[{x,y},{t,a,b}] | graph | — | WL063 | executable example |
| native.v1.Graphics | Graphics[g] | graph | — | WL055 | executable example |
| native.v1.ListPlot | ListPlot[pts] | graph | — | WL062 | executable example |
| native.v1.ListLinePlot | ListLinePlot[a1] | graph | — |  | executable example |
| native.v1.Show | Show[g1,g2] | composite | — | WL070 | executable example |
| native.v1.Manipulate | Manipulate[e,{a,min,max}] or Manipulate[e,{{a,v},min,max,step}] | composite | — | WL071,WL072 | executable example |
| native.v1.Graphics3D | Graphics3D[g] | solid | — | WL064 | executable example |
| native.v1.Point | Point[p] | solid | — | WL056 | executable example |
| native.v1.Line | Line[pts] | solid | — | WL057 | executable example |
| native.v1.Polygon | Polygon[pts] | solid | — | WL059 | executable example |
| native.v1.Sphere | Sphere[] or Sphere[p,r] | solid | — | WL065,WL066 | executable example |
| native.v1.Cuboid | Cuboid[p,q] | solid | — | WL067 | executable example |
| native.v1.Cylinder | Cylinder[,…] | solid | — |  | executable example |
| native.v1.Cone | Cone[,…] | solid | — |  | executable example |
| native.v1.Translate | Translate[a1,a2] | solid | — |  | executable example |
| native.v1.Rotate | Rotate[a1,a2,a3,…] | solid | — |  | executable example |
| native.v1.Scale | Scale[a1,a2,…] | solid | — |  | executable example |
| native.v1.Tube | Tube[a1,…] | solid | — |  | executable example |
| native.v1.Plot3D | Plot3D[e,{x,a,b},{y,c,d}] | surface | — | WL068 | executable example |
| native.v1.ParametricPlot3D | ParametricPlot3D[{x,y,z},{t,a,b}] or ParametricPlot3D[{x,y,z},{u,a,b},{v,c,d}] | surface | — | WL069 | executable example |
| native.v1.M3DSurfacePoint | M3DSurfacePoint[a1,a2] | surface | — |  | executable example |
| native.v1.M3DCurvature | M3DCurvature[a1,a2] | surface | — |  | executable example |
| native.v1.M3DMeanCurvature | M3DMeanCurvature[a1,a2] | surface | — |  | executable example |
| native.v1.Set | Set[name,expr] | session | — | WL015 | program example |
| native.v1.Rule | Rule[x,expr] | session | — | WL016 | program example |
| native.v1.ReplaceAll | ReplaceAll[expr,x->value] | session | — | WL017 | program example |
| native.v1.M3DBox | M3DBox[{x,y,z},properties…] | geometry | — |  | program example |
| native.v1.M3DSceneAdd | M3DSceneAdd[id,box] | geometry | — |  | program example |
| native.v1.M3DSceneSet | M3DSceneSet[id,properties…] | geometry | — |  | program example |
| native.v1.M3DSceneClear | M3DSceneClear[] | geometry | — |  | program example |
| native.v1.M3DSceneDelete | M3DSceneDelete[id] | geometry | — |  | program example |
| native.v1.M3DSceneShow | M3DSceneShow[id] | geometry | — |  | program example |
| native.v1.M3DSceneHide | M3DSceneHide[id] | geometry | — |  | program example |
| native.v1.M3DSelect | M3DSelect[id] | geometry | — |  | program example |
| native.v1.Equal | Equal[a,b] | help only | — | WL011 | — |
| native.v1.Greater | Greater[a,b] | help only | — | WL012 | — |
| native.v1.List | List[a,b] | help only | — | WL013 | — |
| native.v1.CompoundExpression | CompoundExpression[a,b] | help only | — | WL014 | — |
| native.v1.SetDelayed | SetDelayed[f[x_],e] | help only | — | WL018 | — |
| native.v1.Pattern | Pattern[s,Blank[]] | help only | — | WL019 | — |
| native.v1.Blank | Blank[] | help only | — | WL020 | — |
| native.v1.Hold | Hold[e] | help only | — | WL021 | — |
| native.v1.RuleDelayed | RuleDelayed[p,e] | help only | — | WL022 | — |
| native.v1.Clear | Clear[s] | help only | — | WL023 | — |
| native.v1.Module | Module[{s=v},e] | help only | — | WL024 | — |
| native.v1.Part | Part[a,i] | help only | — | WL025 | — |
| native.v1.Head | Head[e] | help only | — | WL027 | — |
| native.v1.Table | Table[e,{i,m,n}] | help only | — | WL028 | — |
| native.v1.Map | Map[f,a] | help only | — | WL029 | — |
| native.v1.FullSimplify | FullSimplify[e] | help only | — | WL038 | — |
| native.v1.Solve | Solve[eq,x] or Solve[eq,x,Reals] | help only | — | WL039,WL040 | — |
| native.v1.NIntegrate | NIntegrate[e,{x,a,b}] | help only | — | WL043 | — |
| native.v1.Limit | Limit[e,x->a] | help only | — | WL044 | — |
| native.v1.Sum | Sum[e,{i,m,n}] | help only | — | WL045 | — |
| native.v1.Circle | Circle[] | help only | — | WL058 | — |
| native.v1.RGBColor | RGBColor[r,g,b] | help only | — | WL060 | — |
| native.v1.Opacity | Opacity[a] | help only | — | WL061 | — |
| native.v1.Dynamic | Dynamic[e] | controls | — | WL073 | program example |
| native.v1.DynamicModule | DynamicModule[{x=v},e] | controls | — | WL074 | program example |
| native.v1.Slider | Slider[Dynamic[x]] or Slider[Dynamic[x],{a,b}] or Slider[Dynamic[x],{a,b,h}] | controls | — | WL075,WL076,WL077 | program example |
| native.v1.Button | Button[label,action] | controls | — | WL078 | program example |
| native.v1.Checkbox | Checkbox[Dynamic[x]] | controls | — | WL079 | program example |
| native.v1.InputField | InputField[Dynamic[x],Number] | controls | — | WL080 | program example |
| native.v1.Panel | Panel[e] | controls | — | WL081 | program example |
| native.v1.Grid | Grid[rows] | controls | — | WL082 | program example |
| native.v1.Row | Row[items] | controls | — | WL083 | program example |
| native.v1.Column | Column[items] | controls | — | WL084 | program example |
| native.v1.Cell | Cell[text,style] | controls | — | WL085 | program example |
| native.v1.Notebook | Notebook[cells] | controls | — | WL086 | program example |
| native.v1.NotebookPut | NotebookPut[nb] | help only | — | WL087 | — |
| native.v1.CreateDocument | CreateDocument[cells] | help only | — | WL088 | — |
| native.v1.NotebookWrite | NotebookWrite[obj,cell] | help only | — | WL089 | — |
