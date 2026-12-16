"""Offline smoke tests for the shipped trusted data. Never sympify arbitrary user input."""
import pathlib,json,math,sys
import numpy as np
import sympy as sp
from itertools import product
sys.path.insert(0,str(pathlib.Path(__file__).parent.parent))
from native_reference_batch12 import funcs,locals_
p=pathlib.Path(__file__).parent
d=json.loads((p/'surface-catalog.json').read_text())
results=[]
for row in d['surfaces']:
    rid=row['id']; params=row['parameters']; reps=row['representations']
    S={k:sp.Symbol(k,real=True) for k in ['x','y','z','u','v',*params]}
    loc={**S,'pi':sp.pi,'abs':sp.Abs,'sign':sp.sign,**locals_}
    def parse(x):
        e=sp.sympify(x,locals=loc)
        if not e.free_symbols.issubset(set(S.values())):raise ValueError(f'Undeclared symbol {e.free_symbols-set(S.values())}')
        return e
    expressions=[{k:parse(v) for k,v in rep['expressions'].items()} for rep in reps]
    scenarios=[('default',{})]+[(q['name'],q['values']) for q in row['presets']]
    for name,over in scenarios:
        vals={k:v['default'] for k,v in params.items()};vals.update(over)
        sub={S[k]:v for k,v in vals.items()}
        check={'surfaceId':rid,'preset':name,'finiteSamples':0,'implicitChecks':0,'curvatureChecks':0,'seamChecks':0,'rankDegenerateSamples':0,'maxScaledResidual':0.,'maxCurvatureError':0.,'status':'PASS','errors':[]}
        def assert_pass(x,msg):
            if not x:check['status']='FAIL';check['errors'].append(msg)
        def value(e):return float(sp.N(e.subs(sub)))
        def lamb(e,variables):return sp.lambdify([S[k] for k in variables],e.subs(sub),modules=[funcs,'numpy'])
        residuals={}
        for i,r in enumerate(reps):
            if r['kind']=='implicit':
                F=expressions[i]['F'].subs(sub)
                fn=lamb(F,['x','y','z'])
                terms=[lamb(e,['x','y','z']) for e in sp.Add.make_args(sp.expand(F))]
                residuals[i]=(fn,terms)
        def residual(i,xyz):
            f,terms=residuals[i]
            raw=abs(float(f(*xyz)));scale=max(1.,sum(abs(float(t(*xyz))) for t in terms))
            err=raw/scale;check['maxScaledResidual']=max(check['maxScaledResidual'],err);check['implicitChecks']+=1
            assert_pass(np.isfinite(err) and err<1e-8,f'Implicit residual {err:g} at {xyz}')
        ref=row.get('curvatureReference',{}).get('expressions',{})
        for i,r in enumerate(reps):
            if r['kind']=='implicit':
                for w in r.get('witnesses',[]):
                    xyz=[value(parse(w[k])) for k in ['x','y','z']]
                    residual(i,xyz)
                    if i==0 and ref:
                        F=expressions[i]['F'].subs(sub);var=['x','y','z']
                        G=sp.Matrix([sp.diff(F,S[k]) for k in var]);hess=sp.hessian(F,[S[k] for k in var])
                        g=np.asarray(lamb(G,var)(*xyz),dtype=float).reshape(3);h=np.asarray(lamb(hess,var)(*xyz),dtype=float)
                        norm=np.linalg.norm(g)
                        if norm<1e-9:check['rankDegenerateSamples']+=1;continue
                        H=-(norm**2*np.trace(h)-g@h@g)/(2*norm**3)
                        if 'H' in ref:
                            expected=value(parse(ref['H']));err=abs(H-expected)
                            check['curvatureChecks']+=1;check['maxCurvatureError']=max(check['maxCurvatureError'],err)
                            assert_pass(err<1e-7*max(1.,abs(expected)),f'Implicit H {H} expected {expected}')
                continue
            variables=r['variables']; U,V=variables
            if r['kind']=='height':X=sp.Matrix([S['x'],S['y'],expressions[i]['z']])
            else:X=sp.Matrix([expressions[i][k] for k in ['x','y','z']])
            f=lamb(X,variables)
            def point(uv):return np.asarray(f(*uv),dtype=float).reshape(3)
            axes=[r['plotDomain'][k] for k in variables];bounds=[(value(parse(ax['min'])),value(parse(ax['max']))) for ax in axes]
            assert_pass(all(lo<hi for lo,hi in bounds),'Invalid chart interval')
            if i==0 and ref:
                # Derivative-based curvature, evaluated independently of closed-form reference.
                D=[X.diff(S[U]),X.diff(S[V]),X.diff(S[U],2),X.diff(S[U]).diff(S[V]),X.diff(S[V],2)]
                df=[lamb(e,variables) for e in D]
                rf={k:lamb(parse(v),variables) for k,v in ref.items()}
            for uv in product(*[np.linspace(lo+(hi-lo)*.071,hi-(hi-lo)*.093,5) for lo,hi in bounds]):
                try:
                    xyz=point(uv);check['finiteSamples']+=1
                    assert_pass(np.all(np.isfinite(xyz)),f'Nonfinite sample {uv}')
                    for j in residuals:residual(j,xyz)
                    if i==0 and ref:
                        xu,xv,xuu,xuv,xvv=[np.asarray(ff(*uv),dtype=float).reshape(3) for ff in df]
                        cross=np.cross(xu,xv);norm=np.linalg.norm(cross)
                        if norm<1e-8:check['rankDegenerateSamples']+=1;continue
                        N=cross/norm; E=xu@xu;F=xu@xv;G=xv@xv;L=xuu@N;M=xuv@N;N2=xvv@N;den=E*G-F**2
                        actual={'K':(L*N2-M*M)/den,'H':(E*N2-2*F*M+G*L)/(2*den)}
                        for k,fun in rf.items():
                            expected=float(fun(*uv));err=abs(actual[k]-expected);check['curvatureChecks']+=1
                            check['maxCurvatureError']=max(check['maxCurvatureError'],err)
                            assert_pass(np.isfinite(err) and err<2e-7*max(1.,abs(expected)),f'{k}={actual[k]:.6g}; expected {expected:.6g} at {uv}')
                except Exception as exc:assert_pass(False,f'Sample evaluation failed: {exc}')
            for j,ax in enumerate(axes):
                if not ax['periodic']:continue
                for other in np.linspace(*bounds[1-j],5):
                    uv1=[0.,0.];uv2=[0.,0.];uv1[j],uv2[j]=bounds[j];uv1[1-j]=uv2[1-j]=other
                    check['seamChecks']+=1
                    try:assert_pass(np.linalg.norm(point(uv1)-point(uv2))<1e-7*max(1.,np.linalg.norm(point(uv1))),'Periodic seam point mismatch')
                    except Exception as exc:assert_pass(False,f'Seam error {exc}')
            if rid in ['mobius-strip','klein-bottle'] and i==0:
                for v in np.linspace(*bounds[1],5):
                    check['seamChecks']+=1;assert_pass(np.linalg.norm(point((bounds[0][1],v))-point((bounds[0][0],-v)))<1e-7,'Twisted seam mismatch')
        # Special exact observations; not exhaustive topology certification.
        if rid=='cayley-nodal-cubic':
            F=expressions[0]['F'];G=sp.Matrix([sp.diff(F,S[k]) for k in ['x','y','z']])
            for xyz in product([-1,1],repeat=3):
                if math.prod(xyz)!=-1:continue
                residual(0,xyz);assert_pass(all(a==0 for a in G.subs(dict(zip([S['x'],S['y'],S['z']],xyz)))),'Node gradient != 0')
        results.append(check)
summary={'datasetId':d['datasetId'],'surfaceCount':len(d['surfaces']),'scenarioCount':len(results),'pass':sum(c['status']=='PASS' for c in results),'fail':sum(c['status']=='FAIL' for c in results),'samplePoints':sum(c['finiteSamples'] for c in results),'implicitChecks':sum(c['implicitChecks'] for c in results),'curvatureChecks':sum(c['curvatureChecks'] for c in results),'seamChecks':sum(c['seamChecks'] for c in results),'method':'SymPy parsing; 5x5 interior samples per chart and preset, scaled implicit residuals, implicit witnesses, independent first/second fundamental form curvature comparisons where analytical reference is provided, periodic/twisted seam point checks. No global proof, contour completeness, singularity or topology qualification, mesh welding, source-image transcription, or Math3D runtime test.','cases':results}
(p/'verification-report.json').write_text(json.dumps(summary,indent=2)+'\n')
print(json.dumps({k:v for k,v in summary.items() if k!='cases'},indent=2))
for c in results:
 if c['status']=='FAIL':print(c['surfaceId'],c['preset'],c['errors'][:5], 'total errors',len(c['errors']))
sys.exit(bool(summary['fail']))
