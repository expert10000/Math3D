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

## Command signatures

Catalog v1 has 89 proposed fixtures for 80 heads. A binding indicates subset support only. No proposal counts as a passed fixture.

| Key | Syntax | Adapter | Fixture IDs |
| --- | --- | --- | --- |
| WL001 | Plus[a,b] | unrated | WL001 |
| WL002 | Times[a,b] | unrated | WL002 |
| WL003 | Power[a,b] | unrated | WL003 |
| WL004 | Rational[n,d] | unrated | WL004 |
| WL005 | Sqrt[x] | unrated | WL005 |
| WL006 | Abs[x] | unrated | WL006 |
| WL007 | Sin[x] | unrated | WL007 |
| WL008 | Cos[x] | unrated | WL008 |
| WL009 | Exp[x] | unrated | WL009 |
| WL010 | Log[x] | unrated | WL010 |
| WL011 | Equal[a,b] | unrated | WL011 |
| WL012 | Greater[a,b] | unrated | WL012 |
| WL013 | List[a,b] | unrated | WL013 |
| WL014 | CompoundExpression[a,b] | unrated | WL014 |
| WL015 | Set[s,e] | unrated | WL015 |
| WL016 | Rule[s,e] | unrated | WL016 |
| WL017 | ReplaceAll[e,r] | unrated | WL017 |
| WL018 | SetDelayed[f[x_],e] | unrated | WL018 |
| WL019 | Pattern[s,Blank[]] | unrated | WL019 |
| WL020 | Blank[] | unrated | WL020 |
| WL021 | Hold[e] | unrated | WL021 |
| WL022 | RuleDelayed[p,e] | unrated | WL022 |
| WL023 | Clear[s] | unrated | WL023 |
| WL024 | Module[{s=v},e] | unrated | WL024 |
| WL025 | Part[a,i] | unrated | WL025 |
| WL026 | Length[a] | unrated | WL026 |
| WL027 | Head[e] | unrated | WL027 |
| WL028 | Table[e,{i,m,n}] | unrated | WL028 |
| WL029 | Map[f,a] | unrated | WL029 |
| WL030 | Total[a] | unrated | WL030 |
| WL031 | Range[n] | unrated | WL031 |
| WL032 | D[e,x] | unrated | WL032 |
| WL033 | D[e,{x,n}] | unrated | WL033 |
| WL034 | Expand[p] | unrated | WL034 |
| WL035 | Factor[p] | unrated | WL035 |
| WL036 | Simplify[e] | unrated | WL036 |
| WL037 | Simplify[e,assum] | unrated | WL037 |
| WL038 | FullSimplify[e] | unrated | WL038 |
| WL039 | Solve[eq,x] | unrated | WL039 |
| WL040 | Solve[eq,x,Reals] | unrated | WL040 |
| WL041 | Integrate[e,x] | unrated | WL041 |
| WL042 | Integrate[e,{x,a,b}] | unrated | WL042 |
| WL043 | NIntegrate[e,{x,a,b}] | unrated | WL043 |
| WL044 | Limit[e,x->a] | unrated | WL044 |
| WL045 | Sum[e,{i,m,n}] | unrated | WL045 |
| WL046 | N[e] | unrated | WL046 |
| WL047 | Dot[u,v] | unrated | WL047 |
| WL048 | Det[m] | unrated | WL048 |
| WL049 | Transpose[m] | unrated | WL049 |
| WL050 | LinearSolve[m,b] | unrated | WL050 |
| WL051 | Inverse[m] | unrated | WL051 |
| WL052 | IdentityMatrix[n] | unrated | WL052 |
| WL053 | Plot[e,{x,a,b}] | unrated | WL053 |
| WL054 | Plot[{e1,e2},{x,a,b}] | unrated | WL054 |
| WL055 | Graphics[g] | unrated | WL055 |
| WL056 | Point[p] | unrated | WL056 |
| WL057 | Line[pts] | unrated | WL057 |
| WL058 | Circle[] | unrated | WL058 |
| WL059 | Polygon[pts] | unrated | WL059 |
| WL060 | RGBColor[r,g,b] | unrated | WL060 |
| WL061 | Opacity[a] | unrated | WL061 |
| WL062 | ListPlot[pts] | unrated | WL062 |
| WL063 | ParametricPlot[{x,y},{t,a,b}] | unrated | WL063 |
| WL064 | Graphics3D[g] | unrated | WL064 |
| WL065 | Sphere[] | unrated | WL065 |
| WL066 | Sphere[p,r] | unrated | WL066 |
| WL067 | Cuboid[p,q] | unrated | WL067 |
| WL068 | Plot3D[e,{x,a,b},{y,c,d}] | unrated | WL068 |
| WL069 | ParametricPlot3D[{x,y,z},{u,a,b},{v,c,d}] | unrated | WL069 |
| WL070 | Show[g1,g2] | unrated | WL070 |
| WL071 | Manipulate[e,{a,min,max}] | unrated | WL071 |
| WL072 | Manipulate[e,{{a,v},min,max,step}] | unrated | WL072 |
| WL073 | Dynamic[e] | unrated | WL073 |
| WL074 | DynamicModule[{x=v},e] | unrated | WL074 |
| WL075 | Slider[Dynamic[x]] | unrated | WL075 |
| WL076 | Slider[Dynamic[x],{a,b}] | unrated | WL076 |
| WL077 | Slider[Dynamic[x],{a,b,h}] | unrated | WL077 |
| WL078 | Button[label,action] | unrated | WL078 |
| WL079 | Checkbox[Dynamic[x]] | unrated | WL079 |
| WL080 | InputField[Dynamic[x],Number] | unrated | WL080 |
| WL081 | Panel[e] | unrated | WL081 |
| WL082 | Grid[rows] | unrated | WL082 |
| WL083 | Row[items] | unrated | WL083 |
| WL084 | Column[items] | unrated | WL084 |
| WL085 | Cell[text,style] | unrated | WL085 |
| WL086 | Notebook[cells] | unrated | WL086 |
| WL087 | NotebookPut[nb] | unrated | WL087 |
| WL088 | CreateDocument[cells] | unrated | WL088 |
| WL089 | NotebookWrite[obj,cell] | unrated | WL089 |
