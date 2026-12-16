"""Independent geometry and ODE invariants for the normalized CA-09/SA-09 additions."""
import json
from pathlib import Path
import math
import numpy as np
import sympy as sp

root=Path(__file__).parent
records={}
for mode in ('curve','surface'):
    data=json.loads((root/(mode+'s')/(mode+'-catalog.json')).read_text())
    records.update({e['id']:e for e in data[mode+'s']})
a,t,u,v,theta,x,y,z=sp.symbols('a t u v theta x y z',real=True)
local=dict(a=a,t=t,u=u,v=v,theta=theta,x=x,y=y,z=z,besselj0=lambda q:sp.besselj(0,q))
def expr(id):
    e=records[id];r=e['representations'][e['canonicalRepresentation']]
    return {k:sp.sympify(s,locals=local) for k,s in r['expressions'].items()}
def curve(id):
    f=expr(id);return sp.Matrix([f['x'],f['y']])
def surface(id):
    f=expr(id);return sp.Matrix([f['x'],f['y'],f['z']])
def evaluate(P,symbols,values):
    return np.asarray(sp.lambdify(symbols,P,'numpy')(*values),float).reshape(-1)
# Rod constraints independently reconstruct Q from the midpoint.
M=curve('antiparallelogram-crossed-midpoint')
Mf=sp.lambdify(t,M.subs(a,1),'numpy')
for T in np.linspace(0,2*math.pi,65):
    P=np.array([math.cos(T),math.sin(T)]);Q=2*np.asarray(Mf(T)).reshape(2)-P
    assert abs(np.linalg.norm(Q-P)-2)<1e-12
    assert abs(np.linalg.norm(Q-np.array([2,0]))-1)<1e-12
# Cissoid: independently verify both line/parabola intersections and slope.
P=curve('mixed-cissoid-cubic')
assert sp.simplify(P[1]-t*P[0])==0
assert sp.simplify((P[0]-a)*P[1]**2-a*P[0]**2)==0
# Explicit offset length and orthogonality.
P=sp.Matrix([2*a*sp.cos(t),a*sp.sin(t)]);D=curve('toroid-ellipse-outward')-P
assert sp.trigsimp(sp.simplify(D.dot(D)-a*a/9))==0
assert sp.trigsimp(sp.simplify(D.dot(P.diff(t))))==0
# Swimming trajectory and elastic chain equilibrium.
P=curve('swimming-dog-equal-speed')
assert sp.simplify(P[1].diff(t)/P[0].diff(t)-(P[1]-a*(1+t*t)/2)/P[0])==0
P=curve('elastic-catenary-hooke')
assert sp.simplify(P[1].diff(t)-t*P[0].diff(t))==0
assert sp.simplify(P[0].diff(t)-a*(1/sp.sqrt(1+t*t)+sp.Rational(1,4)))==0
# Bessel chain first-mode differential equation and approximate root.
X=curve('hanging-chain-bessel-mode')[0]
assert sp.simplify(sp.expand_func(t*t*X.diff(t,2)+t*X.diff(t)+t*t*X))==0
assert abs(float(X.subs({a:1,t:2.404825557695773})))<1e-12
# Fixed axoid direction from spatial angular velocity of Rz(u)Ry(u).
Rz=sp.Matrix([[sp.cos(u),-sp.sin(u),0],[sp.sin(u),sp.cos(u),0],[0,0,1]])
Ry=sp.Matrix([[sp.cos(u),0,sp.sin(u)],[0,1,0],[-sp.sin(u),0,sp.cos(u)]])
R=Rz*Ry;W=sp.simplify(R.diff(u)*R.T);omega=sp.Matrix([W[2,1],W[0,2],W[1,0]])
assert sp.simplify(surface('axoid-rotation-cone').cross(omega))==sp.zeros(3,1)
# Dipole attraction cos(theta)/r^2 is a constant on this boundary.
P=surface('maximal-attraction-dipole')
assert sp.trigsimp(sp.simplify(P.dot(P)-a*a*sp.cos(u)))==0
# Coordinates orthogonal before restriction to a sheet.
p,q,w=sp.symbols('p q w',real=True)
P=sp.Matrix([p*q*sp.cos(w),p*q*sp.sin(w),(q*q-p*p)/2])
for i,j in [(p,q),(p,w),(q,w)]:assert sp.simplify(P.diff(i).dot(P.diff(j)))==0
assert sp.simplify(a*P.subs({p:1,q:u,w:v})-surface('paraboloidal-coordinate-sheet'))==sp.zeros(3,1)
# Hopf annulus: exact radial bound and numerical local-rank checks on the full chart.
P=surface('seifert-hopf-annulus').subs(a,1);N=sp.lambdify((u,v),P.diff(u).cross(P.diff(v)),'numpy')
for U in np.linspace(0,2*math.pi,17):
    for V in np.linspace(-1,1,9):
        assert np.linalg.norm(np.asarray(N(U,V),float))>=2-1e-10
# Double torus: each of the circles forms a smooth zero-height boundary.
# On each circle the other planar factors are nonzero; hence gradient is nonzero.
F=expr('double-torus-thickened-region')['F'].subs(a,1)
G=sp.lambdify((x,y,z),sp.Matrix([F.diff(q) for q in (x,y,z)]),'numpy')
g=sp.lambdify((x,y,z),F,'numpy')
for cx,r in [(0,2),(-1,1/3),(1,1/3)]:
    for T in np.linspace(0,2*math.pi,65):
        P=(cx+r*math.cos(T),r*math.sin(T),0)
        assert abs(g(*P))<1e-10 and np.linalg.norm(G(*P))>1e-5
print("CA-09/SA-09 invariants PASS: 65 linkage poses, six curve identities, Bessel ODE, axoid/dipole/orthogonality, 153 annulus rank checks, 195 double-torus boundary witnesses.")
