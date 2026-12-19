(* D-29. Contract directly with Bell bras, independently of the Native gate circuit. *)
projector[v_] := Outer[Times,v,Conjugate[v]];
pack[a_] := Flatten[({Re[#],Im[#]}& /@ Flatten[a])];
id = IdentityMatrix[2]; x = PauliMatrix[1]; z = PauliMatrix[3];
ops = {id,x,z,z . x};
phi = {1,0,0,1}/Sqrt[2];
bras = (KroneckerProduct[{Conjugate[KroneckerProduct[id,#] . phi]},id]& /@ ops);
blocks[v_,r_] := With[{joint=KroneckerProduct[projector[v],r]},
  (# . joint . ConjugateTranspose[#]& /@ bras)];
correct[bs_] := Total[MapThread[(#1 . #2 . ConjugateTranspose[#1])&,{ops,bs}]];
score[v_,out_] := Conjugate[v] . out . v;
grid = {0,1/3,2/3,1};
resources = Join[Table[(1-p) projector[phi]+p IdentityMatrix[4]/4,{p,grid}],
  projector /@ {{1,0,0,-I}/Sqrt[2],{1,0,0,0},{3,0,0,4}/5}];
inputs = {{3,4 I}/5,{1,0},{1,1}/Sqrt[2]};
(* Six signed Pauli eigenstates give the uniform pure-input mean. *)
probes = {{1,0},{0,1},{1,1}/Sqrt[2],{1,-1}/Sqrt[2],{1,I}/Sqrt[2],{1,-I}/Sqrt[2]};
means = Table[Mean[Table[score[v,correct[blocks[v,r]]],{v,probes}]],{r,resources}];
runs = Tuples[{resources,inputs}];
allBlocks = (blocks[Last[#],First[#]]& /@ runs);
outputs = correct /@ allBlocks;
fidelities = MapThread[score,{Last /@ runs,outputs}];
series = <|"outcomes"->Flatten[Map[Tr,allBlocks,{2}]],"blocks"->pack[allBlocks],
  "received"->pack[Total /@ allBlocks],"output"->pack[outputs],
  "fidelity"->fidelities,"mean"->means,"command"->fidelities[[1;;-1;;3]]|>;
wire = <|"version"->1,"fixture"->"teleport/conditional","basis"->{"00","01","10","11"},
  "digits"->Floor[$MachinePrecision],"grid"->N[grid],"series"->Map[N,series]|>;
Print["MATH3D_TELEPORTATION " <> ExportString[wire,"RawJSON","Compact"->True]];
