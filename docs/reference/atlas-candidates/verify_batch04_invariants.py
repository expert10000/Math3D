"""CA-04 / SA-04 construction identities and regular-chart rank sampling.

These are checks of shipped trusted formulas, not proofs of global topology,
contour completeness, embedding, or all possible user parameter choices.
"""
import json
from pathlib import Path
import numpy as np
import sympy as sp

root=Path(__file__).parent
records={}
for mode in ('curve','surface'):
    data=json.loads((root/(mode+'s')/(mode+'-catalog.json')).read_text())
    records.update({e['id']:e for e in data[mode+'s']})

a,b,t,theta,u,v,x,y=sp.symbols('a b t theta u v x y',real=True)
locals_=dict(a=a,b=b,t=t,theta=theta,u=u,v=v,x=x,y=y)

def exact(e):
    assert sp.trigsimp(sp.simplify(e))==0,e

def expressions(id):
    e=records[id]
    return sp.Matrix([sp.sympify(s,locals=locals_) for s in e['representations'][e['canonicalRepresentation']]['expressions'].values()])

def zeros(e):
    for elem in e:exact(elem)

# Alysoid: signed arclength derivative and prescribed radius of curvature.
X=expressions('alysoid-parabolic-mannheim')
D=X.diff(t);DD=D.diff(t)
R=a/(2*sp.cos(t)**2)
exact(D.dot(D)-a*a/sp.cos(t)**4)
exact((D[0]*DD[1]-D[1]*DD[0])**2*R**2-D.dot(D)**3)

# Cornoid: orthogonal foot on a line parallel to the radius.
M=expressions('cornoid')
P=sp.Matrix([a*sp.cos(t),a*sp.sin(t)])
P2=sp.Matrix([-P[0],P[1]])
exact((M-P).dot(P))
exact(sp.det(sp.Matrix.hstack(M-P2,P)))

# Reflection across ellipse tangent: perpendicular midpoint and line incidence.
P=sp.Matrix([a*sp.cos(t),b*sp.sin(t)])
Q=expressions('orthotomic-ellipse')
exact(Q.dot(P.diff(t)))
exact(Q.dot(Q/2-P))

# Besant sextic: T=N/2 whenever the two intercepts exist.
X=expressions('maltese-cross-sextic')
xp,yp=X.diff(t)
exact(X[0]*xp*yp-2*X[1]*xp*xp-X[1]*yp*yp)

# Fish projection: a sphere/cylinder intersection projected into an oblique plane.
P=sp.Matrix([a*(1+sp.cos(2*t)),a*sp.sin(2*t),2*a*sp.sin(t)])
exact(P.dot(P)-4*a*a)
exact((P[0]-a)**2+P[1]**2-a*a)
zeros(expressions('fish-viviani-projection')-sp.Matrix([(P[0]+P[2])/sp.sqrt(2),P[1]]))

# Tractrix spiral: constant polar tangent length a away from t=0.
P=expressions('tractrix-spiral')
r2=P.dot(P); dr2=sp.diff(r2,t)/2
cross=P[0]*sp.diff(P[1],t)-P[1]*sp.diff(P[0],t)
exact(r2*(dr2**2+cross**2)-a*a*dr2**2)

# Conocuneus and milk carton: straight generators and directrices.
P=expressions('conocuneus')
zeros(P.diff(u,2));exact(P[2].diff(u))
exact(P[1].subs(u,1)**2+P[2].subs(u,1)**2-a*a)
P=expressions('milk-carton')
zeros(P.diff(u,2));exact(P[1].subs(u,1));exact(P[0].subs(u,-1))
exact(P[0].subs(u,0)**2+P[1].subs(u,0)**2-a*a)

# Cyclotomic: generator circles centered at O.
P=expressions('cyclotomic-circle')
exact(P.dot(P)-a*a*sp.cos(u)**2)

# Darboux: the generating parabola is moved by isometries.
P=expressions('darboux-screw-parabola')
exact(P.diff(u).dot(P.diff(u))-a*a*(1+4*u*u))

# Rotoid ruling remains in the normal plane of the spine.
P=expressions('rotoid-full-twist')
spine=P.subs(v,0)
exact((P-spine).dot(spine.diff(u)))
exact((P-spine).dot(P-spine)-v*v)

# Tannery pear: check the prescribed metric directly.
P=expressions('tannery-pear');U=P.diff(u);V=P.diff(v)
exact(U.dot(U)-a*a*(2+sp.cos(u))**2)
exact(U.dot(V))
exact(V.dot(V)-a*a*sp.sin(u)**2)

# Pedal of an ellipsoid: its supporting plane touches the actual ellipsoid.
n=sp.Matrix([sp.cos(u)*sp.cos(v),sp.sin(u)*sp.cos(v),sp.sin(v)])
P=expressions('pedal-ellipsoid')
# Avoid expensive full symbolic radical elimination; evaluate with exact normal construction.
support=sp.sqrt(9*n[0]**2+4*n[1]**2+n[2]**2)
Q=a*sp.Matrix([9*n[0],4*n[1],n[2]])/support
numeric=sp.lambdify((a,u,v),sp.Matrix([P.dot(Q-P),Q[0]**2/(9*a*a)+Q[1]**2/(4*a*a)+Q[2]**2/(a*a)-1]),'numpy')
for scale in (.5,1,2):
    for az in np.linspace(0,2*np.pi,9):
        for el in np.linspace(-1.4,1.4,7):
            assert np.allclose(numeric(scale,az,el),0,atol=1e-9,rtol=0)

# Polar developable: rulings pass through curvature centers in binormal direction.
P=expressions('polar-developable-helix')
helix=sp.Matrix([a*sp.cos(u),a*sp.sin(u),a*u])
center=helix+2*a*sp.Matrix([-sp.cos(u),-sp.sin(u),0])
zeros(P.subs(v,0)-center)
direction=P.diff(v)
exact(direction.dot(helix.diff(u)))
exact(direction.dot(helix.diff(u,2)))
exact(direction.dot(direction)-1)

# All new regular-chart surface defaults must be immersed at a 9x9 grid,
# including the displayed chart boundary. This does not certify between samples.
ids=['conocuneus','cyclotomic-circle','cornucopia','darboux-screw-parabola','milk-carton',
     'rotoid-full-twist','tannery-pear','pedal-ellipsoid','polar-developable-helix',
     'sine-torus-sector','sievert-positive-curvature']
rank=0
for id in ids:
    entry=records[id]
    rep=entry['representations'][0]
    P=expressions(id)
    substitutions={sp.Symbol(k,real=True):p['default'] for k,p in entry['parameters'].items()}
    normal=sp.lambdify((u,v),P.diff(u).cross(P.diff(v)).subs(substitutions),'numpy')
    d=rep['plotDomain']
    grids=[np.linspace(*[float(sp.sympify(d[axis][bound],locals=locals_).subs(substitutions)) for bound in ('min','max')],9) for axis in ('u','v')]
    for uu in grids[0]:
        for vv in grids[1]:
            norm=np.linalg.norm(normal(uu,vv))
            assert np.isfinite(norm) and norm>1e-8,(id,uu,vv,norm)
            rank+=1
print(f'PASS: 14 construction/metric invariant families; {rank} regular-chart rank samples')
