"""CA-04 / SA-04: curated native-compatible definitions from unresolved A–Z entries.

Run after batch 03. All expressions are independent coordinate conventions or
explicit construction examples; no equation-image transcription is claimed.
Re-running against the checked-in catalogues is deterministic.
"""
from catalogue_batch_helpers import *

def formula_ref(data, mode, id, *urls):
    next(e for e in data[mode+'s'] if e['id']==id)['source']['formulaReferences']=list(urls)

def witnesses(rep,*points):
    rep['witnesses']=[dict(zip(('x','y','z')[:len(p)],p)) for p in points]
    return rep

def implicit_surface(F,box=(-5,5,-5,5,-5,5),relation='algebraic_consequence'):
    return dict(kind='implicit',expressions=dict(F=F),plotBox=list(box),relationToCanonical=relation)

def crossref(rows,idx,ids):
    row=next(r for r in rows if int(r['source_link_id'])==idx)
    if not row['atlas_ids']:link(rows,idx,ids,'related_example')

def example(data,mode,rows,idx,id):
    link(rows,idx,id,'related_example')
    next(e for e in data[mode+'s'] if e['id']==id)['source']['relationship']='Specific independently derived example of the referenced construction or family; not a general operator.'

def polar_patches(r,intervals):
    return dict(kind='polar',variable='theta',expressions=dict(r=r),plotIntervals=intervals)

A={'a':param()}
B={'a':param(2),'b':param(1)}
p,c,rows=read('curve')
def C(*args,**kwargs):add('curve',rows,c,*args,**kwargs)
def CR(id,*urls):formula_ref(c,'curve',id,*urls)

# Classical curves and explicitly constructed examples.
C(34,'alysoid-parabolic-mannheim','Alysoid (parabolic Mannheim example)','differential-equation',A,[
    cparam('a*(2*t-tan(t))','-2*a*log(cos(t))',-1.35,1.35)],
    'Regular finite interval inside (-pi/2,pi/2); arclength from the vertex is s=a*tan(t).',
    'Curvature radius R=(a²+s²)/(2a). Unrolling along a line sends the center of curvature to a parabola; distinct from the catenary.',related=['catenary'])
C(37,'anguinea','Anguinea (serpentine cubic)','algebraic',A,[
    explicit('a**2*x/(x**2+a**2)','-8*a','8*a'),
    implicit('(x**2+a**2)*y-a**2*x')],
    'All real x; finite display interval. No real poles.',
    'Serpentine rational cubic; horizontal asymptote y=0.',related=['witch-of-agnesi'])
C(51,'bernoullian-quartic','Bernoullian quartic (two concentric circles)','algebraic',A,[
    witnesses(implicit('(4*y**2-5*a**2+2*x**2)**2-4*(4*a**2-x**2)*(a**2-x**2)'),
              ('0','3*a/2'),('0','-3*a/2'),('0','a/2'),('a','sqrt(3)*a/2'))],
    'Radii 2a and a; all choices of signed vertical intersections on the common x coordinate.',
    'Midpoints of concentric-circle intersections with parallel vertical lines. Quartic, not the Bernoulli lemniscate.',related=['circle','lemniscate-bernoulli'])
C(72,'capricornoid','Capricornoid (b=2a²)','algebraic',A,[
    polar('a*sin(theta)/(1+cos(theta)/sqrt(2))',0,'2*pi'),
    implicit('x**2*(x**2+y**2)-2*(a*y-x**2-y**2)**2')],
    'Signed-radius full turn; denominator is strictly positive.',
    'Normalized capricornoid quartic with the two signs covered by the signed-radius sweep.',closed='closed')
CR('capricornoid','https://mathworld.wolfram.com/Capricornoid.html')
C(94,'zahradnik-circle-line','Zahradnik cissoid (circle and exterior line)','construction',A,[
    polar('2*a/cos(theta)-a*cos(theta)','-pi/2','pi/2',False,False),
    dict(implicit('x*(x**2+y**2)-2*a*(x**2+y**2)+a*x**2'),relationToCanonical='algebraic_consequence')],
    'Pole at the origin on a circle of diameter a, line x=2a. Exclude both poles; the algebraic equation adds the origin.',
    'Difference of line and circle radial distances; a non-dioclean example.',related=['cissoid-diocles','right-strophoid'])
C(95,'clinoid','Clinoid (asymmetric exponential sum)','differential-equation',
    {'a':param(),'b':param(2),'c':param(-.5,'any real')},[
    explicit('b*exp(x/a)+c*exp(-x/a)','-3*a','3*a')],
    'a is a positive horizontal scale, b>0 and c is any real weight.',
    'Solves y″=y/a². Positive, zero and negative c give catenary, exponential and hyperbolic-sine regimes respectively.',related=['catenary'],
    presets=[dict(name='Symmetric',values={'b':1,'c':1}),dict(name='Exponential',values={'c':0})])
C(98,'conchal','Conchal (point-line distance product)','algebraic',{'a':param(),'c':param()},[
    witnesses(implicit('((x+a)**2+y**2)*(x-a)**2-c**4'),
              ('sqrt(a**2+c**2)','0'),('-sqrt(a**2+c**2)','0'))],
    'Focus (-a,0), directrix x=a; distance product c². Bounded implicit display, not a complete unbounded contour.',
    'Circular quartic. Unlike a conic, distance product rather than ratio is fixed.',
    presets=[dict(name='Smaller product',values={'c':.7}),dict(name='Larger product',values={'c':1.4})])
C(105,'cornoid','Cornoid','algebraic',A,[
    cparam('a*cos(t)*cos(2*t)','a*sin(t)*(1+2*cos(t)**2)',0,'2*pi')],
    'Complete periodic projection chart.',
    'Project a point of a circle on the line parallel to its radius through the opposite horizontal intersection.',closed='closed')
C(100,'durer-shell','Dürer shell curve','algebraic',B,[
    witnesses(implicit('(x**2+x*y+a*x-b**2)**2-(b**2-x**2)*(x-y+a)**2'),
              ('b','-a'),('-b','-a'),('0','a+b'),('0','a-b'))],
    'Positive construction scales a and b. Implicit display of the algebraic locus; no branch-completeness certification.',
    'Rational bicircular quartic of a sliding-segment construction.',related=['conchoid-nicomedes'])
CR('durer-shell','https://mathshistory.st-andrews.ac.uk/Curves/Durers/')
C(150,'fish-viviani-projection','Fish curve (oblique Viviani projection)','construction',A,[
    cparam('a*(1+cos(2*t)+2*sin(t))/sqrt(2)','a*sin(2*t)',0,'2*pi')],
    'Orthogonal projection onto the plane spanned by the y-axis and (1,0,1)/sqrt(2).',
    'An explicit member of the fish-curve projection family, not a universal projective algorithm.',closed='closed',related=['bifolium'])
C(156,'freeth-nephroid','Freeth nephroid','polar',A,[
    polar('a*(1+2*sin(theta/2))',0,'4*pi')],
    '4pi signed-radius sweep; the two half-angle periods must not be collapsed.',
    'Strophoid of a circle with pole at its center and fixed point on the circumference.',closed='closed',related=['nephroid','right-strophoid'])
CR('freeth-nephroid','https://mathworld.wolfram.com/FreethsNephroid.html')
sectors=[interval('-pi/6','pi/6',False,False),interval('pi/2','5*pi/6',False,False),interval('7*pi/6','3*pi/2',False,False)]
C(165,'humbert-cubic','Humbert cubic','algebraic',A,[
    polar_patches('a/cos(3*theta)**(1/3)',sectors),
    implicit('x**3-3*x*y**2-a**3')],
    'Three disjoint angular sectors on which cos(3theta)>0; endpoints are poles.',
    'Inverse of the three-pole sinusoidal spiral; homogeneous cubic level set.',related=['sinusoidal-spiral-three'])
C(178,'klein-quartic-real-affine','Klein quartic (real affine section)','algebraic',{},[
    witnesses(implicit('x**3*y+y**3+x'),('0','0'),('1','-0.6823278038280193'),('-1','1.324717957244746'))],
    'Real affine chart z=1 of the homogeneous quartic; finite viewport.',
    'Only the real plane equation is represented. No claim to display the complex projective genus-three Riemann surface.')
CR('klein-quartic-real-affine','https://mathworld.wolfram.com/KleinQuartic.html')
C(116,'lame-cubic','Lamé cubic','algebraic',A,[
    explicit('sign(a**3-x**3)*abs(a**3-x**3)**(1/3)','-3*a','3*a'),
    implicit('x**3+y**3-a**3')],
    'Real cube-root convention; at x=a the explicit chart has a vertical tangent.',
    'Algebraic cubic associated with the exponent-three Lamé family; distinct from the absolute-value superellipse.',related=['superellipse','fermat-quartic'])
C(185,'maltese-cross-sextic','Maltese cross (Besant sextic)','algebraic',A,[
    cparam('a*sin(t)*(1+cos(t)**2)','a*sin(t)**2*cos(t)',0,'2*pi')],
    'Signed periodic chart; cusps where 3cos²(t)=1.',
    'Where tangent and normal meet the x-axis at finite points, their intercepts satisfy T=N/2.',closed='closed',related=['astroid','cornoid'])
C(200,'orthotomic-ellipse','Orthotomic of an ellipse','construction',B,[
    cparam('2*a*b**2*cos(t)/(b**2*cos(t)**2+a**2*sin(t)**2)',
           '2*a**2*b*sin(t)/(b**2*cos(t)**2+a**2*sin(t)**2)',0,'2*pi')],
    'Pole at the center; both semiaxes positive.',
    'Reflection of the origin in each tangent line, equal to twice the pedal vector.',closed='closed',related=['pedal-ellipse','ellipse'])
C(252,'equilateral-trefoil','Equilateral trefoil (Longchamps trisectrix)','algebraic',A,[
    polar_patches('a/cos(3*theta)',sectors),
    dict(implicit('x**3-3*x*y**2-a*(x**2+y**2)'),relationToCanonical='algebraic_consequence')],
    'Three separate positive-radius sectors, avoiding the asymptote angles. The implicit polynomial adds the isolated origin.',
    'Three-branch epispiral and inverse of the three-petal rose.',related=['epispiral-two','rose','humbert-cubic'])
C(235,'tractrix-spiral','Tractrix spiral (constant polar tangent)','spiral',A,[
    cparam('a*cos(t)*cos(tan(t)-t)','a*cos(t)*sin(tan(t)-t)',-1.43,1.43)],
    'Parameter lies in (-pi/2,pi/2); truncated infinite-turn limit. The point at t=0 is a cuspidal meeting of branches.',
    'Polar radius a cos(t), angle tan(t)-t; polar tangent segment has constant length a away from the cusp.',related=['tractrix'])
for idx,id in [(34,'alysoid-parabolic-mannheim'),(94,'zahradnik-circle-line'),(150,'fish-viviani-projection'),(200,'orthotomic-ellipse')]:
    example(c,'curve',rows,idx,id)
# Link existing examples without inflating the mathematical catalogue.
for idx,ids in [(176,'sinusoidal-spiral-three'),(163,'hypocycloid;line'),(245,'astroid;evolute-ellipse'),
                (91,'cissoid-diocles;zahradnik-circle-line'),(112,'cissoid-diocles;right-strophoid'),
                (113,'cissoid-diocles;right-strophoid;zahradnik-circle-line')]:
    crossref(rows,idx,ids)
save(p,'curve',c,rows)

p,s,rows=read('surface')
def S(*args,**kwargs):add('surface',rows,s,*args,**kwargs)
def SR(id,*urls):formula_ref(s,'surface',id,*urls)
turn=ax(0,'2*pi',True)
S(68,'conocuneus','Conocuneus (regular circular-directrix patch)','ruled',A,[
    chart('a*u','a*u*cos(v)','a*sin(v)',ax(.15,2),turn),
    witnesses(implicit_surface('x**2*(a**2-z**2)-a**2*y**2'),('a','a','0'),('a','0','a'))],
    'Positive radial chart; at u=0 the directrix collapses onto the z-axis and is excluded.',
    'Conoid joining the z-axis to the circle in x=a, with horizontal generators.',related=['parabolic-conoid'])
S(83,'cyclotomic-circle','Cyclotomic surface (circle through origin)','algebraic',A,[
    chart('a*cos(u)**2*cos(v)','a*cos(u)*sin(u)*cos(v)','a*cos(u)*sin(v)',
          ax('-pi/2+0.12','pi/2-0.12'),ax('-pi/2+0.12','pi/2-0.12')),
    witnesses(implicit_surface('(x**2+y**2+z**2)*(x**2+y**2)-a**2*x**2'),('a','0','0'),('a/2','a/2','0'))],
    'Open nondegenerate chart; excludes the polar axis and zero-radius directrix point.',
    'Circles in planes through the z-axis, centered at the origin, radius a cos(u). The quartic also includes the z-axis.',related=['sphere'])
S(73,'cornucopia','Cornucopia (exponential spiral sections)','construction',A,[
    chart('a*(exp(v/5)+exp(v/2)*cos(u))*cos(v)',
          'a*(exp(v/5)+exp(v/2)*cos(u))*sin(v)','a*exp(v/2)*sin(u)',turn,ax(-6,-.35))],
    'Finite interval v<0 keeps the section radius less than its radial center distance; no global embedding claim.',
    'Exponential circular sections following a planar logarithmic spiral.',related=['seashell','helix-tube'])
SR('cornucopia','https://mathworld.wolfram.com/Cornucopia.html')
S(88,'darboux-screw-parabola','Darboux surface (screw-swept parabola)','construction',A,[
    chart('a*(u+2)*cos(v)','a*(u+2)*sin(v)','a*(u**2+v)',ax(-1,1),ax('-pi','pi'))],
    'Finite regular screw sweep; no periodic height identification.',
    'Rigid motions preserve the generating parabola as it rotates and translates.',related=['helicoid','monge-ellipse-molding'])
S(154,'milk-carton','Milk carton (ruled regular band)','ruled',A,[
    chart('a*(1+u)*cos(v)','a*(1-u)*sin(v)','a*u',ax(-.95,.95),turn),
    witnesses(implicit_surface('(a-z)**2*x**2+(a+z)**2*y**2-(a**2-z**2)**2'),('a','0','0'),('0','a','0'),('3*a/2','0','a/2'))],
    'Restricted to -a<z<a; endpoint line segments and pinch geometry are excluded.',
    'Straight generators through perpendicular skew lines z=±a and the midplane circle; horizontal sections are ellipses.',related=['conocuneus','plucker-conoid'])
S(192,'rotoid-full-twist','Rotoid (circular spine, one full twist)','ruled',A,[
    chart('(3*a+v*cos(u))*cos(u)','(3*a+v*cos(u))*sin(u)','v*sin(u)',turn,ax('-a','a'))],
    'One full rotation of a normal-plane line about the tangent to a circle of radius 3a. Periodic open chart.',
    'Ordinary full-turn seam, not a Möbius half-twist; general rotoid construction remains separate.',related=['mobius-strip','torus'])
S(173,'tannery-pear','Tannery pear (regular meridian patch)','revolution',A,[
    chart('a*sin(u)*cos(v)','a*sin(u)*sin(v)','4*sqrt(2)*a*sin(u/2)',ax(.06,'pi-0.06'),turn)],
    'Regular patch excluding the cone point u=0 and spherical coordinate pole u=pi.',
    'The metric is a²(2+cos u)² du²+a²sin²u dv²; no geodesic-closure verification is implied.',
    curvature={'K':'2/(a**2*(2+cos(u))**3)'},related=['sphere','spheroid'])
SR('tannery-pear','https://orbifolds.com/Publications/Publication%20PDFs/oninfinitely.pdf')
# Pedal of an ellipsoid: the foot of the tangent plane from its center.
h='sqrt(9*cos(u)**2*cos(v)**2+4*sin(u)**2*cos(v)**2+sin(v)**2)'
S(174,'pedal-ellipsoid','Pedal of an ellipsoid (3:2:1 axes)','construction',A,[
    chart(f'a*{h}*cos(u)*cos(v)',f'a*{h}*sin(u)*cos(v)',f'a*{h}*sin(v)',
          turn,ax('-pi/2+0.05','pi/2-0.05')),
    witnesses(implicit_surface('(x**2+y**2+z**2)**2-a**2*(9*x**2+4*y**2+z**2)'),('3*a','0','0'),('0','2*a','0'),('0','0','a'))],
    'Unit-normal chart excluding the coordinate poles. Implicit equation adds the isolated origin.',
    'Support distance times unit normal is the orthogonal projection of the origin onto its tangent plane.',related=['ellipsoid'])
S(181,'polar-developable-helix','Polar developable of a circular helix','ruled',A,[
    chart('-a*cos(u)+v*sin(u)/sqrt(2)','-a*sin(u)-v*cos(u)/sqrt(2)','a*u+v/sqrt(2)',
          ax('-2*pi','2*pi'),ax('a/5','2*a'))],
    'Helix radius and pitch parameter both a. Positive rulings exclude the cuspidal edge.',
    'Lines through curvature centers in binormal directions; regular developable chart.',curvature={'K':'0'},related=['tangent-developable','helix-tube'])
S(215,'sine-torus-sector','Sine torus (first kind, regular sector)','construction',A,[
    chart('a*(3+cos(v))*cos(u)','a*(3+cos(v))*sin(u)','a*sin(u)*sin(v)',
          ax(.06,'pi-0.06'),turn)],
    'One sector of the k=1 sine torus; vanishing ellipse axes at u=0 and pi are excluded.',
    'Variable normal-plane ellipse with one semiaxis a and signed sinusoidal second semiaxis; only the regular sector is launched.',related=['torus'])
# Sievert local chart: C=1 in the published real parametrization, scale a.
coef='(2/(2-sin(v)**2*cos(u)**2))'
phi='(-u/sqrt(2)+atan(sqrt(2)*tan(u)))'
r=f'({coef}*sqrt(2*(1+sin(u)**2))*sin(v))'
S(200,'sievert-positive-curvature','Sievert surface (C=1, regular patch)','constant-curvature',A,[
    chart(f'a*{r}*cos({phi})',f'a*{r}*sin({phi})',
          f'a*(log(tan(v/2))+2*{coef}*cos(v))',ax(-1.2,1.2),ax(.18,1.38))],
    'Restricted away from angular endpoints and the v=pi/2 rank-degenerate locus.',
    'Analytical constant Gaussian curvature local patch; uniform coordinate scale a.',curvature={'K':'1/a**2'},related=['sphere'])
SR('sievert-positive-curvature','https://mathworld.wolfram.com/SievertsSurface.html')
for idx,id in [(83,'cyclotomic-circle'),(88,'darboux-screw-parabola'),(192,'rotoid-full-twist'),(174,'pedal-ellipsoid'),(181,'polar-developable-helix')]:
    example(s,'surface',rows,idx,id)
for idx,ids in [(100,'pedal-ellipsoid'),(159,'sphere'),(27,'catenoid;helicoid'),(185,'conocuneus;milk-carton;cyclotomic-circle'),
                (221,'sphere;catenoid;dini'),(67,'cone;tannery-pear'),(179,'plane')]:
    crossref(rows,idx,ids)
save(p,'surface',s,rows)
# Match translated paths using exactly the existing normalized-path rule.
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
