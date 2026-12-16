"""Independent geometric checks for bounded CA-08/SA-08 source examples."""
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
a,t,u,v,theta=sp.symbols('a t u v theta',real=True)
locals_=dict(a=a,t=t,u=u,v=v,theta=theta,sinc=sp.sinc,si=sp.Si,ci=sp.Ci)
def formulas(id):
    e=records[id];r=e['representations'][e['canonicalRepresentation']]
    return {k:sp.sympify(s,locals=locals_) for k,s in r['expressions'].items()}
def curve(id):
    f=formulas(id)
    return sp.Matrix([f['x'],f['y']])
def surface(id):
    f=formulas(id)
    return sp.Matrix([f['x'],f['y'],f['z']])
def simpl(expr):return sp.trigsimp(sp.simplify(expr))
# The Jerabek right-angle construction.
r=formulas('jerabek-k2')['r']
P=sp.Matrix([2*a*sp.cos(theta),2*a*sp.sin(theta)])
A=sp.Matrix([a,0])
M=sp.Matrix([r*sp.cos(theta),r*sp.sin(theta)])
assert simpl((P-A).dot(M-A))==0
# The negative pedal is the envelope of radial-normal lines.
P=sp.Matrix([2*a*sp.cos(t),a*sp.sin(t)])
Q=curve('negative-pedal-ellipse')
assert simpl((Q-P).dot(P))==0
assert simpl((Q-2*P).dot(P.diff(t)))==0
# Fixed-length chord midpoint: both ends lie on the source ellipse.
M=sp.lambdify(t,curve('holditch-ellipse').subs(a,1),'numpy')
for T in np.linspace(0,2*math.pi,65):
    center=np.asarray(M(T),float).reshape(2);delta=.5*np.array([math.cos(T),math.sin(T)])
    for endpoint in [center+delta,center-delta]:
        assert abs(endpoint[0]**2/4+endpoint[1]**2-1)<1e-12
    assert abs(np.linalg.norm(2*delta)-1)<1e-12
# Circular arc centroid satisfies (tG)'=P(t), including continuous t=0 limit.
G=curve('barycentric-circle').applyfunc(lambda q:q.replace(sp.sinc,lambda w:sp.sin(w)/w))
assert simpl(sp.diff(t*G[0],t)-a*sp.cos(t))==0
assert simpl(sp.diff(t*G[1],t)-a*sp.sin(t))==0
assert sp.limit(G[0],t,0)==a and sp.limit(G[1],t,0)==0
# Focal surface: distance from source point is its radius of curvature, on normal.
E=surface('focal-parabolic-cylinder')
P=sp.Matrix([a*u,a*v,a*u**2/2])
normal=sp.Matrix([-u,0,1])
assert sp.simplify(E-P-a*(1+u**2)*normal)==sp.zeros(3,1)
# Oloid: each segment has the same supporting plane on both orthogonal circles.
oloid=surface('oloid-support-patch').subs(a,1)
A=sp.lambdify(u,oloid.subs(v,0),'numpy');B=sp.lambdify(u,oloid.subs(v,1),'numpy')
for U in np.linspace(math.pi/2+.1,math.pi-.1,33):
    p=np.asarray(A(U),float).reshape(3);q=np.asarray(B(U),float).reshape(3)
    assert abs(p@p-1)<1e-13 and abs((q[0]-1)**2+q[2]**2-1)<1e-13
    n=np.array([p[0],p[1],p[0]*q[2]/(q[0]-1)])
    assert abs(n@p-1)<1e-12 and abs(n@q-1)<1e-12
    assert abs(n[0]+math.hypot(n[0],n[2])-1)<1e-12
# Spherical mirror with parallel rays: meridian envelope of reflected lines.
S=surface('spherical-catacaustic-patch').subs(v,0)
P=sp.Matrix([a*sp.cos(u),a*sp.sin(u),0]);R=sp.Matrix([sp.cos(2*u),sp.sin(2*u),0])
assert all(simpl(e)==0 for e in S-P+a*sp.cos(u)*R/2)
assert all(simpl(e)==0 for e in S.diff(u).cross(R))
# Roof remains ruled and tower cross-section area decays exponentially.
assert surface('guimard-related-roof').diff(v,2)==sp.zeros(3,1)
T=surface('constant-pressure-tower')
assert simpl(T[0]**2+T[1]**2-a*a*sp.exp(-2*u))==0
print("CA-08/SA-08 invariants PASS: right-angle/envelope/centroid/focal identities, 130 chord endpoints, 33 Oloid supporting planes, spherical reflected rays, ruled roof and exponential area.")
