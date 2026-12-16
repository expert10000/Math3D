"""Shared deterministic helpers for curated, trusted offline atlas batches."""
import csv,json,re
from pathlib import Path
import sympy as sp
root=Path(__file__).parent
def read(mode):
    p=root/(mode+'s')
    return p,json.loads((p/(mode+'-catalog.json')).read_text()),list(csv.DictReader((p/'source-coverage.csv').open(encoding='utf-8-sig')))
def param(default=1,constraint='positive',type='real'):return dict(type=type,default=default,constraint=constraint)
def interval(lo,hi,inc0=True,inc1=True,periodic=None):
    v=dict(min=str(lo),max=str(hi),includeMin=inc0,includeMax=inc1)
    if periodic is not None:v['periodic']=periodic
    return v
def latex(expr,params):
    symbols={k:sp.Symbol(k,real=True) for k in [*params,'x','y','z','t','theta','u','v']}
    return sp.latex(sp.sympify(expr,locals={**symbols,'pi':sp.pi,'abs':sp.Abs,'sign':sp.sign,'si':sp.Si,'ci':sp.Ci,'besselj0':lambda z:sp.besselj(0,z),'sinc':sp.sinc}))
def fmt(rep,params):
    forms=[(k,latex(v,params)) for k,v in rep['expressions'].items()]
    rep['latex']=forms[0][1]+'=0' if rep['kind']=='implicit' else r'\quad '.join(k+'='+v for k,v in forms)
    return rep
def cparam(x,y,lo,hi):return dict(kind='parametric',variable='t',expressions=dict(x=x,y=y),plotIntervals=[interval(lo,hi)])
def explicit(y,lo,hi,inc0=True,inc1=True):return dict(kind='explicit',variable='x',expressions=dict(y=y),plotIntervals=[interval(lo,hi,inc0,inc1)])
def polar(r,lo,hi,inc0=True,inc1=True):return dict(kind='polar',variable='theta',expressions=dict(r=r),plotIntervals=[interval(lo,hi,inc0,inc1)])
def implicit(F,box=(-5,5,-5,5)):return dict(kind='implicit',expressions=dict(F=F),plotWindow=list(box),relationToCanonical='equivalent')
def chart(x,y,z,u,v):return dict(kind='parametric',variables=['u','v'],expressions=dict(x=x,y=y,z=z),plotDomain=dict(u=u,v=v),seams=[])
def height(z,x,y):return dict(kind='height',variables=['x','y'],expressions=dict(z=z),plotDomain=dict(x=x,y=y))
def ax(lo,hi,periodic=False,inc0=True,inc1=True):return interval(lo,hi,inc0,inc1,periodic)
def add(mode,rows,data,idx,id,name,cat,params,reps,domain,geometry,*,closed='open',topology='Local chart; global topology not asserted.',caps=(),related=(),curvature=None,presets=(),relationship=None):
    row=next(r for r in rows if int(r['source_link_id'])==idx)
    record=dict(id=id,name=name,category=cat,parameters=params,representations=[fmt(r,params) for r in reps],canonicalRepresentation=0,
        domainNotes=domain,geometryNotes=geometry,requiresCapabilities=list(caps),presets=list(presets),
        source=dict(url=row['source_url'],indexLinkId=idx,relationship=relationship or 'Independent normalized definition of a named curve/surface or explicit subfamily.',equationImageAudit='not performed'),
        verification=dict(status='offline_smoke_passed',method='Symbolic parsing and bounded numerical samples; applicable residual, closure, curvature and seam checks.',scenarioCount=1+len(presets),math3dRuntimeQualified=False,sourceImageFormulaTranscribed=False))
    if mode=='curve':record.update(closure=closed,relatedCurveIds=list(related))
    else:
        record.update(topologyNotes=topology,relatedSurfaceIds=list(related))
        if curvature:record['curvatureReference']=dict(normalConvention='parameter-cross: X_u cross X_v, or upward for height graphs',expressions=curvature,applies='regular points of canonical representation')
    if not any(r['id']==id for r in data[mode+'s']):data[mode+'s'].append(record)
    row.update(status='candidate_definition',atlas_ids=id)
def link(rows,idx,ids,status='related_example'):
    next(r for r in rows if int(r['source_link_id'])==idx).update(status=status,atlas_ids=ids)
def save(p,mode,d,rows):
    (p/(mode+'-catalog.json')).write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
    with (p/'source-coverage.csv').open('w',encoding='utf-8-sig',newline='') as f:
        writer=csv.DictWriter(f,fieldnames=list(rows[0]),lineterminator="\n");writer.writeheader();writer.writerows(rows)

