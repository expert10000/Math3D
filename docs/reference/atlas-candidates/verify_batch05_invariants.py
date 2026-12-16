"""Independent CA-05/SA-05 bounded construction and approximation checks."""
import json
from pathlib import Path
import math
import mpmath as mp
import numpy as np
import sympy as sp

root=Path(__file__).parent
records={}
for mode in ('curve','surface'):
    data=json.loads((root/(mode+'s')/(mode+'-catalog.json')).read_text())
    records.update({e['id']:e for e in data[mode+'s']})
a,t,u,v,x,y,z=sp.symbols('a t u v x y z',real=True)
symbols=dict(a=a,t=t,u=u,v=v,x=x,y=y,z=z)
def formulas(id):
    e=records[id];r=e['representations'][e['canonicalRepresentation']]
    return {k:sp.sympify(s,locals=symbols) for k,s in r['expressions'].items()}
def curve(id):
    f=formulas(id)
    return sp.Matrix([f['x'],f['y']])
def surface(id):
    f=formulas(id)
    return sp.Matrix([f['x'],f['y'],f['z']])
# Integrate the upper semicircle using x=a*sin(t).
abdank=curve('abdank-quadratrix')
assert sp.simplify(sp.diff(abdank[1],t)-a*sp.cos(t)*sp.diff(abdank[0],t))==0
# Astroid pedal: the foot is on the tangent and its vector is perpendicular to it.
beetle=curve('beetle-astroid-pedal')
astroid=sp.Matrix([a*(2+sp.cos(t)**3),a*(sp.Rational(1,2)+sp.sin(t)**3)])
D=sp.Matrix([-sp.cos(t),sp.sin(t)])
N=sp.Matrix([sp.sin(t),sp.cos(t)])
assert sp.trigsimp(beetle.dot(D))==0
assert sp.trigsimp((astroid-beetle).dot(N))==0
# Sici series: omitted terms bound and independent high precision special functions.
mp.mp.dps=55
sici=curve('sici-series').subs(a,1)
si_ci=[sp.lambdify(t,p,'mpmath') for p in sici]
for i in range(101):
    q=mp.mpf('.2')+mp.mpf('1.8')*i/100
    assert abs(si_ci[0](q)-mp.ci(q))<mp.mpf('1e-10')
    assert abs(si_ci[1](q)-mp.si(q))<mp.mpf('1e-10')
assert mp.mpf(2)**18/(18*mp.factorial(18))<mp.mpf('1e-10')
assert mp.mpf(2)**19/(19*mp.factorial(19))<mp.mpf('1e-10')
# Gaudi chart is ruled and regular everywhere at positive a.
gaudi=surface('gaudi-sinusoidal-conoid')
assert gaudi.diff(v,2)==sp.zeros(3,1)
assert sp.simplify(gaudi.diff(u).cross(gaudi.diff(v))[2]-a**2)==0
# Polynomial and rational/log minimal charts: check conformality, rank and
# derivative against independent complex Weierstrass data on boundaries and interior.
checks=0
for id,lo,hi,vl,vh in [('jeener-enneper-degree-five',-1,1,-1,1),('jorge-meeks-trinoid-patch',-.4,.7,-.7,.7)]:
    P=surface(id).subs(a,1)
    du=sp.lambdify((u,v),P.diff(u),'numpy');dv=sp.lambdify((u,v),P.diff(v),'numpy')
    for U in np.linspace(lo,hi,9):
        for V in np.linspace(vl,vh,9):
            w=complex(U,V); f=1 if id.startswith('jeener') else 1/(w**3-1)**2
            D=f*np.array([1-w**4,1j*(1+w**4),2*w**2])
            A=np.asarray(du(U,V),float).reshape(3); B=np.asarray(dv(U,V),float).reshape(3)
            assert np.allclose(A,D.real,rtol=1e-10,atol=1e-10)
            assert np.allclose(B,-D.imag,rtol=1e-10,atol=1e-10)
            assert np.linalg.norm(np.cross(A,B))>1e-9
            assert np.isclose(A@A,B@B,rtol=1e-10,atol=1e-10)
            assert abs(A@B)<1e-9*max(1,A@A)
            checks+=1
# Fresnel quartic: independent restricted ellipsoid eigenvalues along arbitrary normals.
F=sp.lambdify((x,y,z),formulas('fresnel-wave-surface')['F'].subs(a,1),'numpy')
Q=np.diag([1/9,1/4,1])
for theta in np.linspace(.1,math.pi-.1,9):
    for phi in np.linspace(0,2*math.pi,11):
        n=np.array([math.sin(theta)*math.cos(phi),math.sin(theta)*math.sin(phi),math.cos(theta)])
        B=np.array([[math.cos(theta)*math.cos(phi),math.cos(theta)*math.sin(phi),-math.sin(theta)],[-math.sin(phi),math.cos(phi),0]]).T
        for eig in np.linalg.eigvalsh(B.T@Q@B):
            assert abs(F(*(n/math.sqrt(eig))))<1e-10
print(f'CA-05/SA-05 invariants PASS: 101 SiCi probes, {checks} regular Weierstrass probes, 198 Fresnel branch witnesses, Abdank/beetle/Gaudi identities.')
