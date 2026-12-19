(* D-26. Closed-form outputs, independent of Native Kraus expansion and tomography solvers.
   Channel order: dephasing, amplitude damping, depolarization. *)
grid = {0, 1/4, 1};
steps = Tuples[{Range[3],grid}];
probe[k_,p_,choi_] := Module[{diag,coherence,phase},
  phase = If[choi,1,I];
  diag = Switch[k,
    1,{1/2,0,0,1/2},
    2,If[choi,{1,p,0,1-p},{1,0,p,1-p}]/2,
    3,{2-p,p,p,2-p}/4];
  coherence = phase If[k==2,Sqrt[1-p],1-p]/2;
  ReplacePart[DiagonalMatrix[diag],{{1,4}->coherence,{4,1}->Conjugate[coherence]}]
];
transfer[k_,p_] := Module[{diag},
  diag = Switch[k,1,{1-p,1-p,1},2,{Sqrt[1-p],Sqrt[1-p],1-p},3,ConstantArray[1-p,3]];
  Join[Flatten[DiagonalMatrix[diag]],{0,0,If[k==2,p,0]}]
];
(* X,Y,Z plus counts out of 10. The second raw Bloch vector lies outside the ball. *)
single[plus_] := Module[{v=plus/5-ConstantArray[1,3]},
  (IdentityMatrix[2]+(v/Max[1,Norm[v]]).Table[PauliMatrix[i],{i,3}])/2
];
(* XY=YX=-1, ZZ=1. The second table gives XX=YY=ZZ=1, so the raw
   inversion is Swap/2 and its nearest density matrix is the symmetric projector / 3. *)
swap = IdentityMatrix[4][[{1,3,2,4}]];
bell = probe[1,0,False];
pack[array_] := Flatten[({Re[#],Im[#]}& /@ Flatten[array])];
series = <|
  "channel" -> pack[probe[#[[1]],#[[2]],False]& /@ steps],
  "choi" -> pack[probe[#[[1]],#[[2]],True]& /@ steps],
  "transfer" -> Flatten[transfer @@@ steps],
  "single" -> pack[single /@ {{8,6,7},{10,10,10}}],
  "inversion" -> pack[{bell,swap/2}],
  "fitted" -> pack[{bell,(IdentityMatrix[4]+swap)/6}]|>;
wire = <|"version"->1,"fixture"->"local-channels/Pauli-fits","basis"->{"00","01","10","11"},
  "digits"->Floor[$MachinePrecision],"grid"->N[grid],"series"->Map[N,series]|>;
Print["MATH3D_CHANNELS " <> ExportString[wire,"RawJSON","Compact"->True]];
