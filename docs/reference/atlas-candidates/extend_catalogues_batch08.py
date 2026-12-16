"""CA-08 / SA-08 independent construction examples and native special-function promotion."""
from catalogue_batch_helpers import *
A={'a':param()}
p,c,rows=read('curve')
new={'besace-viviani','catalan-roulette','jerabek-k2','divergent-parabola','chasles-homogeneous-cubic','kiss-quintic','holditch-ellipse','negative-pedal-ellipse','barycentric-circle','sici-native'}
c['curves']=[e for e in c['curves'] if e['id'] not in new]
def C(*args,**kw):add('curve',rows,c,*args,**kw)
def W(rep,*points):
    rep['witnesses']=[dict(zip(('x','y','z'),q)) for q in points];return rep
def related(rows,idx,ids):link(rows,idx,ids,'related_example')
def refs(data,id,*urls):
    next(e for e in data['curves' if 'curves' in data else 'surfaces'] if e['id']==id)['source']['formulaReferences']=list(urls)
C(54,'besace-viviani','Besace (oblique Viviani projection)','construction',A,[
    cparam('a*(cos(t)**2+cos(t)*sin(t))/sqrt(2)','a*sin(t)',0,'2*pi')],
    'Full periodic chart, horizontal projection at 45 degrees.','Projection of a Viviani curve onto a plane parallel to its cylinder axis; a specific besace member.',closed='closed',
    related=['lemniscate-gerono'],relationship='Specific projection constructed from the geometric definition.')
C(79,'catalan-roulette','Catalan roulette curve','polar',A,[
    dict(kind='polar',variable='theta',expressions={'r':'a/(1-theta**2)'},plotIntervals=[interval(-6,-1,True,False),interval(-1,1,False,False),interval(1,6,False,True)])],
    'Three separated bounded signed-radius intervals; poles at ±1 are excluded.','Evolute of the tractrix spiral and inverse roulette for a circle tangent to its base.',related=['tractrix-spiral'])
refs(c,'catalan-roulette','https://mathworld.wolfram.com/CatalanCurve.html')
C(174,'jerabek-k2','Jerabek curve (k=2)','polar',A,[polar('a*(2*cos(theta)-1)/(2-cos(theta))',0,'2*pi')],
    'Signed radius, fixed ratio OP/OA=2.','With A=(a,0), P=2a(cos θ,sin θ), M lies on OP and (P−A)⋅(M−A)=0.',closed='closed')
C(130,'divergent-parabola','Divergent parabola (nondegenerate cubic)','algebraic',A,[
    W(implicit('a*y**2-x**3-a**2*x-a**3'),('0','a'),('0','-a'),('a','sqrt(3)*a'))],
    'Bounded plotting window on a real nonsingular cubic.','An example of the Newton family y²=P3(x), with three distinct roots over the complex numbers, one real.',related=['elliptic-cubic','nodal-cubic'])
C(111,'chasles-homogeneous-cubic','Chasles cubic (homogeneous example)','algebraic',A,[
    W(implicit('x**3+y**3-a**2*y'),('0','0'),('0','a'),('0','-a'),('-a*6**(1/3)','2*a'))],
    'Fixed finite real viewport.','A member of the Chasles family: a homogeneous cubic in x,y equal to a linear y term.')
C(177,'kiss-quintic','Kiss curve (quintic)','algebraic',A,[
    cparam('a*(1-t**2)','a*t*(1-t**2)**2',-1.6,1.6),
    implicit('a*y**2-(a-x)*x**4/a**2')],
    'Finite chart including the tangential closing point at x=0 and the unbounded branches truncated in t.','Normalized meridian of the kiss surface; y²=(1−x)x⁴ in unit coordinates.')
refs(c,'kiss-quintic','https://mathworld.wolfram.com/KissSurface.html')
q='sqrt((1-cos(t)**2/16-sin(t)**2/4)/(4*sin(t)**2+cos(t)**2))'
C(164,'holditch-ellipse','Holditch curve (ellipse chord midpoint)','construction',A,[
    cparam(f'-4*a*sin(t)*{q}',f'a*cos(t)*{q}',0,'2*pi')],
    'Ellipse semiaxes 2a,a; chord length a. Both endpoints exist at every direction.','The midpoint of a fixed-length chord sliding around an ellipse.',closed='closed')
C(192,'negative-pedal-ellipse','Negative pedal of an ellipse','construction',A,[
    cparam('a*cos(t)*(4*cos(t)**2+7*sin(t)**2)/2','a*sin(t)*(sin(t)**2-2*cos(t)**2)',0,'2*pi')],
    'Ellipse semiaxes 2a,a; pole at center. Envelope chart includes cusp limits.','Envelope of the lines through the ellipse points perpendicular to their radial vectors.',closed='closed',related=['pedal-ellipse'])
C(48,'barycentric-circle','Barycentric curve of a uniformly traversed circle','construction',A,[
    cparam('a*sinc(t)','a*t*sinc(t/2)**2/2',0,'2*pi')],
    'Includes the continuous limit at t=0; one turn of the generating circle.','Centroid of the portion of a uniformly parametrized circular arc between 0 and t.')
C(230,'sici-native','Si–Ci curve (native special functions)','transcendental',A,[
    cparam('a*ci(t)','a*si(t)',.02,64)],
    'Positive bounded real parameter; Ci is singular at zero; native numerical range ends at 64.',
    'Real cosine and sine integrals evaluated by bounded native binary64 quadrature; independent series approximation retained.',
    caps=['native-special-functions'],related=['sici-series'])
link(rows,230,'sici-native;sici-series','candidate_definition')
cornu=next(e for e in c['curves'] if e['id']=='cornu-spiral')
cornu['requiresCapabilities']=['native-special-functions']
cornu['domainNotes']='Finite normalized Fresnel interval [-3,3] inside the native bounded special-function domain [-8,8].'
cornu['geometryNotes']='Normalized Fresnel integrals evaluated by bounded native binary64 quadrature; not an asymptotic or complex backend.'
for idx,ids in [(41,'witch-of-agnesi'),(204,'epicycloid'),(205,'epitrochoid'),(250,'tractrix-spiral'),(239,'right-strophoid'),(217,'kiss-quintic'),(216,'folium-family;lemniscate-gerono'),(228,'teardrop-sextic')]:
    related(rows,idx,ids)
save(p,'curve',c,rows)
p,s,rows=read('surface')
new={'oloid-support-patch','constant-pressure-tower','focal-parabolic-cylinder','guimard-related-roof','kiss-surface','spherical-catacaustic-patch'}
s['surfaces']=[e for e in s['surfaces'] if e['id'] not in new]
def S(*args,**kw):add('surface',rows,s,*args,**kw)
cv='cos(u)/(1-cos(u))'
S(166,'oloid-support-patch','Oloid (regular supporting-ruling patch)','ruled',A,[
    chart(f'a*((1-v)*cos(u)+v*(1+{cv}))','a*(1-v)*sin(u)',f'a*v*sqrt(1-({cv})**2)',ax('pi/2+0.1','pi-0.1'),ax(.04,.96))],
    'One interior developable patch; two equal circles in perpendicular planes, each through the other center. Boundary circles and endpoints excluded.',
    'Each ruling joins a common supporting tangent-plane pair on the defining circles. No complete hull or seam claim.',curvature={'K':'0'})
S(112,'constant-pressure-tower','Tower with constant pressure (exponential radius)','revolution',A,[
    chart('a*exp(-u)*cos(v)','a*exp(-u)*sin(v)','a*u',ax(-1,3),ax(0,'2*pi',True))],
    'Finite height range; positive exponential radius.','Revolution of a logarithmic meridian about its asymptote. Cross-sectional area decays exponentially with height.')
S(110,'focal-parabolic-cylinder','Focal sheet of a parabolic cylinder','construction',A,[
    chart('-a*u**3','a*v','a*(1+3*u**2/2)',ax(.15,2),ax(-2,2))],
    'Positive regular branch, excludes the singular line of the evolute.','Locus of the finite principal curvature centers of z=x²/(2a), extruded along y.',curvature={'K':'0'},related=['parabolic-cylinder'])
S(121,'guimard-related-roof','Guimard-related sinusoidal ruled roof','ruled',A,[
    chart('a*v*cos(u)','a*v*sin(u)','a*((1-v)*sin(u)+v*sin(2*u))',ax(0,'2*pi',True),ax(.12,1))],
    'Positive radial parameter avoids the axis degeneracy.','Independent example of straight rulings from a sinusoidally moving axial point to a two-arch cylindrical sinusoid.',
    relationship='Related construction example, not a transcription of the historical roof formula.')
related(rows,121,'guimard-related-roof')
S(109,'kiss-surface','Kiss surface (quintic of revolution)','algebraic',A,[
    W(dict(kind='implicit',expressions={'F':'a**3*(x**2+y**2)-(a-z)*z**4'},plotBox=[-4,4,-4,4,-4,4],relationToCanonical='equivalent'),
    ('0','0','0'),('0','0','a'),('a*sqrt(2)','0','-a'),('0','a*sqrt(2)','-a'))],
    'Whole bounded implicit locus with singular origin; negative-z branch included.','Revolution of the kiss quintic around its x-axis (renamed z).',
    caps=['implicit-contouring','singularity-masks'])
refs(s,'kiss-surface','https://mathworld.wolfram.com/KissSurface.html')
X='a*(3*cos(u)-cos(3*u))/4';R='a*(3*sin(u)-sin(3*u))/4'
S(53,'spherical-catacaustic-patch','Spherical catacaustic (parallel-line envelope patch)','construction',A,[
    chart(X,f'({R})*cos(v)',f'({R})*sin(v)',ax(.15,1.4),ax(0,'2*pi',True))],
    'Regular meridian patch of the reflected-line envelope, not a finite-distance optical simulation.',
    'Envelope of the meridional reflected lines for a spherical mirror under parallel incidence, then rotated about the incidence axis. Related example, not all catacaustics.',
    relationship='Independent geometric reflected-line envelope example.')
related(rows,53,'spherical-catacaustic-patch')
for idx,ids in [(176,'whitney-umbrella;cartan-umbrella'),(220,'roman-surface;cross-cap-projective'),(182,'ellipsoid'),(105,'cylinder;cone'),(26,'sphere')]:
    related(rows,idx,ids)
save(p,'surface',s,rows)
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
