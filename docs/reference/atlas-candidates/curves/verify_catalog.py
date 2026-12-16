"""Offline smoke tests for the shipped, reviewed catalogue. Never parse untrusted user input with sympify."""
import json, math, sys
from pathlib import Path
import numpy as np
import sympy as sp
sys.path.insert(0,str(Path(__file__).parent.parent))
from native_reference_batch12 import funcs,locals_

path=Path(__file__).parent
data=json.loads((path/'curve-catalog.json').read_text())
results=[]
for row in data['curves']:
    rid=row['id']; params=row['parameters']; reps=row['representations']
    names=list(params)+['x','y','t','theta']
    S={k:sp.Symbol(k,real=True) for k in names}
    loc={**S,'pi':sp.pi,'abs':sp.Abs,'sign':sp.sign,'Mod':sp.Mod,'sinc':sp.sinc,'si':sp.Si,'ci':sp.Ci,'besselj0':lambda z:sp.besselj(0,z),**locals_}
    def parse(x):
        e=sp.sympify(x,locals=loc)
        if not e.free_symbols.issubset(set(S.values())): raise ValueError(f'Undeclared symbol {e.free_symbols-set(S.values())}')
        return e
    ep=[{k:parse(v) for k,v in r['expressions'].items()} for r in reps]
    scenarios=[('default',{})]+[(p['name'],p['values']) for p in row['presets']]
    for name,over in scenarios:
        vals={k:v['default'] for k,v in params.items()}; vals.update(over)
        sub={S[k]:v for k,v in vals.items()}
        def calc(e):
            e=e.subs(sub)
            return float(sp.lambdify([],e,modules=[funcs,"mpmath"])()) if rid in ["elastica-jacobi-half","skipping-rope-jacobi","circular-coil-flux-line"] else float(sp.N(e))
        def value(e,updates): return calc(e.subs({S[k]:v for k,v in updates.items()}))
        check={'curveId':rid,'preset':name,'finiteSamples':0,'implicitChecks':0,'maxScaledResidual':0.,'closureCheck':'not_applicable','status':'PASS','errors':[]}
        def assert_pass(x,msg):
            if not x: check['status']='FAIL';check['errors'].append(msg)
        for i,r in enumerate(reps):
            if r['kind']=='implicit':
                for w in r.get('witnesses',[]):
                    x,y=calc(parse(w['x'])),calc(parse(w['y']))
                    residual=abs(value(ep[i]['F'],{'x':x,'y':y}))
                    assert_pass(residual<1e-8,'Implicit witness residual '+str(residual));check['implicitChecks']+=1
                continue
            var=r['variable']
            def point(z):
                if r['kind']=='explicit': return z,value(ep[i]['y'],{var:z})
                if r['kind']=='parametric': return value(ep[i]['x'],{var:z}),value(ep[i]['y'],{var:z})
                rr=value(ep[i]['r'],{var:z}); return rr*math.cos(z),rr*math.sin(z)
            for interval in r['plotIntervals']:
                a,b=(calc(parse(interval[k])) for k in ('min','max'))
                assert_pass(a<b,f'Invalid interval {a},{b}')
                # Avoid endpoints to test open intervals and removable-limit handling separately.
                for z in np.linspace(a+(b-a)*0.037,b-(b-a)*0.043,23):
                    if rid=='focus-conic' and abs(1+vals['e']*math.cos(z))<1e-8: continue
                    try:
                        x,y=point(float(z))
                        assert_pass(math.isfinite(x) and math.isfinite(y),'Nonfinite point')
                        check['finiteSamples']+=1
                        if not (math.isfinite(x) and math.isfinite(y)):continue
                        for j,other in enumerate(reps):
                            if other['kind']!='implicit':continue
                            f=ep[j]['F'].subs(sub)
                            v=abs(value(f,{'x':x,'y':y}))
                            # Scale by absolute values of additive terms, preventing large-coordinate cancellation.
                            scale=max(1.,sum(abs(value(q,{'x':x,'y':y})) for q in sp.Add.make_args(sp.expand(f))))
                            rr=v/scale;check['maxScaledResidual']=max(check['maxScaledResidual'],rr)
                            check['implicitChecks']+=1;assert_pass(rr<1e-8,f'Implicit residual {rr:.3g} at {z:.6g}')
                    except Exception as exc:assert_pass(False,f'Point evaluation failed: {exc}')
            if i==0 and row['closure']=='closed' and len(r.get('plotIntervals',[]))==1:
                interval=r['plotIntervals'][0];a,b=(calc(parse(interval[k])) for k in ('min','max'))
                try:
                    p,q=point(a),point(b)
                    check['closureCheck']='PASS' if math.dist(p,q)<1e-7*max(1.,math.hypot(*p),math.hypot(*q)) else 'FAIL'
                    assert_pass(check['closureCheck']=='PASS','Trace endpoints differ')
                except Exception as exc:assert_pass(False,f'Closure failure: {exc}')
        if rid=='cochleoid':assert_pass(abs(value(ep[0]['r'],{'theta':0})-vals['a'])<1e-9,'sinc limit')
        if rid=='circle':
            assert_pass(abs(vals['a']-value(ep[0]['x'],{'t':0}))<1e-9,'Circle radius')
        results.append(check)
summary={'datasetId':data['datasetId'],'curveCount':len(data['curves']),'scenarioCount':len(results),'pass':sum(c['status']=='PASS' for c in results),'fail':sum(c['status']=='FAIL' for c in results),'samplePoints':sum(c['finiteSamples'] for c in results),'implicitChecks':sum(c['implicitChecks'] for c in results),'closureChecks':sum(c['closureCheck']=='PASS' for c in results),'method':'SymPy parse and numeric formula sampling at defaults/presets; pointwise implicit residual and endpoint checks; finite plot interval interiors only. Not a proof of set equality, exhaustive topology, source image transcription, or Math3D runtime test.','cases':results}
(path/'verification-report.json').write_text(json.dumps(summary,indent=2)+'\n')
print(json.dumps({k:v for k,v in summary.items() if k!='cases'},indent=2))
for c in results:
 if c['status']=='FAIL':print(c)
sys.exit(bool(summary['fail']))
