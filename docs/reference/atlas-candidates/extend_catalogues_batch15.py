"""CA-15 / SA-18: explicit family example and independently referenced surfaces.
The image-only Right Serpentine II equation is NOT claimed to be recovered."""
from catalogue_batch_helpers import *
def ref(d,kind,id,*urls):
    next(e for e in d[kind+'s'] if e['id']==id)['source']['formulaReferences']=list(urls)
def append_link(rows,idx,id):
    row=next(r for r in rows if int(r['source_link_id'])==idx)
    ids=[v for v in row['atlas_ids'].split(';') if v]
    if id not in ids:ids.append(id)
    link(rows,idx,';'.join(ids),'related_example')
p,c,rows=read('curve')
# This is a genuine elliptic focal circular cubic, not a reconstruction of Serpentine II.
rep=implicit('(x*x+y*y)*(x-a)+a*a*x',(-2,2,-4,4))
rep['witnesses']=[{'x':'0','y':'0'},{'x':'a/2','y':'sqrt(3)*a/2'}]
add('curve',rows,c,226,'right-focal-elliptic-example','Right focal circular cubic (elliptic family example)','algebraic',{'a':param()},[rep],
    'a>0; bounded implicit window. It has a circular cubic with focus at the origin and vertical asymptote x=a.',
    'At the cyclic points, the two projective tangent lines intersect at the origin, which belongs to the cubic. This independent family example is NOT the unavailable exact Right Serpentine II formula.',
    caps=['implicit-contouring'],relationship='Related family example only; original Right Serpentine II equation remains unread.')
link(rows,226,'right-focal-elliptic-example','related_example')
append_link(rows,152,'right-focal-elliptic-example')
ref(c,'curve','right-focal-elliptic-example','https://mathcurve.com/courbes2d.gb/focaledevanrees/focaledevanrees.shtml')
save(p,'curve',c,rows)
p,s,rows=read('surface')
fr=list(csv.DictReader((p/'source-coverage-fr.csv').open(encoding='utf-8-sig')))
A={'a':param()}
D='(1+v*v-v*(sin(2*u)-cos(2*u)))'
add('surface',rows,s,160,'morin-apery-halfway','Morin / Apéry halfway model (bounded chart)','immersion',A,[
 chart(f'a*(1+2*v)*cos(u)/(sqrt(3)*{D})',f'a*(1-2*v)*sin(u)/(sqrt(3)*{D})',f'a/{D}',ax(0,'2*pi',True),ax(-4,4))],
 'Finite tau strip; poles at infinity are not welded. D is strictly positive by completing the square.',
 'Apéry closed halfway model coordinates on a bounded subchart; self-intersections are intrinsic to the immersion, not certified by the preview.',
 topology='Underlying complete parameter sphere has an immersion; the preview omits the end identifications.')
ref(s,'surface','morin-apery-halfway','https://mathworld.wolfram.com/SphereEversion.html')
link(fr,167,'morin-apery-halfway','candidate_definition')
# Rembs and lemon are French-only dedicated references; also linked from the
# English parent family for the English inventory completeness invariant.
R='(cos(sqrt(2)*v)/sqrt(2)/(cosh(u)**2-cos(sqrt(2)*v)**2/2))'
add('surface',fr,s,196,'rembs-positive-curvature','Rembs surface (C=1 regular patch)','curvature',A,[
 chart(f'a*{R}*(cosh(u)*cos(u)-sinh(u)*sin(u))',f'-a*{R}*(cosh(u)*sin(u)+sinh(u)*cos(u))',f'a*(v+{R}*sin(sqrt(2)*v))',ax(-1.5,1.5),ax(-.9,.9))],
 'C=1, scale a. The cleft endpoints v=±pi/(2sqrt(2)) are excluded.',
 'Normalized positive constant Gaussian curvature chart; scaling changes K to 1/a².',curvature={'K':'1/a**2'})
ref(s,'surface','rembs-positive-curvature','https://mathworld.wolfram.com/RembsSurface.html')
append_link(rows,76,'rembs-positive-curvature')
add('surface',fr,s,68,'lemon-spindle-inner','Lemon (inner spindle torus patch)','revolution',A,[
 chart('a*(2*cos(u)-1)*cos(v)','a*(2*cos(u)-1)*sin(v)','2*a*sin(u)',ax('-pi/3+.02','pi/3-.02'),ax(0,'2*pi',True))],
 'Circle of radius 2a offset by a; regular open chart excludes both conical tips.',
 'Revolving the shorter circular arc about its chord yields a lemon surface.',
 topology='Completed surface is sphere-like with two nonsmooth tips; no pole welding.')
ref(s,'surface','lemon-spindle-inner','https://mathworld.wolfram.com/LemonSurface.html')
append_link(rows,153,'lemon-spindle-inner')
for idx,ids in [(107,'sphere;ellipsoid;hyperbolic-paraboloid;enneper'),(116,'sphere;spheroid'),(212,'sphere;torus')]:
 link(rows,idx,ids,'related_example')
for idx,ids in [(197,'sphere;ellipsoid;hyperbolic-paraboloid;enneper'),(123,'sphere;spheroid'),(221,'sphere;torus'),(198,'sphere;catenoid;revolution-paraboloid'),(87,'sphere;ellipsoid;torus')]:
 link(fr,idx,ids,'related_example')
save(p,'surface',s,rows)
with (p/'source-coverage-fr.csv').open('w',encoding='utf-8-sig',newline='') as f:
 w=csv.DictWriter(f,fieldnames=list(fr[0]),lineterminator='\n');w.writeheader();w.writerows(fr)
