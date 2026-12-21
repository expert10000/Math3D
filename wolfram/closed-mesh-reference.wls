(* wolframscript -file wolfram/closed-mesh-reference.wls request.json receipt.json
   Independent oriented section-edge integral; no source expressions are evaluated. *)
args = Take[$ScriptCommandLine, -2];
If[Length[args] != 2 || !FileExistsQ[args[[1]]] || FileExistsQ[args[[2]]] || FileByteCount[args[[1]]] > 2500000, Exit[2]];
req = Import[args[[1]], "RawJSON"];
If[!AssociationQ[req] || Lookup[req, "method", ""] != "math3d.closed-mesh-reference/1", Exit[2]];
p = req["mesh"]["positions"]; f = req["mesh"]["indices"]; samples = req["samples"];
If[!VectorQ[p, (NumberQ[#] && Im[#] == 0 && Abs[#] <= 10^9)&] || !VectorQ[f, IntegerQ] ||
   !Between[Length[p], {3,30000}] || Mod[Length[p],3]!=0 || !Between[Length[f], {3,30000}] || Mod[Length[f],3]!=0 ||
   Min[f]<0 || Max[f]>=Length[p]/3 || !MemberQ[{16,32,64}, Length[samples]], Exit[2]];
origin=N[req["origin"]]; n=N[req["direction"]];
If[Length[origin]!=3 || Length[n]!=3 || !VectorQ[Join[origin,n],NumberQ] || Abs[Norm[n]-1.]>10^-12, Exit[2]];
(* Check the same little-endian resource representation before measurement.
   If a runtime changes a binary coordinate (e.g. negative zero), refuse the request. *)
tmp=CreateTemporary[];
stream=OpenWrite[tmp,BinaryFormat->True];
If[stream===$Failed,DeleteFile[tmp];Exit[2]];
BinaryWrite[stream,{Length[p],Length[f]},"UnsignedInteger32",ByteOrdering->-1];
BinaryWrite[stream,N[p],"Real64",ByteOrdering->-1];
BinaryWrite[stream,f,"UnsignedInteger32",ByteOrdering->-1];
Close[stream];
actualChecksum="sha256:"<>IntegerString[FileHash[tmp,"SHA256"],16,64];
DeleteFile[tmp];
If[actualChecksum!=req["meshChecksum"],Exit[2]];
pts=(N[#]-origin)& /@ Partition[p,3];
tris=(pts[[#+1]])& /@ Partition[f,3];
signed=Total[Det /@ tris]/6.;
prepared=({#, (#.n), Cross[n,Cross[#[[2]]-#[[1]],#[[3]]-#[[1]]]]}& /@ tris);
measure[s_] := Module[{d=N[s["distance"]],area=0.,length=0.,bad=False,t,h,eps,e,j,k,a,b,tan},
 If[!NumberQ[d] || !NumberQ[s["width"]] || s["width"]<=0 || !NumberQ[s["upper"]], Exit[2]];
 Do[t=item[[1]];h=item[[2]]-d;tan=item[[3]];
   eps=32. $MachineEpsilon Max[1.,Abs[d],Max[Abs[item[[2]]]]];
   If[AnyTrue[h,Abs[#]<=eps&],bad=True;Break[]];
   e={};Do[k=Mod[j,3]+1;If[UnsameQ[h[[j]]<0,h[[k]]<0],AppendTo[e,t[[j]]+(t[[k]]-t[[j]]) h[[j]]/(h[[j]]-h[[k]])]],{j,3}];
   If[Length[e]==0,Continue[]];If[Length[e]!=2,bad=True;Break[]];
   {a,b}=e;If[(b-a).tan<0,{a,b}={b,a}];
   area+=n.Cross[a,b]/2.;length+=Norm[b-a],{item,prepared}];
 Join[s,<|"area"->If[bad||area<0,Null,area],"perimeter"->If[bad,Null,length]|>]];
result=<|"method"->req["method"],"provider"->"wolfram","version"->StringTake[$Version,UpTo[100]],"algorithm"->"oriented-edge-integral/1",
 "meshChecksum"->req["meshChecksum"],"planId"->req["planId"],"signedVolume"->signed,"rows"->(measure /@ samples)|>;
If[Export[args[[2]],result,"RawJSON"]===$Failed,Exit[3]];
