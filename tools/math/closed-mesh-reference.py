#!/usr/bin/env python3
"""Independent oriented-edge integral reference; run via sage -python or Python.
The Python control is explicitly labelled python, never Sage."""
import argparse
import hashlib
import json
import math
import struct
import sys
from pathlib import Path

METHOD = "math3d.closed-mesh-reference/1"
def calculate(request, provider="python"):
    if request.get("method") != METHOD:
        raise ValueError("Unsupported request")
    p, f = request["mesh"]["positions"], request["mesh"]["indices"]
    if not (3 <= len(p) <= 30000 and len(p)%3 == 0 and 3 <= len(f) <= 30000 and len(f)%3 == 0):
        raise ValueError("Invalid mesh counts")
    if not all(type(x) in (float,int) and math.isfinite(x) and abs(x)<=1e9 for x in p) or not all(type(i) is int and 0<=i<len(p)//3 for i in f):
        raise ValueError("Invalid mesh")
    checksum = "sha256:"+hashlib.sha256(struct.pack("<II",len(p),len(f))+struct.pack(f"<{len(p)}d",*p)+struct.pack(f"<{len(f)}I",*f)).hexdigest()
    if checksum != request["meshChecksum"]:
        raise ValueError("Mesh checksum mismatch")
    samples=request["samples"]
    if len(samples) not in (16,32,64):
        raise ValueError("Unsupported sample count")
    origin=request["origin"]
    normal=request["direction"]
    if len(origin)!=3 or len(normal)!=3 or not all(math.isfinite(x) for x in origin+normal) or abs(math.hypot(*normal)-1)>1e-12:
        raise ValueError("Invalid plane frame")
    for s in samples:
        if not all(type(s[k]) in (int,float) and math.isfinite(s[k]) for k in ("distance","upper","width")) or s["width"]<=0:
            raise ValueError("Invalid sample")
    if provider=="sage":
        from sage.all import RDF, matrix, vector
        from sage.version import version
        make=lambda x:vector(RDF,list(x))
        dot=lambda a,b:float(a.dot_product(b))
        cross=lambda a,b:a.cross_product(b)
        determinant=lambda a,b,c:float(matrix(RDF,[a,b,c]).det())
    else:
        version=sys.version.split()[0]
        make=lambda x:tuple(x)
        dot=lambda a,b:math.fsum(x*y for x,y in zip(a,b))
        cross=lambda a,b:make((a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]))
        determinant=lambda a,b,c:dot(a,cross(b,c))
    sub=lambda a,b:make(x-y for x,y in zip(a,b))
    lerp=lambda a,b,t:make(x+(y-x)*t for x,y in zip(a,b))
    n=make(normal)
    points=[make(p[i+j]-origin[j] for j in range(3)) for i in range(0,len(p),3)]
    tris=[tuple(points[f[i+j]] for j in range(3)) for i in range(0,len(f),3)]
    signed=math.fsum(determinant(a,b,c)/6 for a,b,c in tris)
    prepared=[(t,[dot(n,a) for a in t],cross(n,cross(sub(t[1],t[0]),sub(t[2],t[0])))) for t in tris]
    rows=[]
    for sample in samples:
        d=sample["distance"]
        areas=[]; lengths=[]; ambiguous=False
        for tri,heights,tangent in prepared:
            h=[v-d for v in heights]
            eps=32*sys.float_info.epsilon*max(1,abs(d),*(abs(x) for x in heights))
            # Deliberately withhold vertex/edge contact instead of double counting a shared edge.
            if any(abs(x)<=eps for x in h):
                ambiguous=True;break
            ends=[lerp(tri[j],tri[(j+1)%3],h[j]/(h[j]-h[(j+1)%3])) for j in range(3) if (h[j]<0)!=(h[(j+1)%3]<0)]
            if not ends: continue
            if len(ends)!=2: ambiguous=True;break
            a,b=ends
            if dot(sub(b,a),tangent)<0: a,b=b,a
            areas.append(dot(n,cross(a,b))/2)
            lengths.append(math.hypot(*sub(b,a)))
        area=math.fsum(areas)
        rows.append({**sample,"area":None if ambiguous or area<0 else area,"perimeter":None if ambiguous else math.fsum(lengths)})
    return {"method":METHOD,"provider":provider,"version":str(version),"algorithm":"oriented-edge-integral/1","meshChecksum":checksum,"planId":request["planId"],"signedVolume":signed,"rows":rows}

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--provider",choices=["sage","python"],required=True)
    parser.add_argument("request",type=Path);parser.add_argument("receipt",type=Path)
    args=parser.parse_args()
    if args.request.stat().st_size>2500000:raise ValueError("Oversized request")
    result=calculate(json.loads(args.request.read_text(encoding="utf-8")),args.provider)
    with args.receipt.open("x",encoding="utf-8") as out:
        json.dump(result,out,allow_nan=False,indent=2)
if __name__=="__main__":main()
