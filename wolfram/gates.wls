(* D-28. Evolve exact kets instead of updating density matrices. *)
h = HadamardMatrix[2];
cx = IdentityMatrix[4][[{1,2,4,3}]];
phase = DiagonalMatrix[{1,I}];
gates = {KroneckerProduct[h,IdentityMatrix[2]],cx,KroneckerProduct[IdentityMatrix[2],phase]};
kets = FoldList[(#2 . #1)&,UnitVector[4,1],gates];
projector[v_] := Outer[Times,v,Conjugate[v]];
pack[a_] := Flatten[({Re[#],Im[#]}& /@ Flatten[a])];
up = projector[{1,0}]; down = projector[{0,1}];
y = projector[{1,I}/Sqrt[2]]; mixed = IdentityMatrix[2]/2;
(* Exact eigenvalues of the product give the squared Uhlmann fidelity. *)
fid[a_,b_] := Total[Sqrt[Eigenvalues[a . b]]]^2;
fidelities = {fid[up,down],fid[y,mixed],fid[y,y],
  fid[DiagonalMatrix[{9,1}/10],DiagonalMatrix[{1,9}/10]],fid[mixed,mixed]};
commands = Flatten[{N[Pi],Dot[{1,2},{3,4}],Det[{{1,2},{3,4}}],Transpose[{{1,2},{3,4}}],
  LinearSolve[{{2,0},{0,3}},{4,9}],Inverse[{{2,0},{0,4}}],IdentityMatrix[2],
  MatrixPower[HadamardMatrix[2],2],cx . KroneckerProduct[HadamardMatrix[2],IdentityMatrix[2]] . UnitVector[4,1]}];
series = <|"stages"->pack[projector /@ kets],"fidelity"->fidelities,"commands"->commands|>;
wire = <|"version"->1,"fixture"->"H-CNOT-S/commands","basis"->{"00","01","10","11"},
  "digits"->Floor[$MachinePrecision],"grid"->{0,1,2,3},"series"->Map[N,series]|>;
Print["MATH3D_GATES " <> ExportString[wire,"RawJSON","Compact"->True]];
