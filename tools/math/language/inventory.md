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
| native.v1.M3DJacobian | M3DJacobian[f,g,x0,y0] | science | — |  | executable example |
| native.v1.M3DHessian | M3DHessian[f,x0,y0] | science | — |  | executable example |
| native.v1.M3DDirectionalDerivative | M3DDirectionalDerivative[f,x0,y0,dx,dy] | science | — |  | executable example |
| native.v1.M3DContinuation | M3DContinuation[F,x0,y0,step,n] | science | — |  | executable example |
| native.v1.M3DRingContinuation | M3DRingContinuation[R,r,n] | science | — |  | executable example |
| native.v1.M3DSurfaceIntersection | M3DSurfaceIntersection[f,g,bound,n] | science | — |  | executable example |
| native.v1.M3DRingSection | M3DRingSection[R,r,h] | science | — |  | executable example |
| native.v1.M3DConvergenceStudy | M3DConvergenceStudy[R,r,h] | science | — |  | executable example |
| native.v1.M3DMeshSection | M3DMeshSection[R,r,h] | science | — |  | executable example |
| native.v1.M3DMeshFaceStations | M3DMeshFaceStations[indices,vertexCount,stationRuns,face,{tMin,tMax}] | science | — |  | executable example |
| native.v1.M3DMeshTopology | M3DMeshTopology[positions,indices] | science | — |  | executable example |
| native.v1.M3DMeshCurvature | M3DMeshCurvature[positions,indices] | science | — |  | executable example |
| native.v1.M3DMeshFaceCurvature | M3DMeshFaceCurvature[positions,indices,face] | science | — |  | executable example |
| native.v1.M3DMeshHeat | M3DMeshHeat[positions,indices,{vertex,time}] | science | — |  | executable example |
| native.v1.M3DMeshPath | M3DMeshPath[positions,indices,{source,target}] | science | — |  | executable example |
| native.v1.M3DMeshHarmonic | M3DMeshHarmonic[positions,indices,{zeroPin,unitPin}] | science | — |  | executable example |
| native.v1.M3DMeshDistance | M3DMeshDistance[positions,indices,{source,target,timeFactor}] | science | — |  | executable example |
| native.v1.M3DMeshContour | M3DMeshContour[positions,indices,{zeroPin,unitPin,level}] | science | — |  | executable example |
| native.v1.M3DMeshAreaProfile | M3DMeshAreaProfile[positions,indices,{zeroPin,unitPin,intervals}] | science | — |  | executable example |
| native.v1.M3DMeshSplit | M3DMeshSplit[positions,indices,{zeroPin,unitPin,level}] | science | — |  | executable example |
| native.v1.M3DMeshExtract | M3DMeshExtract[positions,indices,{zeroPin,unitPin,count,band}] | science | — |  | executable example |
| native.v1.M3DMeshMirror | M3DMeshMirror[positions,indices,{nx,ny,nz,offset}] | science | — |  | executable example |
| native.v1.M3DMeshBands | M3DMeshBands[positions,indices,{zeroPin,unitPin,count}] | science | — |  | executable example |
| native.v1.M3DSolidBoolean | M3DSolidBoolean[positionsA,indicesA,positionsB,indicesB,{op,budget}] | science | — |  | executable example |
| native.v1.M3DSolidValidity | M3DSolidValidity[positions,indices,budget] | science | — |  | executable example |
| native.v1.M3DMeshDiagnostics | M3DMeshDiagnostics[positions,indices,{budget,bvh,containment}] | science | — |  | executable example |
| native.v1.M3DMeshGeometry | M3DMeshGeometry[positions,indices,budget] | science | — |  | executable example |
| native.v1.M3DClosedMeshVolume | M3DClosedMeshVolume[positions,indices,normal,slabs] | science | — |  | executable example |
| native.v1.M3DAdaptiveVolume | M3DAdaptiveVolume[surface,normal,{initial,budget,threshold}] | science | — |  | executable example |
| native.v1.M3DSectionProfile | M3DSectionProfile[surface,normal,slabs] | science | — |  | executable example |
| native.v1.M3DSectionVolume | M3DSectionVolume[surface,normal,slabs] | science | — |  | executable example |
| native.v1.M3DPlaneSection | M3DPlaneSection[surface,normal,distance] | science | — |  | executable example |
| native.v1.M3DSectionArea | M3DSectionArea[section] | science | — |  | executable example |
| native.v1.M3DSectionLength | M3DSectionLength[section] | science | — |  | executable example |
| native.v1.M3DSectionContours | M3DSectionContours[section] | science | — |  | executable example |
| native.v1.M3DSectionSweep | M3DSectionSweep[surface,normal,{min,max,step}] | science | — |  | executable example |
| native.v1.M3DCubicStudy | M3DCubicStudy[a,b,x,y] | science | — |  | executable example |
| native.v1.M3DRotationStudy | M3DRotationStudy[radius,orientation,n] | science | — |  | executable example |
| native.v1.M3DRingProfile | M3DRingProfile[R,r,n] | science | — |  | executable example |
| native.v1.M3DTorusMeshStudy | M3DTorusMeshStudy[R,r,n] | science | — |  | executable example |
| native.v1.M3DTorusSweep | M3DTorusSweep[minR,maxR,r,count] | science | — |  | executable example |
| native.v1.Grad | Grad[field,{x,y,z}] | science | — |  | executable example |
| native.v1.Div | Div[field,{x,y,z}] | science | — |  | executable example |
| native.v1.Curl | Curl[field,{x,y,z}] | science | — |  | executable example |
| native.v1.Laplacian | Laplacian[field,{x,y,z}] | science | — |  | executable example |
| native.v1.M3DHomology | M3DHomology[triangles] | science | — |  | executable example |
| native.v1.M3DBettiNumbers | M3DBettiNumbers[triangles] | science | — |  | executable example |
| native.v1.M3DEulerCharacteristic | M3DEulerCharacteristic[triangles] | science | — |  | executable example |
| native.v1.GCD | GCD[a,b] | science | — |  | executable example |
| native.v1.LCM | LCM[a,b] | science | — |  | executable example |
| native.v1.M3DQubitTomography | M3DQubitTomography[rho,shots,seed] | science | — |  | executable example |
| native.v1.M3DPairTomography | M3DPairTomography[rho,shots,seed] | science | — |  | executable example |
| native.v1.M3DQubitChannel | M3DQubitChannel[rho,model,p,target] | science | — |  | executable example |
| native.v1.M3DMeasure | M3DMeasure[rho,axis,target,shots,seed] | science | — |  | executable example |
| native.v1.M3DDensityMatrix | M3DDensityMatrix[state] | science | — |  | executable example |
| native.v1.M3DPartialTrace | M3DPartialTrace[rho,dA,keep] | science | — |  | executable example |
| native.v1.M3DEvolveState | M3DEvolveState[H,state,time] | science | — |  | executable example |
| native.v1.Eigensystem | Eigensystem[H] | science | — |  | executable example |
| native.v1.Eigenvectors | Eigenvectors[H] | science | — |  | executable example |
| native.v1.MatrixExp | MatrixExp[H] | science | — |  | executable example |
| native.v1.M3DMetricTensor | M3DMetricTensor[surface,{u,v}] | surfaceStudy | — |  | executable example |
| native.v1.M3DFundamentalForms | M3DFundamentalForms[surface,{u,v}] | surfaceStudy | — |  | executable example |
| native.v1.M3DPrincipalDirections | M3DPrincipalDirections[surface,{u,v}] | surfaceStudy | — |  | executable example |
| native.v1.M3DPrincipalCurvatures | M3DPrincipalCurvatures[surface,{u,v}] | surfaceStudy | — |  | executable example |
| native.v1.M3DGaussianCurvature | M3DGaussianCurvature[surface,{u,v}] | surfaceStudy | — |  | executable example |
| native.v1.M3DGeodesic | M3DGeodesic[surface,{u,v},{du,dv},duration] | surfaceStudy | — |  | executable example |
| native.v1.M3DSurfaceMeshStudy | M3DSurfaceMeshStudy[surface,side] | surfaceStudy | — |  | executable example |
| native.v1.M3DMeshFrom | M3DMeshFrom[surface,side] | surfaceStudy | — |  | executable example |
| native.v1.M3DRefine | M3DRefine[surface,side] | surfaceStudy | — |  | executable example |
| native.v1.M3DMeshQuality | M3DMeshQuality[surface,side] | surfaceStudy | — |  | executable example |
| native.v1.M3DReport | M3DReport[surface] | surfaceStudy | — |  | executable example |
| native.v1.M3DRealPower | M3DRealPower[a,b] | rhStudy | — |  | executable example |
| native.v1.M3DComplexPower | M3DComplexPower[{a,b},{x,y},k] | rhStudy | — |  | executable example |
| native.v1.M3DDirichletTerm | M3DDirichletTerm[n,{sigma,t}] | rhStudy | — |  | executable example |
| native.v1.M3DDirichletPartialSum | M3DDirichletPartialSum[n,{sigma,t}] | rhStudy | — |  | executable example |
| native.v1.M3DDirichletTail | M3DDirichletTail[n,{sigma,t},tolerance,budget] | rhStudy | — |  | executable example |
| native.v1.M3DDirichletEta | M3DDirichletEta[{sigma,t},n] | rhStudy | — |  | executable example |
| native.v1.M3DZeta | M3DZeta[{sigma,t},budget] | rhStudy | — |  | executable example |
| native.v1.M3DComplexSample | M3DComplexSample[expression,{re,im}] | rhStudy | — |  | executable example |
| native.v1.M3DHardyZ | M3DHardyZ[t,budget] | rhStudy | — |  | executable example |
| native.v1.M3DZetaZeroCandidate | M3DZetaZeroCandidate[lo,hi,intervals,budget] | rhStudy | — |  | executable example |
| native.v1.M3DEulerProduct | M3DEulerProduct[{sigma,t},cutoff,selectedPrime] | rhStudy | — |  | executable example |
| native.v1.M3DZetaSymmetry | M3DZetaSymmetry[{sigma,t},budget] | rhStudy | — |  | executable example |
| native.v1.M3DPrimeChebyshev | M3DPrimeChebyshev[x] | rhStudy | — |  | executable example |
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
| native.v1.SetDelayed | SetDelayed[f[x_],e] | session | — | WL018 | program example |
| native.v1.Pattern | Pattern[s,Blank[]] | session | — | WL019 | program example |
| native.v1.Blank | Blank[] | session | — | WL020 | program example |
| native.v1.Hold | Hold[e] | session | — | WL021 | program example |
| native.v1.RuleDelayed | RuleDelayed[p,e] | session | — | WL022 | program example |
| native.v1.Clear | Clear[s] | session | — | WL023 | program example |
| native.v1.Module | Module[{s=v},e] | session | — | WL024 | program example |
| native.v1.Part | Part[a,i] | session | — | WL025 | program example |
| native.v1.Head | Head[e] | session | — | WL027 | program example |
| native.v1.Table | Table[e,{i,m,n}] | session | — | WL028 | program example |
| native.v1.Map | Map[f,a] | session | — | WL029 | program example |
| native.v1.Circle | Circle[center,radius] | session | — | WL058 | program example |
| native.v1.RGBColor | RGBColor[r,g,b] | session | — | WL060 | program example |
| native.v1.Opacity | Opacity[a] | session | — | WL061 | program example |
| native.v1.MatrixRank | MatrixRank[m] | session | — |  | program example |
| native.v1.Limit | Limit[Sin[x]/x,x->0] | session | — | WL044 | program example |
| native.v1.Sum | Sum[e,{i,m,n}] | session | — | WL045 | program example |
| native.v1.NIntegrate | NIntegrate[e,{x,a,b}] | session | — | WL043 | program example |
| native.v1.Solve | Solve[eq,x,domain] | session | — | WL039,WL040 | program example |
| native.v1.FullSimplify | FullSimplify[e,assumptions] | session | — | WL038 | program example |
| native.v1.Cancel | Cancel[p/q] | session | — |  | program example |
| native.v1.Together | Together[p/q+r/s] | session | — |  | program example |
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
