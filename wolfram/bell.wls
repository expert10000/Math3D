(* D-27. Use exact density operators and independent spin projectors.
   No command text or data from the renderer is evaluated here. *)
q = 1/Sqrt[2];
grid = {0,1-q,1/2,2/3,1};
projector[v_] := Outer[Times,v,Conjugate[v]];
states = Join[Table[(1-p) projector[{q,0,0,-I q}]+p IdentityMatrix[4]/4,{p,grid}],
  projector /@ {{0,q,-q,0},{3/5,0,0,4 I/5},{0,1,0,0}}];
sigma = Table[PauliMatrix[k],{k,3}];
tensor[r_] := Table[Tr[r . KroneckerProduct[u,v]],{u,sigma},{v,sigma}];
settings = Tuples[{{{1,0,0},{0,0,1}},{{0,-q,q},{0,-q,-q}}}];
spin[v_,s_] := (IdentityMatrix[2]+s (v . sigma))/2;
joint[r_,axes_] := Flatten[Table[Tr[r . KroneckerProduct[spin[First[axes],a],spin[Last[axes],b]]],
  {a,{1,-1}},{b,{1,-1}}]];
probabilities = Table[joint[r,axes],{r,states},{axes,settings}];
scores = ({1,1,1,-1} . (# . {1,-1,-1,1}))& /@ probabilities;
tensors = tensor /@ states;
maximum[t_] := 2 Norm[Take[PadRight[SingularValueList[N[t]],3],2]];
bounds = maximum /@ tensors;
(* Evaluate independent optimal axes from the left/right singular bases.
   Score with observables on the full state, not the correlation formula. *)
achieved[r_,t_] := Module[{u,d,v,a,ap,b,bp,op},
  {u,d,v} = SingularValueDecomposition[N[t]];
  If[d[[1,1]]==0,Return[0]];
  a = u[[All,1]] . sigma; ap = u[[All,2]] . sigma;
  b = Normalize[v . {d[[1,1]],d[[2,2]],0}] . sigma;
  bp = Normalize[v . {d[[1,1]],-d[[2,2]],0}] . sigma;
  op = KroneckerProduct[a,b+bp]+KroneckerProduct[ap,b-bp];
  Re[Tr[r . op]]
];
flip = KroneckerProduct[PauliMatrix[2],PauliMatrix[2]];
concurrence[r_] := Module[{s},
  s = Sqrt[Eigenvalues[r . flip . Conjugate[r] . flip]];
  Max[0,2 Max[s]-Total[s]]
];
partial[r_] := ArrayReshape[Transpose[ArrayReshape[r,{2,2,2,2}],{1,4,3,2}],{4,4}];
negativity[r_] := (Total[Abs[Eigenvalues[partial[r]]]]-1)/2;
neg = negativity /@ states;
limits = MapThread[{If[#1>2,1-2/#1,0],4 #2/(1+4 #2)}&,{bounds,neg}];
command[t_] := 2*Sqrt[Total[Eigenvalues[Transpose[t] . t, 2]]];
series = <|"tensor"->Flatten[tensors],"joint"->Flatten[probabilities],"signed"->scores,
  "maximum"->bounds,"attained"->MapThread[achieved,{states,tensors}],
  "concurrence"->(concurrence /@ states),"negativity"->neg,
  "limits"->Flatten[limits],"command"->(command /@ N[tensors])|>;
wire = <|"version"->1,"fixture"->"CHSH/spin-flip","basis"->{"00","01","10","11"},
  "digits"->Floor[$MachinePrecision],"grid"->N[grid],"series"->Map[N,series]|>;
Print["MATH3D_BELL " <> ExportString[wire,"RawJSON","Compact"->True]];
