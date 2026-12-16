"""Construction-specific checks for the third curated atlas batch.

These complement the catalogue-wide numeric smoke tests. Execute only
against the trusted bundled formulas, never arbitrary user inputs.
"""
import json
from pathlib import Path
import numpy as np
import sympy as sp

root = Path(__file__).parent
records = {}
for mode in ('curve', 'surface'):
    data = json.loads((root/(mode+'s')/(mode+'-catalog.json')).read_text())
    records.update({e['id']: e for e in data[mode+'s']})

a,b,q,t,theta,x,y,u,v = sp.symbols('a b q t theta x y u v', positive=True)
symbols = dict(a=a,b=b,q=q,t=t,theta=theta,x=x,y=y,u=u,v=v)

def expressions(id):
    e=records[id]
    return [sp.sympify(s, locals=symbols) for s in e['representations'][e['canonicalRepresentation']]['expressions'].values()]

def exact(value):
    assert sp.trigsimp(sp.simplify(value)) == 0, value

def numeric(value, args, points):
    f=sp.lambdify(args,value,'numpy')
    for p in points:
        assert np.allclose(f(*p), 0, atol=1e-9, rtol=0), (value,p,f(*p))

# Inversion sends each ellipse point to the same ray and fixes the product
# of the two norms at q².
P=sp.Matrix([a*sp.cos(t),b*sp.sin(t)])
I=sp.Matrix(expressions('inverse-ellipse'))
exact(P.dot(I)-q**2)
exact(P[0]*I[1]-P[1]*I[0])

# The curvature-radius vector is the ellipse's center of curvature minus P.
center=sp.Matrix([(a*a-b*b)*sp.cos(t)**3/a,(b*b-a*a)*sp.sin(t)**3/b])
for diff in center-P-sp.Matrix(expressions('radial-ellipse')):
    exact(diff)

# Equal-speed pursuit: initial conditions and squared ODE, plus sign.
f,=expressions('equal-speed-pursuit')
exact(f.subs(x,a))
exact(sp.diff(f,x).subs(x,a))
exact((x*sp.diff(f,x,2))**2-1-sp.diff(f,x)**2)
assert (sp.simplify(x*sp.diff(f,x,2))).is_positive

# Slider-crank: crank tip P, midpoint M, slider Q=2M-P; fixed rod.
P=sp.Matrix([a*sp.cos(t),a*sp.sin(t)])
Q=2*sp.Matrix(expressions('slider-crank-midpoint'))-P
exact(Q[1])
exact((Q-P).dot(Q-P)-4*a*a)

# Watt: reconstruct both wheel attachment points and connecting rod.
r,=expressions('watt-linkage-branch')
M=r*sp.Matrix([sp.cos(theta),sp.sin(theta)])
A=sp.Matrix([a,0])
lam=a*(sp.sin(theta)+sp.sqrt(sp.Rational(9,4)-sp.cos(theta)**2))
D=A+lam*sp.Matrix([-sp.sin(theta),sp.cos(theta)])
points=[(scale,ang) for scale in (.5,1,2) for ang in np.linspace(0,2*np.pi,33)]
numeric(D.dot(D)-sp.Rational(9,4)*a*a,(a,theta),points)
for point,center in [(M+D,A),(M-D,-A)]:
    numeric((point-center).dot(point-center)-9*a*a,(a,theta),points)

# Projective charts have antipodal equatorial points. Not an immersion/rank proof.
for id in ('boy-apery','cross-cap-projective'):
    X=sp.Matrix(expressions(id))
    seam=X.subs(v,sp.pi/2)
    for diff in seam.subs(u,u+sp.pi)-seam:
        exact(diff)

# Constant slope: angle between normal and vertical is 45 degrees.
X=sp.Matrix(expressions('constant-slope-ellipse'))
N=X.diff(u).cross(X.diff(v))
numeric(2*N[2]**2-N.dot(N),(a,u,v),[
    (scale,ang,scale*dist) for scale in (.5,1,2)
    for ang in np.linspace(0,2*np.pi,9) for dist in (0,.5,2)])

# Equality of actual distances, not just of squared equations.
z,=expressions('equidistance-sphere-plane')
exact(x*x+y*y+(z-2*a)**2-(z+a)**2)
assert z.is_positive
numeric(sp.sqrt(x*x+y*y+(z-2*a)**2)-a-z,(a,x,y),[
    (scale,scale*i,scale*j) for scale in (.5,1,2) for i in (-2,0,2) for j in (-2,0,2)])

# Ruling direction is a unit normal of the original helicoid along r=a.
X=sp.Matrix(expressions('normal-surface-helicoid'))
N=X.diff(v)
exact(N.dot(N)-1)
exact(N.dot(sp.Matrix([sp.cos(u),sp.sin(u),0])))
exact(N.dot(sp.Matrix([-a*sp.sin(u),a*sp.cos(u),a])))

print('PASS: 10 construction/seam invariant families (exact identities and deterministic numeric checks)')
