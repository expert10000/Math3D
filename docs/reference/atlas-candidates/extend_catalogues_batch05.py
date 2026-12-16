"""CA-05 / SA-05: elementary definitions and independently derived bounded charts."""
from catalogue_batch_helpers import *
from math import factorial
A={'a':param()}
p,c,rows=read('curve')
def C(*args,**kw):add('curve',rows,c,*args,**kw)
def W(rep,*points):
    rep['witnesses']=[dict(zip(('x','y','z'),p)) for p in points]
    return rep
C(30,'abdank-quadratrix','Abdank quadratrix','construction',A,[
    cparam('a*sin(t)','a**2*(t/2+sin(2*t)/4)','-pi/2','pi/2')],
    'Finite integraph arc; coordinates use a normalized dimension convention.',
    'Integral curve of the semicircle ordinate: dy/dx=sqrt(a²-x²) in the interior.')
C(86,'cayley-oval','Cayley oval','algebraic',{'a':param(),'b':param()},[
    W(implicit('2*sqrt((x-a)**2+y**2)*sqrt((x+a)**2+y**2)-b*(sqrt((x-a)**2+y**2)+sqrt((x+a)**2+y**2))'),
      ('(b+sqrt(b**2+4*a**2))/2','0'),('-(b+sqrt(b**2+4*a**2))/2','0'))],
    'Foci (±a,0), positive harmonic mean b. Fixed finite plotting window; not a topology certificate.',
    'The harmonic mean of the two focal distances is constant.',
    presets=[dict(name='Smaller mean',values={'b':.5}),dict(name='Larger mean',values={'b':2})])
C(219,'radioid-pseudoelliptic','Radioid (pseudoelliptic)','transcendental',A,[
    explicit('a*log(tan(x/(2*a)+pi/4))','-pi*a/2','pi*a/2',False,False)],
    'Open interval between logarithmic poles.','Integral of sec(x/a); vertical asymptotes.')
C(242,'tangentoid','Tangentoid','transcendental',A,[
    dict(kind='explicit',variable='x',expressions={'y':'a*tan(x/a)'},plotIntervals=[
        interval('-3*pi*a/2','-pi*a/2',False,False),interval('-pi*a/2','pi*a/2',False,False),interval('pi*a/2','3*pi*a/2',False,False)])],
    'Three distinct open branches, no pole crossings.','Periodic tangent graph.')
C(102,'cyclic-harmonic','Cyclic harmonic (conchoid of a rose)','polar',
    {'a':param(),'b':param(2),'n':param(3,'integer >=1','integer')},[
    polar('a+b*cos(n*theta)',0,'2*pi')], 'Integer n; signed radius, one complete turn.',
    'Radial translation of a sinusoidal rose.',closed='closed',related=['rose'])
C(50,'beetle-astroid-pedal','Beetle (translated astroid pedal)','construction',A,[
    cparam('a*(2*sin(t)+cos(t)/2+sin(t)*cos(t))*sin(t)',
           'a*(2*sin(t)+cos(t)/2+sin(t)*cos(t))*cos(t)',0,'2*pi')],
    'Limiting tangent line is used at astroid cusps.','Foot of the perpendicular from the origin to tangents of the astroid centered at (2a,a/2).',
    closed='closed',related=['astroid'])
C(198,'ophiuroid','Ophiuroid (circle-line cissoid)','algebraic',{'a':param(),'b':param(.5,'any real')},[
    polar('a/cos(theta)-a*cos(theta)-b*sin(theta)','-pi/2','pi/2',False,False),
    dict(implicit('x*(x**2+y**2)-a*y**2+b*x*y'),relationToCanonical='algebraic_consequence')],
    'Circle diameter endpoints (0,0),(a,b); line x=a. Open angle interval, signed radius.',
    'Difference of radial distances of the line and circle; the polynomial is a consequence of the construction.',related=['cissoid-diocles'])
# Alternating convergent series, not represented as an exact special-function implementation.
ci='0.5772156649015329+log(t)'+''.join(('+' if k%2==0 else '-')+f't**{2*k}/{2*k*factorial(2*k)}' for k in range(1,9))
si='t'+''.join(('+' if k%2==0 else '-')+f't**{2*k+1}/{(2*k+1)*factorial(2*k+1)}' for k in range(1,9))
C(230,'sici-series','Si–Ci curve (bounded series approximation)','transcendental',A,[
    cparam(f'a*({ci})',f'a*({si})',.2,2)],
    '0.2≤t≤2; per-coordinate truncation error below 1e-10 times a (real arithmetic; floating-point rounding separate).',
    'Eight correction terms of the alternating cosine/sine integral series. Approximation only, not a native special-function backend.')
for idx,ids in [(188,'alysoid-parabolic-mannheim'),(210,'bernoullian-quartic')]:
    link(rows,idx,ids)
save(p,'curve',c,rows)
p,s,rows=read('surface')
s['surfaces']=[e for e in s['surfaces'] if e['id'] not in {'gaudi-sinusoidal-conoid','jeener-enneper-degree-five','jorge-meeks-trinoid-patch','fresnel-wave-surface'}]
def S(*args,**kw):add('surface',rows,s,*args,**kw)
S(114,'gaudi-sinusoidal-conoid','Gaudí sinusoidal conoid','ruled',A,[
    chart('a*u','a*v','a*v*sin(u)',ax('-pi','pi'),ax(-1,1)),
    height('y*sin(x/a)',ax('-pi*a','pi*a'),ax('-a','a'))],
    'Local rectangular roof chart; axis is the x-axis.','Straight transverse rulings between a horizontal axis and a sinusoidal directrix.')
# Weierstrass f=1, g=w²; integrate (1-g²,i(1+g²),2g), take real parts.
S(108,'jeener-enneper-degree-five','Degree-five Enneper (Jeener-related example)','minimal',A,[
    chart('a*(u-(u**5-10*u**3*v**2+5*u*v**4)/5)',
          'a*(-v-(5*u**4*v-10*u**2*v**3+v**5)/5)',
          '2*a*(u**3-3*u*v**2)/3',ax(-1,1),ax(-1,1))],
    'Bounded regular chart; immersion need not be globally embedded.',
    'Generalized Enneper example with Weierstrass data f=1, g=w²; degree five and H=0.',
    curvature={'H':'0'},related=['enneper'],relationship='Independently derived degree-five Weierstrass example related to the referenced minimal flower.')
# Jorge–Meeks Weierstrass data f=1/(w³-1)², g=w². Real residues yield real logarithms.
# Partial fractions P/(w³-1)² = sum_j A_j/(w-r_j)²+B_j/(w-r_j).
u,v,w=sp.symbols('u v w',real=True)
roots=[sp.Integer(1),(-1+sp.I*sp.sqrt(3))/2,(-1-sp.I*sp.sqrt(3))/2]
expressions=[]
for P in (1-w**4,sp.I*(1+w**4),2*w**2):
    terms=[]
    for r in roots:
        Aj=sp.simplify(P.subs(w,r)/(9*r**4))
        Bj=sp.simplify(sp.diff(P,w).subs(w,r)/(9*r**4)-2*P.subs(w,r)/(9*r**5))
        assert sp.simplify(sp.im(Bj))==0
        h=u-sp.re(r);k=v-sp.im(r);q=h**2+k**2
        terms.append(-(sp.simplify(sp.re(Aj))*h+sp.simplify(sp.im(Aj))*k)/q+sp.simplify(sp.re(Bj))*sp.log(q)/2)
    expressions.append('a*('+str(sum(terms))+')')
S(164,'jorge-meeks-trinoid-patch','Jorge–Meeks trinoid (regular central patch)','minimal',A,[
    chart(*expressions,ax(-.4,.7),ax(-.7,.7))],
    'Rectangular complex-coordinate patch excludes all three poles w³=1; not a complete three-ended rendering.',
    'Real primitive of the Jorge–Meeks Weierstrass differential; minimal regular patch with H=0.',
    curvature={'H':'0'},related=['catenoid'])
# Restriction of the ellipsoid quadratic form to each central plane gives its two semiaxes.
S(28,'fresnel-wave-surface','Fresnel wave surface (3:2:1 ellipsoid)','algebraic',A,[
    W(dict(kind='implicit',expressions={'F':'(x**2+y**2+z**2)*(9*x**2+4*y**2+z**2)-a**2*(45*x**2+40*y**2+13*z**2)+36*a**4'},
           plotBox=[-5,5,-5,5,-5,5],relationToCanonical='equivalent'),
      ('2*a','0','0'),('a','0','0'),('0','3*a','0'),('0','a','0'),('0','0','2*a'),('0','0','3*a'))],
    'Two radial branches obtained from central plane sections; optic-axis degeneracies require singularity handling.',
    'Quartic derived from the eigenvalues of the restricted ellipsoid quadratic form.',
    caps=['implicit-contouring','singularity-masks'],related=['ellipsoid'])
for idx,ids in [(63,'helix-tube'),(108,'jeener-enneper-degree-five'),(150,'catenoid;sphere')]:link(rows,idx,ids)
save(p,'surface',s,rows)
# Retain French inventory, linking matching normalized paths.
fr=list(csv.DictReader((p/'source-coverage-fr.csv').open(encoding='utf-8-sig')))
normalize=lambda url:url.replace('/surfaces.gb/','/surfaces/').lower()
en={normalize(r['source_url']):r for r in rows if r['atlas_ids']}
for r in fr:
    if normalize(r['source_url']) in en and (not r['atlas_ids'] or r['atlas_ids']==en[normalize(r['source_url'])]['atlas_ids']):
        linked=en[normalize(r['source_url'])]
        r['atlas_ids']=linked['atlas_ids']
        r['status']='candidate_translation_path_match' if linked['status']=='candidate_definition' else 'related_example_translation_path_match'
with (p/'source-coverage-fr.csv').open('w',encoding='utf-8-sig',newline='') as f:
    writer=csv.DictWriter(f,fieldnames=list(fr[0]),lineterminator='\n');writer.writeheader();writer.writerows(fr)
