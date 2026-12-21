# Math3D Language 1 preview · baseline examples

See [scope, limitations and reproduction](README.md). Only the example in each row was tested. The signature is a catalog label. A model check does not exercise all interactions.

| Fixture | Owner | Profile | Signature | Example | CLI | Chromium kernel |
|---|---|---|---|---|---|---|
| WL001 | native.v1.Plus | WL-Core | `Plus[a,b]` | `2+3` | match | match |
| WL002 | native.v1.Times | WL-Core | `Times[a,b]` | `2 Pi` | match | match |
| WL003 | native.v1.Power | WL-Core | `Power[a,b]` | `2^3^2` | match | match |
| WL004 | native.v1.Rational | WL-Core | `Rational[n,d]` | `Rational[2,4]` | match | match |
| WL005 | native.v1.Sqrt | WL-Core | `Sqrt[x]` | `Sqrt[9]` | match | match |
| WL006 | native.v1.Abs | WL-Core | `Abs[x]` | `Abs[-3]` | match | match |
| WL007 | native.v1.Sin | WL-Core | `Sin[x]` | `Sin[Pi/2]` | match | match |
| WL008 | native.v1.Cos | WL-Core | `Cos[x]` | `Cos[Pi]` | match | match |
| WL009 | native.v1.Exp | WL-Core | `Exp[x]` | `Exp[0]` | match | match |
| WL010 | native.v1.Log | WL-Core | `Log[x]` | `Log[1]` | match | match |
| WL011 | native.v1.Equal | WL-Core | `Equal[a,b]` | `2==3` | match | match |
| WL012 | native.v1.Greater | WL-Core | `Greater[a,b]` | `3>2` | match | match |
| WL013 | native.v1.List | WL-Core | `List[a,b]` | `{1,2}` | match | match |
| WL014 | native.v1.CompoundExpression | WL-Core | `CompoundExpression[a,b]` | `2;3` | match | match |
| WL015 | native.v1.Set | WL-Core | `Set[s,e]` | `a=3` | match | match |
| WL016 | native.v1.Rule | WL-Core | `Rule[s,e]` | `x->2` | match | match |
| WL017 | native.v1.ReplaceAll | WL-Core | `ReplaceAll[e,r]` | `x^2 /. x->3` | match | match |
| WL018 | native.v1.SetDelayed | WL-Core | `SetDelayed[f[x_],e]` | `f[x_]:=x^2` | match | match |
| WL019 | native.v1.Pattern | WL-Core | `Pattern[s,Blank[]]` | `Hold[x_]` | match | match |
| WL020 | native.v1.Blank | WL-Core | `Blank[]` | `Hold[_]` | match | match |
| WL021 | native.v1.Hold | WL-Core | `Hold[e]` | `Hold[2+3]` | match | match |
| WL022 | native.v1.RuleDelayed | WL-Core | `RuleDelayed[p,e]` | `{1,2} /. x_Integer :> x+1` | match | match |
| WL023 | native.v1.Clear | WL-Core | `Clear[s]` | `a=4; Clear[a]; a` | match | match |
| WL024 | native.v1.Module | WL-Core | `Module[{s=v},e]` | `Module[{a=3},a^2]` | match | match |
| WL025 | native.v1.Part | WL-Core | `Part[a,i]` | `{3,5}[[2]]` | match | match |
| WL026 | native.v1.Length | WL-Core | `Length[a]` | `Length[{a,b,c}]` | match | match |
| WL027 | native.v1.Head | WL-Core | `Head[e]` | `Head[{1,2}]` | match | match |
| WL028 | native.v1.Table | WL-Core | `Table[e,{i,m,n}]` | `Table[i^2,{i,1,3}]` | match | match |
| WL029 | native.v1.Map | WL-Core | `Map[f,a]` | `Map[Abs,{-2,3}]` | match | match |
| WL030 | native.v1.Total | WL-Core | `Total[a]` | `Total[{1,2,3}]` | match | match |
| WL031 | native.v1.Range | WL-Core | `Range[n]` | `Range[3]` | match | match |
| WL032 | native.v1.D | WL-Core | `D[e,x]` | `D[Sin[x],x]` | match | match |
| WL033 | native.v1.D | WL-Core | `D[e,{x,n}]` | `D[x^4,{x,2}]` | match | match |
| WL034 | native.v1.Expand | WL-Core | `Expand[p]` | `Expand[(x+1)^2]` | match | match |
| WL035 | native.v1.Factor | WL-Core | `Factor[p]` | `Factor[x^2-1]` | match | match |
| WL036 | native.v1.Simplify | WL-Core | `Simplify[e]` | `Simplify[Sin[x]^2+Cos[x]^2]` | match | match |
| WL037 | native.v1.Simplify | WL-Core | `Simplify[e,assum]` | `Simplify[Sqrt[x^2],x>0]` | match | match |
| WL038 | native.v1.FullSimplify | WL-Core | `FullSimplify[e]` | `FullSimplify[Sin[x]^2+Cos[x]^2]` | match | match |
| WL039 | native.v1.Solve | WL-Core | `Solve[eq,x]` | `Solve[x^2==4,x]` | match | match |
| WL040 | native.v1.Solve | WL-Core | `Solve[eq,x,Reals]` | `Solve[x^2+1==0,x,Reals]` | match | match |
| WL041 | native.v1.Integrate | WL-Core | `Integrate[e,x]` | `Integrate[x^2,x]` | match | match |
| WL042 | native.v1.Integrate | WL-Core | `Integrate[e,{x,a,b}]` | `Integrate[x^2,{x,0,1}]` | match | match |
| WL043 | native.v1.NIntegrate | WL-Core | `NIntegrate[e,{x,a,b}]` | `NIntegrate[x^2,{x,0,1}]` | match | match |
| WL044 | native.v1.Limit | WL-Core | `Limit[e,x->a]` | `Limit[Sin[x]/x,x->0]` | match | match |
| WL045 | native.v1.Sum | WL-Core | `Sum[e,{i,m,n}]` | `Sum[i,{i,1,4}]` | match | match |
| WL046 | native.v1.N | WL-Core | `N[e]` | `N[Pi]` | match | match |
| WL047 | native.v1.Dot | WL-Core | `Dot[u,v]` | `{1,2}.{3,4}` | match | match |
| WL048 | native.v1.Det | WL-Core | `Det[m]` | `Det[{{1,2},{3,4}}]` | match | match |
| WL049 | native.v1.Transpose | WL-Core | `Transpose[m]` | `Transpose[{{1,2},{3,4}}]` | match | match |
| WL050 | native.v1.LinearSolve | WL-Core | `LinearSolve[m,b]` | `LinearSolve[{{2,0},{0,3}},{4,9}]` | match | match |
| WL051 | native.v1.Inverse | WL-Core | `Inverse[m]` | `Inverse[{{2,0},{0,4}}]` | match | match |
| WL052 | native.v1.IdentityMatrix | WL-Core | `IdentityMatrix[n]` | `IdentityMatrix[2]` | match | match |
| WL053 | native.v1.Plot | WL-Graphics | `Plot[e,{x,a,b}]` | `Plot[Sin[x],{x,0,2 Pi}]` | match | match |
| WL054 | native.v1.Plot | WL-Graphics | `Plot[{e1,e2},{x,a,b}]` | `Plot[{x,-x},{x,-1,1}]` | match | match |
| WL055 | native.v1.Graphics | WL-Graphics | `Graphics[g]` | `Graphics[Circle[]]` | match | match |
| WL056 | native.v1.Point | WL-Graphics | `Point[p]` | `Point[{1,2}]` | match | match |
| WL057 | native.v1.Line | WL-Graphics | `Line[pts]` | `Line[{{0,0},{1,1}}]` | match | match |
| WL058 | native.v1.Circle | WL-Graphics | `Circle[]` | `Circle[]` | match | match |
| WL059 | native.v1.Polygon | WL-Graphics | `Polygon[pts]` | `Polygon[{{0,0},{1,0},{0,1}}]` | match | match |
| WL060 | native.v1.RGBColor | WL-Graphics | `RGBColor[r,g,b]` | `RGBColor[1,0,0]` | match | match |
| WL061 | native.v1.Opacity | WL-Graphics | `Opacity[a]` | `Opacity[1/2]` | match | match |
| WL062 | native.v1.ListPlot | WL-Graphics | `ListPlot[pts]` | `ListPlot[{{1,2},{3,4}}]` | match | match |
| WL063 | native.v1.ParametricPlot | WL-Graphics | `ParametricPlot[{x,y},{t,a,b}]` | `ParametricPlot[{Cos[t],Sin[t]},{t,0,2 Pi}]` | match | match |
| WL064 | native.v1.Graphics3D | WL-Graphics | `Graphics3D[g]` | `Graphics3D[Sphere[]]` | match | match |
| WL065 | native.v1.Sphere | WL-Graphics | `Sphere[]` | `Sphere[]` | match | match |
| WL066 | native.v1.Sphere | WL-Graphics | `Sphere[p,r]` | `Sphere[{1,2,3},2]` | match | match |
| WL067 | native.v1.Cuboid | WL-Graphics | `Cuboid[p,q]` | `Cuboid[{0,0,0},{1,2,3}]` | match | match |
| WL068 | native.v1.Plot3D | WL-Graphics | `Plot3D[e,{x,a,b},{y,c,d}]` | `Plot3D[x+y,{x,0,1},{y,0,1}]` | match | match |
| WL069 | native.v1.ParametricPlot3D | WL-Graphics | `ParametricPlot3D[{x,y,z},{u,a,b},{v,c,d}]` | `ParametricPlot3D[{u,v,u*v},{u,0,1},{v,0,1}]` | match | match |
| WL070 | native.v1.Show | WL-Graphics | `Show[g1,g2]` | `Show[Graphics[Circle[]],Graphics[Point[{0,0}]]]` | match | match |
| WL071 | native.v1.Manipulate | WL-UI | `Manipulate[e,{a,min,max}]` | `Manipulate[Plot[a*x,{x,0,1}],{a,1,4}]` | model only | model only |
| WL072 | native.v1.Manipulate | WL-UI | `Manipulate[e,{{a,v},min,max,step}]` | `Manipulate[a^2,{{a,2},1,4,1}]` | model only | model only |
| WL073 | native.v1.Dynamic | WL-UI | `Dynamic[e]` | `x=2; Dynamic[x^2]` | model only | model only |
| WL074 | native.v1.DynamicModule | WL-UI | `DynamicModule[{x=v},e]` | `DynamicModule[{x=2},Dynamic[x]]` | model only | model only |
| WL075 | native.v1.Slider | WL-UI | `Slider[Dynamic[x]]` | `x=0; Slider[Dynamic[x]]` | model only | model only |
| WL076 | native.v1.Slider | WL-UI | `Slider[Dynamic[x],{a,b}]` | `x=1; Slider[Dynamic[x],{1,3}]` | model only | model only |
| WL077 | native.v1.Slider | WL-UI | `Slider[Dynamic[x],{a,b,h}]` | `x=1; Slider[Dynamic[x],{1,5,1}]` | model only | model only |
| WL078 | native.v1.Button | WL-UI | `Button[label,action]` | `x=0; Button["Run",x=x+1]` | model only | model only |
| WL079 | native.v1.Checkbox | WL-UI | `Checkbox[Dynamic[x]]` | `x=False; Checkbox[Dynamic[x]]` | model only | model only |
| WL080 | native.v1.InputField | WL-UI | `InputField[Dynamic[x],Number]` | `x=1; InputField[Dynamic[x],Number]` | model only | model only |
| WL081 | native.v1.Panel | WL-UI | `Panel[e]` | `Panel["Demo"]` | model only | model only |
| WL082 | native.v1.Grid | WL-UI | `Grid[rows]` | `Grid[{{1,2},{3,4}}]` | model only | model only |
| WL083 | native.v1.Row | WL-UI | `Row[items]` | `Row[{"x",1}]` | model only | model only |
| WL084 | native.v1.Column | WL-UI | `Column[items]` | `Column[{"x",1}]` | model only | model only |
| WL085 | native.v1.Cell | WL-Notebook | `Cell[text,style]` | `Cell["Study","Title"]` | match | match |
| WL086 | native.v1.Notebook | WL-Notebook | `Notebook[cells]` | `Notebook[{Cell["A","Text"]}]` | match | match |
| WL087 | native.v1.NotebookPut | WL-Notebook | `NotebookPut[nb]` | `NotebookPut[Notebook[{Cell["A","Text"]}]]` | frontend required | model only |
| WL088 | native.v1.CreateDocument | WL-Notebook | `CreateDocument[cells]` | `CreateDocument[{Cell["Study","Title"]}]` | frontend required | model only |
| WL089 | native.v1.NotebookWrite | WL-Notebook | `NotebookWrite[obj,cell]` | `nb=NotebookPut[Notebook[{}]]; NotebookWrite[nb,Cell["A","Text"]]` | frontend required | model only |
