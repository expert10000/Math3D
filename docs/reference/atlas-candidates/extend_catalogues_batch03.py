"""Alphabetical batch 03. Independent formula conventions and derived subfamilies.

Run batch 02 first on the original seed, then this batch. The current checked-in
catalogues already include both. Re-running batch 03 is idempotent.
"""
from catalogue_batch_helpers import *

def formula_ref(data, mode, id, *urls):
    next(e for e in data[mode+'s'] if e['id']==id)['source']['formulaReferences']=list(urls)

def witnesses(rep, *points):
    rep['witnesses']=[dict(zip(('x','y','z')[:len(p)], p)) for p in points]
    return rep

def implicit_surface(F, box=(-4,4,-4,4,-4,4), relation='equivalent', points=()):
    return witnesses(dict(kind='implicit',expressions=dict(F=F),plotBox=list(box),relationToCanonical=relation),*points)

def crossref(rows, idx, ids):
    row=next(r for r in rows if int(r['source_link_id'])==idx)
    # Never overwrite an existing candidate or earlier mapping.
    if not row['atlas_ids']:link(rows,idx,ids,'related_example')

A={'a':param()}
B={'a':param(2),'b':param(1)}
p,c,rows=read('curve')
def C(*args,**kwargs):add('curve',rows,c,*args,**kwargs)
def CR(id,*urls):formula_ref(c,'curve',id,*urls)

# Classical algebraic and polar families.
C(58,'bicorn','Bicorn','algebraic',A,[
    cparam('a*sin(t)','a*cos(t)**2*(2+cos(t))/(3+sin(t)**2)',0,'2*pi'),
    implicit('y**2*(a**2-x**2)-(x**2+2*a*y-a**2)**2')],
    'Full periodic chart; cusps at (±a,0).','The quartic equation is checked against the rational trigonometric chart.',closed='closed')
CR('bicorn','https://mathworld.wolfram.com/Bicorn.html')
C(59,'bifolium','Bifolium (regular double folium)','algebraic',A,[
    polar('4*a*sin(theta)**2*cos(theta)',0,'pi'),implicit('(x**2+y**2)**2-4*a*x*y**2')],
    'Signed polar radius; theta spanning pi traces the full curve.','A quartic pedal-curve example of the deltoid.',closed='closed',related=['deltoid'])
CR('bifolium','https://mathworld.wolfram.com/Bifolium.html')
C(153,'folium-family','Kepler folium (axially symmetric family)','algebraic',{
    'a':param(),'b':param(2,'nonnegative')},[
    polar('a*cos(theta)*(4*sin(theta)**2-b)',0,'pi'),
    implicit('(x**2+y**2)*(x**2+y**2+a*b*x)-4*a*x*y**2')],
    'b is a dimensionless shape coefficient. b=0 is the bifolium; b=4 gives the simple folium up to reflection and scale.',
    'A family of quartics containing double- and three-lobed regimes; no inferred loop-count proof.',
    closed='closed',related=['bifolium','deltoid'],presets=[
    dict(name='Bifolium',values={'b':0}),dict(name='Trifolium example',values={'b':1}),dict(name='Simple folium',values={'b':4})])
CR('folium-family','https://mathworld.wolfram.com/KeplersFolium.html')
C(68,'bullet-nose','Bullet-nose quartic','algebraic',B,[
    dict(kind='parametric',variable='t',expressions=dict(x='a*sin(t)',y='b*tan(t)'),plotIntervals=[
        interval('-pi/2','pi/2',False,False),interval('pi/2','3*pi/2',False,False)]),
    implicit('(a**2-x**2)*y**2-b**2*x**2')],
    'Both branches are drawn separately, with poles at odd multiples of pi/2 excluded.',
    'Vertical asymptotes x=±a, two branches through the origin.',related=['crosscurve','hyperbola'])
CR('bullet-nose','https://mathcurve.com/courbes2d.gb/puntiforme/puntiforme.shtml','https://en.wikipedia.org/wiki/Bullet-nose_curve')
C(255,'ceva-trisectrix','Ceva trisectrix','algebraic',A,[
    polar('a*(1+2*cos(2*theta))',0,'2*pi'),
    implicit('(x**2+y**2)**3-a**2*(3*x**2-y**2)**2')],
    'Signed radius, full 2pi sweep.','From equal lengths OP=PQ=QM, the nontrivial radius is a(4 cos²(theta)-1).',
    closed='closed',related=['maclaurin-trisectrix','rose'])
C(136,'durer-folium','Dürer folium','polar',A,[
    polar('a*sin(theta/2)',0,'4*pi'),
    implicit('a**4*y**2+4*(x**2+y**2)**3-4*a**2*(x**2+y**2)**2')],
    'A 4pi signed-radius interval is used; origin is included.','Half-angle polar curve, distinct from the pedal folium family.',
    closed='closed',related=['rose'])
CR('durer-folium','https://mathworld.wolfram.com/DuererFolium.html')
C(114,'duplicatrix-cubic','Duplicatrix cubic (toxoid)','algebraic',A,[
    cparam('a*(1+t**2)','a*t*(1+t**2)',-3,3),
    dict(implicit('x**3-a*(x**2+y**2)'),relationToCanonical='algebraic_consequence')],
    't=tan(theta); x≥a on the real parametrized branch. The implicit polynomial adds the isolated origin.',
    'Projection construction yields r cos³(theta)=a. The isolated origin must not be launched as an equivalent contour.',
    related=['cissoid-diocles','kampyle'])
C(115,'elliptic-cubic','Nonsingular elliptic cubic (three real roots)','algebraic',A,[
    witnesses(implicit('y**2-x**3+a**2*x'),('0','0'),('a','0'),('-a','0'),('2*a','sqrt(6*a**3)'))],
    'a>0 gives a nonzero discriminant; bounded implicit display only.',
    'Weierstrass normal form with compact oval and unbounded real component. No elliptic-function parametrization is claimed.',related=['nodal-cubic'])
C(154,'parabolic-folium','Right parabolic folium (nodal example)','algebraic',A,[
    cparam('a*(1-t**2)','a*t*(1-t**2)',-2.5,2.5),
    implicit('a*y**2-x**2*(a-x)')],
    't real; finite display interval. The nodal loop is traced for -1≤t≤1.',
    'Nodal rational cubic, equivalent by reflection and scaling to a nodal-cubic form; included as a named parameter convention.',
    related=['nodal-cubic'])
C(155,'simple-folium','Simple folium (Kepler egg)','algebraic',A,[
    polar('a*cos(theta)**3','-pi/2','pi/2'),implicit('(x**2+y**2)**2-a*x**3')],
    'Closed chart with both ends at the origin.','Single-loop quartic, the b=4 folium regime after reflection and rescaling.',
    closed='closed',related=['folium-family','duplicatrix-cubic'])
C(244,'teardrop-sextic','Teardrop (degree-six example)','algebraic',A,[
    cparam('a*sin(t)**2','a*sin(t)**5*cos(t)',0,'pi'),
    implicit('a**4*y**2-x**5*(a-x)')],
    'Closed loop x in [0,a]; degree-six example of a higher-order teardrop.',
    'The n=4 example uses a higher-order tip than the piriform quartic.',closed='closed',related=['piriform-quartic','parabolic-folium'])

# Explicit construction examples rather than claiming general-purpose operators.
C(171,'inverse-ellipse','Inversion of a centred ellipse','construction',
    {'a':param(2),'b':param(1),'q':param(1.5)},[
    cparam('q**2*a*cos(t)/(a**2*cos(t)**2+b**2*sin(t)**2)',
           'q**2*b*sin(t)/(a**2*cos(t)**2+b**2*sin(t)**2)',0,'2*pi'),
    dict(implicit('(x**2+y**2)**2-q**4*(x**2/a**2+y**2/b**2)'),relationToCanonical='algebraic_consequence')],
    'a,b,q>0. The ellipse avoids the inversion pole; the polynomial includes an extraneous origin.',
    'Constructed using I(P)=q²P/|P|², not a general inversion tool.',closed='closed',related=['ellipse'])
C(218,'radial-ellipse','Radial of an ellipse','construction',B,[
    cparam('-(a**2*sin(t)**2+b**2*cos(t)**2)*cos(t)/a',
           '-(a**2*sin(t)**2+b**2*cos(t)**2)*sin(t)/b',0,'2*pi')],
    'Positive semiaxes, full periodic chart.',
    'Radius-of-curvature vectors of the ellipse translated to the origin.',closed='closed',related=['ellipse','evolute-ellipse'])
C(189,'median-wave-graphs','Median of two trigonometric graphs','construction',A,[
    explicit('a*(sin(x)+cos(2*x))/2','-2*pi','2*pi')],
    'Vertical correspondence at equal x.','Midpoints between y=a sin(x) and y=a cos(2x); an explicit example, not a general curve-matching solver.',related=['sinusoid'])
C(131,'equal-speed-pursuit','Straight-line pursuit (equal speeds)','differential-equation',A,[
    explicit('(x**2-a**2)/(4*a)-a*log(x/a)/2','a/100','a')],
    'Pursuer begins at (a,0), target at (0,0), target moves along positive y; x decreases towards zero.',
    'Solves the equal-speed pursuit ODE x y″=sqrt(1+y′²), y(a)=y′(a)=0. The infinite tail is not included.')
C(223,'slider-crank-midpoint','Slider-crank midpoint (inline example)','construction',A,[
    cparam('a*(cos(t)+sqrt(4-sin(t)**2)/2)','a*sin(t)/2',0,'2*pi')],
    'Crank radius a, connecting rod length 2a; slider constrained to the x-axis on the positive-root branch.',
    'Midpoint of the connecting rod; geometry derived from the fixed rod length.',closed='closed')
C(169,'watt-linkage-branch','Watt linkage (one radial branch)','construction',A,[
    polar('a*sqrt(9-(sin(theta)+sqrt(2.25-cos(theta)**2))**2)',0,'2*pi')],
    'Centres distance 2a, circle radii 3a, connecting rod length 3a. One positive radial branch.',
    'Locus of the midpoint of the rod in a specific linkage regime; other branches are not asserted.',closed='closed')
CR('watt-linkage-branch','https://mathworld.wolfram.com/WattsCurve.html')

# Explicit related examples and source aliases, without manufacturing duplicate definitions.
for idx,ids in [
 (33,'circle;folium-descartes;fermat-quartic'),(57,'cassini-oval;cartesian-oval'),(214,'cassini-oval'),
 (90,'circle;simple-folium'),(109,'cissoid-diocles;nodal-cubic;elliptic-cubic'),
 (141,'elliptic-cubic'),(115,'elliptic-cubic'),
 (87,'epitrochoid;hypotrochoid'),(135,'duplicatrix-cubic'),
 (142,'parabola'),(203,'fermat-spiral'),(212,'rose'),(60,'bifolium'),
 (254,'rose'),(253,'folium-family'),(208,'ellipse'),
 (209,'cubic-parabola;semicubical-parabola'),(213,'fermat-quartic;bicorn;bullet-nose'),
 (220,'circle;cissoid-diocles;duplicatrix-cubic'),(227,'ceva-trisectrix;teardrop-sextic'),
 (211,'dinostratus-quadratrix'),(197,'maclaurin-trisectrix;ceva-trisectrix'),
 (49,'cycloid;epicycloid;hypocycloid'),(201,'ellipse'),
 (107,'line;circle;ellipse')]:crossref(rows,idx,ids)
for idx, id in [(171,'inverse-ellipse'),(218,'radial-ellipse'),(189,'median-wave-graphs'),(131,'equal-speed-pursuit'),(223,'slider-crank-midpoint'),(169,'watt-linkage-branch')]:
    link(rows,idx,id,'related_example')
    next(e for e in c['curves'] if e['id']==id)['source']['relationship']='Specific independently derived example of the referenced construction; not a general operator.'
save(p,'curve',c,rows)

p,s,rows=read('surface')
def S(*args,**kwargs):add('surface',rows,s,*args,**kwargs)
def SR(id,*urls):formula_ref(s,'surface',id,*urls)
turn=ax(0,'2*pi',True)
S(47,'cartan-umbrella','Cartan umbrella (regular conical patch)','algebraic',A,[
    chart('a*u*cos(v)','a*u*sin(v)','a*u*sin(v)**3',ax(.1,2),turn),
    implicit_surface('z*(x**2+y**2)-y**3',relation='algebraic_consequence',points=(('0','0','a'),('0','0','-a')))],
    'u>0; full angle. Implicit polynomial includes the entire isolated z-axis, not just the conical sheet.',
    'The graph z=y³/(x²+y²) is homogeneous of degree one; K=0 on the regular chart.',
    curvature={'K':'0'},related=['whitney-umbrella','cone'])
SR('cartan-umbrella','https://planetmath.org/cartansumbrella')
S(50,'catalan-ruled','Catalan ruled surface (sinusoidal example)','ruled',A,[
    chart('a*v','a*(sin(u)+v*cos(u))','a*u',ax('-pi','pi'),ax(-2,2))],
    'Generators are parallel to the xy-plane; u identifies a horizontal plane.',
    'A ruled Catalan surface, not Catalan’s minimal surface.',related=['parabolic-conoid','catalan-minimal'])
S(77,'cross-cap-projective','Cross-cap (hemisphere chart)','nonorientable',A,[
    chart('a*sin(u)*sin(v)*cos(v)','a*sin(2*u)*sin(v)**2','a*cos(2*u)*sin(v)**2',turn,ax(0,'pi/2'))],
    'A hemisphere chart with equatorial antipodal identification. The pole and rank loss require special handling.',
    'A projective-plane image with self-intersection and singular points.',
    topology='Real projective-plane parametrization; distinct sheets and boundary identification are not welded.',
    caps=['immersion-aware-mesh','projective-identification','rank-masks'],related=['roman-surface','whitney-umbrella'])
SR('cross-cap-projective','https://mathworld.wolfram.com/Cross-Cap.html')
# Apéry's polynomial sphere immersion. Substitute a unit spherical chart into
# the homogeneous polynomials; the equatorial identification is reference-only.
X='(sin(v)*cos(u))';Y='(sin(v)*sin(u))';Z='cos(v)'
# On the unit sphere ss=1, eliminating redundant factors before serialization.
bx=f'a*((2*{X}**2-{Y}**2-{Z}**2)+2*{Y}*{Z}*({Y}**2-{Z}**2)+{Z}*{X}*({X}**2-{Z}**2)+{X}*{Y}*({Y}**2-{X}**2))/2'
by=f'a*sqrt(3)*(({Y}**2-{Z}**2)+{Z}*{X}*({Z}**2-{X}**2)+{X}*{Y}*({Y}**2-{X}**2))/2'
bz=f'a*({X}+{Y}+{Z})*(({X}+{Y}+{Z})**3+4*({Y}-{X})*({Z}-{Y})*({X}-{Z}))/8'
S(45,'boy-apery','Boy surface (Apéry polynomial chart)','nonorientable',A,[
    chart(bx,by,bz,turn,ax(0,'pi/2'))],
    'Unit hemisphere; antipodal equatorial points map to equal positions. Chart coordinates themselves may degenerate at the pole.',
    'Polynomial immersion of the projective plane. No global numerical rank or self-intersection certification is claimed.',
    topology='Immersed real projective plane; reference only because global identification and immersion-aware mesh are required.',
    caps=['immersion-aware-mesh','projective-identification','rank-masks'],related=['cross-cap-projective','roman-surface'])
SR('boy-apery','https://mathworld.wolfram.com/BoySurface.html')
S(142,'kummer-quartic-mu2','Kummer quartic (mu²=2 affine slice)','algebraic',{},[
    implicit_surface('(x**2+y**2+z**2-2)**2-5*((1-z)**2-2*x**2)*((1+z)**2-2*y**2)',points=(
        ('0','0','sqrt((3+sqrt(5))/4)'),('0','0','-sqrt((3+sqrt(5))/4)'),('sqrt((3-sqrt(5))/8)','sqrt((3-sqrt(5))/8)','0'),('-sqrt((3+sqrt(5))/8)','sqrt((3+sqrt(5))/8)','0')))],
    'Affine w=1, mu²=2 and lambda=5; finite implicit box. Avoids the mu²=1 Roman-surface special case.','Quartic algebraic surface; singularity topology is not inferred from the equation.',
    caps=['implicit-contouring','singularity-masks'],related=['cayley-nodal-cubic','barth-sextic'])
SR('kummer-quartic-mu2','https://mathworld.wolfram.com/KummerSurface.html')
S(175,'bouligand-pillow','Bouligand pillow (distance-sum locus)','algebraic',A,[
    implicit_surface('sqrt(y**2+z**2)+sqrt(x**2+z**2)-2*a',points=(
        ('2*a','0','0'),('0','2*a','0'),('a','a','0'),('0','0','a'),('0','0','-a')))],
    'Two fixed perpendicular coordinate axes in z=0; sum of distances equals 2a.',
    'Un-squared distance equation selects the pillow alone, not the difference-of-distances components.',
    caps=['implicit-contouring','implicit-domain-filter'])
S(202,'sine-surface','Sine surface','immersion',A,[
    chart('a*sin(u)','a*sin(v)','a*sin(u+v)',turn,turn),
    implicit_surface('4*x**2*y**2*z**2+a**2*(x-y-z)*(x+y-z)*(x-y+z)*(x+y+z)',relation='algebraic_consequence')],
    'Doubly periodic chart. Multiple points may share XYZ; the implicit polynomial alone is not used as a topology certificate.',
    'Immersed periodic sine surface, not a single-valued height graph.',
    topology='Parametric torus; coincident spatial samples are not merged.',caps=['immersion-aware-mesh'],related=['torus'])
SR('sine-surface','https://mathworld.wolfram.com/SineSurface.html')
S(216,'second-tractroid','Second tractroid','revolution',A,[
    chart('a*(v-tanh(v))*cos(u)','a*(v-tanh(v))*sin(u)','a/cosh(v)',turn,ax(.15,4))],
    'Rotate the positive-x tractrix branch about its perpendicular symmetry axis; exclude the limiting apex and unbounded tail.',
    'Radial coordinate grows while height decreases. Distinct from rotation about the tractrix asymptote.',
    related=['pseudosphere','gabriel-horn'])
S(71,'constant-slope-ellipse','Constant-slope surface (elliptic embankment)','ruled',A,[
    chart('2*a*cos(u)+v*cos(u)/sqrt(2*(cos(u)**2+4*sin(u)**2))',
          'a*sin(u)+2*v*sin(u)/sqrt(2*(cos(u)**2+4*sin(u)**2))','v/sqrt(2)',turn,ax(0,'2*a'))],
    'Outward normals to a planar ellipse, with straight generators at 45° to the horizontal.',
    'Regular outward patch, constant slope and developable K=0.',curvature={'K':'0'},related=['cone'])
S(158,'monge-ellipse-molding','Monge molding (elliptic tube example)','construction',A,[
    chart('2*a*cos(u)+a*cos(v)*cos(u)/(5*sqrt(cos(u)**2+4*sin(u)**2))',
          'a*sin(u)+2*a*cos(v)*sin(u)/(5*sqrt(cos(u)**2+4*sin(u)**2))','a*sin(v)/5',turn,turn)],
    'Elliptic planar directrix with a circular normal-plane profile of radius a/5.',
    'The profile is swept without twisting around a planar ellipse. Fixed radius below its minimum radius of curvature.',
    topology='Doubly periodic local chart; welding is not performed.',related=['torus','helix-tube'])
S(106,'equidistance-sphere-plane','Equidistance surface of a sphere and plane','construction',A,[
    height('a/2+(x**2+y**2)/(6*a)',ax('-2*a','2*a'),ax('-2*a','2*a'))],
    'Plane z=0 and sphere radius a centred at (0,0,2a); select external equal-distance centres above the plane.',
    'Solving sqrt(x²+y²+(z-2a)²)=z+a gives this paraboloid.',
    curvature={'K':'1/(9*a**2*(1+(x**2+y**2)/(9*a**2))**2)'},related=['revolution-paraboloid','sphere','plane'])
S(165,'normal-surface-helicoid','Normal surface along a helicoid helix','ruled',A,[
    chart('a*cos(u)+v*sin(u)/sqrt(2)','a*sin(u)-v*cos(u)/sqrt(2)','a*u+v/sqrt(2)',ax('-2*pi','2*pi'),ax('-a','a'))],
    'Helicoid radius a, pitch parameter a; v is signed displacement along its unit normal.',
    'Ruled by the normals of the helicoid along its fixed-radius helix; not a general normal-surface constructor.',
    related=['helicoid'])
S(224,'zindler-conoid-sector','Zindler conoid (tangent-wave sector)','ruled',A,[
    chart('a*u*cos(v)','a*u*sin(v)','a*tan(2*v)',ax(.1,2),ax('-pi/4+0.06','pi/4-0.06')),
    implicit_surface('z*(x**2-y**2)-2*a*x*y',relation='algebraic_consequence')],
    'One sector of the tangent wave z=a tan(2v), with positive radius and excluded asymptotes.',
    'Right conoid with horizontal generators. The full cubic includes the double axis; the visible chart is only one sector.',
    related=['plucker-conoid','parabolic-conoid'])

for idx,ids in [
 (24,'cayley-nodal-cubic;kummer-quartic-mu2'),(58,'torus;circled-helicoid'),
 (78,'cayley-nodal-cubic;cayley-ruled-cubic;cartan-umbrella'),(85,'kummer-quartic-mu2;bouligand-pillow'),
 (76,'sphere;pseudosphere'),(157,'monge-ellipse-molding'),
 (206,'parabolic-conoid;plucker-conoid'),(178,'roman-surface;cross-cap-projective;boy-apery'),
 (167,'mobius-strip;cross-cap-projective'),(186,'cartan-umbrella;cone'),
 (193,'catalan-ruled;normal-surface-helicoid'),(208,'sphere;torus;plane'),
 (209,'sphere;torus;second-tractroid'),(201,'kummer-quartic-mu2;barth-sextic'),
 (80,'tangent-developable')]:crossref(rows,idx,ids)
for idx, id in [(50,'catalan-ruled'),(71,'constant-slope-ellipse'),(158,'monge-ellipse-molding'),(106,'equidistance-sphere-plane'),(165,'normal-surface-helicoid')]:
    link(rows,idx,id,'related_example')
    next(e for e in s['surfaces'] if e['id']==id)['source']['relationship']='Specific independently derived example of the referenced surface family; not a general operator.'
save(p,'surface',s,rows)
# Match translated paths without treating translations as additional definitions.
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
