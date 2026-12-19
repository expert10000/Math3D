(* Fixed Bell mixtures plus an asymmetric product state to detect swapped subsystems. *)
bell = {1,0,0,-I}/Sqrt[2];
projector[v_] := Outer[Times,v,Conjugate[v]];
grid = {0,1/3,1/2,2/3,1};
states = Append[Table[(1-p) projector[bell]+p IdentityMatrix[4]/4,{p,grid}],
  projector[{1,0,I,0}/Sqrt[2]]];
asTensor[r_] := ArrayReshape[r,{2,2,2,2}];
keepA[r_] := TensorContract[asTensor[r],{{2,4}}];
keepB[r_] := TensorContract[asTensor[r],{{1,3}}];
partial[r_] := ArrayReshape[Transpose[asTensor[r],{1,4,3,2}],{4,4}];
entropy[r_] := -Total[(# Log[2,#]& /@ Select[Eigenvalues[r],Positive])];
pack[array_] := Flatten[({Re[#],Im[#]}& /@ Flatten[array])];
eigs = Sort[Eigenvalues[partial[#]]]& /@ states;
series = <|"joint" -> pack[states],"reducedA" -> pack[keepA /@ states],"reducedB" -> pack[keepB /@ states],
  "purity" -> (Tr[#.#]& /@ states),"entropy" -> (entropy /@ states),
  "mutualInformation" -> ((entropy[keepA[#]]+entropy[keepB[#]]-entropy[#])& /@ states),
  "partialSpectrum" -> Flatten[eigs],"negativity" -> ((Total[Abs[#]]-1)/2& /@ eigs)|>;
wire = <|"version" -> 1,"fixture" -> "Bell-noise/product","basis" -> {"00","01","10","11"},
  "digits" -> Floor[$MachinePrecision],"grid" -> N[grid],"series" -> Map[N,series]|>;
Print["MATH3D_DENSITY " <> ExportString[wire,"RawJSON","Compact" -> True]];
