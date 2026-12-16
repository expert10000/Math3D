"""CA-12 / SA-13: curated definitions and explicit family examples; never claim an unread equation image was transcribed."""
from catalogue_batch_helpers import *
A={'a':param()}
p,c,rows=read('curve')
def C(*args,**kw):add('curve',rows,c,*args,**kw)
def W(rep,*points):
    rep['witnesses']=[dict(zip(('x','y','z'),q)) for q in points];return rep
def ref(data,id,url):
    next(e for e in data if e['id']==id)['source']['formulaReferences']=[url]
C(32,'alain-juhel-quartic','Alain (Juhel) quartic, bounded lobes','algebraic',A,[
 cparam('a*cos(t)/(1-sin(t)**2/4)','a*cos(t)*sin(t)/(2*(1-sin(t)**2/4))',0,'2*pi'),
 W(implicit('(x*x-y*y)**2-a*a*x*x+4*a*a*y*y'),('a','0'),('0','0'))],
 'Alpha=a, beta=2a; bounded real lobes pass through an ordinary node.', 'The quartic obtained by an elliptic cone and hyperbolic paraboloid projection.',closed='closed')
ref(c['curves'],'alain-juhel-quartic','https://mathworld.wolfram.com/AlainsCurve.html')
C(47,'atriphthaloid-sextic','Atriphthaloid (circular sextic)','algebraic',A,[
 W(implicit('x**4*(x*x+y*y)-(2*a*x*x-a**3)**2'),('a','0'),('a/2','sqrt(15)*a/2'))],
 'Normalized positive constants 2a and a³. Bounded implicit window only; no global branch count.',
 'Sextic from a radial equation x² r = ±(2a x²−a³).',caps=['implicit-contouring'])
ref(c['curves'],'atriphthaloid-sextic','https://mathworld.wolfram.com/Atriphtaloid.html')
C(104,'gaichenkov-translating-line','Gaichenkov (uniformly translating line example)','construction',A,[
 cparam('a*t','a*(t*sqrt(t*t-1)-acosh(t))/2',1,4)],
 'Uniform line translation along x; t≥1; speed at t is a t. Bounded example of the second construction on the source page.',
 'Integrate dy/dt=a sqrt(t²−1). Scalar acceleration is constant; the uniformly rotating original problem is distinct.',relationship='Second, translating-line construction; the rotating initial-value problem remains unimplemented.')
C(133,'double-heart-tangent-circles','Double-heart (internally tangent circles median branch)','construction',A,[
 cparam('a*cos(t)','a*(sin(t)+sqrt(4-(cos(t)-1)**2))/2',.02,'pi-.02')],
 'Circle centers (0,0),(a,0), radii a,2a; upper-upper median branch with tangency endpoint excluded.',
 'Average the ordinates of two internally tangent circles over their shared abscissa interval.',relationship='Explicit subexample of the tangent-circle polyzomal construction, not a transcription of the original quartic.')
# Elastica: theta angle oscillation; x'=1-2m sn², y'=2 sqrt(m) sn dn; integrate epsilon and cn.
C(139,'elastica-jacobi-half','Euler elastica (Jacobi m=1/2)','transcendental',A,[
 cparam('a*(2*jacobiepsilon(t,0.5)-t)','-sqrt(2)*a*jacobicn(t,0.5)',-6,6)],
 'Arc coordinate t; librational elastica at m=1/2; directrix y=0 after rotation. Native Jacobi functions.',
 'Unit-speed (up to a) planar rod satisfying curvature proportional to the signed distance from the directrix.',caps=['native-special-functions'])
C(170,'atzema-inverse-caustic','Atzema spiral (circular inverse caustic)','construction',A,[
 cparam('a*(sin(t)/t-2*cos(t)-t*sin(t))','a*(-cos(t)/t-2*sin(t)+t*cos(t))',1,'1+2*pi')],
 't≥1, one bounded branch. Reflected rays envelope the circle of radius 2a.',
 'Inverse reflection caustic of a circle centered at the radiant point.')
ref(c['curves'],'atzema-inverse-caustic','https://mathworld.wolfram.com/AtzemaSpiral.html')
C(182,'lhospital-reaction-quintic','L’Hospital constant reaction quintic','algebraic',A,[
 cparam('a*(t**5/10-t/2)','a*(1+t*t)**2/4',-2,2)],
 'Downward vertical coordinate; energy convention speed²=2gy. Bounded polynomial chart.',
 'The normal reaction divided by mg equals −1 with the oriented normal, hence its magnitude is constant.')
C(225,'right-serpentine-one','Right serpentine 1','algebraic',A,[
 cparam('a*t**3/(1+t*t)','a*t/(1+t*t)',-5,5),
 W(implicit('y*(x+y)**2-a*a*x'),('0','0'),('a/2','a/2'))],
 'Normalized rational cubic with parameter t=(x+y)/a.', 'A rational shear of Newton’s serpentine; the projective isolated point is not part of this real affine trace.')
ref(c['curves'],'right-serpentine-one','https://dspace.univ-bba.dz/server/api/core/bitstreams/8a2879c5-55a6-40d1-b8c9-c96692962fe4/content')
F='x*(x*x+y*y)**3-(3*x*x-7*y*y)*(x*x+y*y)**2+x*(3*x*x-19*y*y)*(x*x+y*y)-(x**4-18*x*x*y*y-5*y**4)-7*x*y*y+y*y'
C(224,'lemoine-concurrency-septic','Lemoine concurrency septic','algebraic',{},[
 W(implicit(F,(-2,3,-2,2)),('0','0'),('1','0'))],
 'Published degree-seven equation, bounded implicit contour; concurrency degeneracies not filtered.',
 'Algebraic locus associated with concurrency of triangle altitude, median and bisector.',caps=['implicit-contouring'],relationship='The source gives the polynomial as text; independently checked exact witnesses.')
C(232,'skipping-rope-jacobi','Skipping rope (Jacobi sn arch)','transcendental',A,[
 cparam('a*t','a*jacobisn(t,0.5)',0,'2*1.8540746773013719')],
 'Normalized arch with parameter m=1/2 and endpoints at zeros of sn (numerical K).',
 'Troposkein satisfies the elliptic rod rotation equation; this is one fixed-amplitude arch.',caps=['native-special-functions'])
# Loop field flux ∝ sqrt(x/m)*[(1-m/2)K−E]; reference is flux at (1/2,0), coil radius 1.
m='(4*x/((1+x)**2+y*y))'
flux=lambda m,x:f'sqrt({x}/{m})*((1-{m}/2)*elliptick({m})-elliptice({m}))'
# x/m constant at reference, m=8/9.
C(187,'circular-coil-flux-line','Circular coil magnetic flux level (meridian patch)','transcendental',{},[
 W(implicit(flux(m,'x')+'-'+flux('(8/9)','(1/2)'),(.2,.65,-.5,.5)),('1/2','0'))],
 'Unit coil; positive radius x and axial coordinate y. Box excludes wire and m>.98. One bounded flux contour.',
 'Level of cylindrical flux r A_phi yields a meridian magnetic field line.',caps=['implicit-contouring','native-special-functions'])
ref(c['curves'],'circular-coil-flux-line','https://pmc.ncbi.nlm.nih.gov/articles/PMC7085578/')
# Family/theory pages are links, not implementations.
for idx,ids in [(241,'rose;lissajous;epitrochoid'),(127,'rose;lissajous;epitrochoid'),(246,'right-strophoid'),(126,'epicycloid;hypocycloid'),(159,'ellipse;elliptic-cubic;fermat-quartic')]:
 link(rows,idx,ids,'related_example')
save(p,'curve',c,rows)
p,s,rows=read('surface')
def S(*args,**kw):add('surface',rows,s,*args,**kw)
# Gray formula, computed by the native square-lattice Fourier evaluator.
S(74,'costa-minimal-patch','Costa minimal surface (square-lattice chart)','minimal',A,[
 chart('a*costax(u,v)','a*costay(u,v)','a*costaz(u,v)',ax(.075,.925),ax(.075,.925))],
 'Open rectangle inside the square lattice; all three punctures on the boundary excluded. Native square Weierstrass P and zeta.',
 'Gray’s normalized Costa coordinates, with translation constants omitted. The complete surface is a punctured torus; this rectangular patch does not weld periods.',
 topology='Analytic full surface has genus one and three ends; this chart is not a closed torus or global embedding certificate.',caps=['native-special-functions'])
ref(s['surfaces'],'costa-minimal-patch','https://gaceta.rsme.es/abrir.php?id=381')
# Finite Riemann: g=rho*(z²+3)/(z²−1), omega=dz, rho=1/2; primitives written in real coordinates.
D='((u*u-v*v-1)**2+4*u*u*v*v)'
re=f'(u*(u*u+v*v-1)/{D})';im=f'(-v*(u*u+v*v+1)/{D})'
S(189,'riemann-finite-lopez-ros','Finite Riemann minimal surface (López–Ros chart)','minimal',A,[
 chart(f'a*(3*u/8+{re})',f'a*(-5*v/8+{im})','a*(u+log(((u-1)**2+v*v)/((u+1)**2+v*v)))/2',ax(-2,2),ax(.12,2))],
 'Upper half-plane rectangle avoids the two finite punctures; rho=1/2. Full surface can self-intersect.',
 'Real Weierstrass primitives for g=(z²+3)/(2(z²−1)), omega=dz. Catenoid-type and planar ends are truncated.',curvature={'H':'0'})
ref(s['surfaces'],'riemann-finite-lopez-ros','https://home.hiroshima-u.ac.jp/fujimori/x3d-finiteriemann3.html')
# Circular Riemann example r=1/cn(sqrt(2)u), c'=r². Distinct from finite Riemann.
T='(sqrt(2)*u)';sn=f'jacobisn({T},0.5)';cn=f'jacobicn({T},0.5)';dn=f'jacobidn({T},0.5)';ep=f'jacobiepsilon({T},0.5)'
S(52,'riemann-skew-catenoid','Riemann minimal example (skew catenoid patch)','minimal',A,[
 chart(f'a*(sqrt(2)*({sn}*{dn}/{cn}-{ep}+{T}/2)+cos(v)/{cn})',f'a*sin(v)/{cn}','a*u',ax(-1,1),ax(0,'2*pi',True))],
 'Horizontal circles; bounded between asymptotic planes. Parameter m=1/2. The periodic continuation is not generated.',
 'Circle radius r=1/cn(sqrt(2)u|1/2), center c with c′=r² and r′²=r⁴−1; these identities give H=0.',caps=['native-special-functions'])
# Surface theory/other-dimensional pages: only mathematically pertinent examples.
for idx,ids in [(152,'sphere;torus'),(134,'clifford-stereographic'),(135,'sphere'),(136,'torus;clifford-stereographic'),(151,'sphere;torus;mobius-strip'),(211,'translation-wave'),(140,'klein-bottle'),(146,'elliptic-paraboloid'),(147,'elliptic-paraboloid'),(148,'hyperbolic-paraboloid'),(149,'elliptic-paraboloid')]:
 # 3-manifold and Klein quartic are not equivalent to these 2D examples; don't link misleadingly.
 if idx in [152,211,140]:continue
 link(rows,idx,ids,'related_example')
save(p,'surface',s,rows)
fr=list(csv.DictReader((p/'source-coverage-fr.csv').open(encoding='utf-8-sig')))
normalize=lambda url:url.replace('/surfaces.gb/','/surfaces/').lower()
en={normalize(r['source_url']):r for r in rows if r['atlas_ids']}
for r in fr:
    if normalize(r['source_url']) in en and not r['atlas_ids']:
        linked=en[normalize(r['source_url'])]
        r['atlas_ids']=linked['atlas_ids'];r['status']='candidate_translation_path_match' if linked['status']=='candidate_definition' else 'related_example_translation_path_match'
with (p/'source-coverage-fr.csv').open('w',encoding='utf-8-sig',newline='') as f:
    writer=csv.DictWriter(f,fieldnames=list(fr[0]),lineterminator='\n');writer.writeheader();writer.writerows(fr)
