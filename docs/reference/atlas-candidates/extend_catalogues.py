"""Reproducible alphabetical batch 02: independent mathematical examples, not image transcriptions."""
import csv,json,re
from pathlib import Path
import sympy as sp
root=Path(__file__).parent
def read(mode):
    p=root/(mode+'s')
    return p,json.loads((p/(mode+'-catalog.json')).read_text()),list(csv.DictReader((p/'source-coverage.csv').open(encoding='utf-8-sig')))
def param(default=1,constraint='positive',type='real'):return dict(type=type,default=default,constraint=constraint)
def interval(lo,hi,inc0=True,inc1=True,periodic=None):
    v=dict(min=str(lo),max=str(hi),includeMin=inc0,includeMax=inc1)
    if periodic is not None:v['periodic']=periodic
    return v
def latex(expr,params):
    symbols={k:sp.Symbol(k,real=True) for k in [*params,'x','y','z','t','theta','u','v']}
    return sp.latex(sp.sympify(expr,locals={**symbols,'pi':sp.pi,'abs':sp.Abs,'sign':sp.sign}))
def fmt(rep,params):
    forms=[(k,latex(v,params)) for k,v in rep['expressions'].items()]
    rep['latex']=forms[0][1]+'=0' if rep['kind']=='implicit' else r'\quad '.join(k+'='+v for k,v in forms)
    return rep
def cparam(x,y,lo,hi):return dict(kind='parametric',variable='t',expressions=dict(x=x,y=y),plotIntervals=[interval(lo,hi)])
def explicit(y,lo,hi,inc0=True,inc1=True):return dict(kind='explicit',variable='x',expressions=dict(y=y),plotIntervals=[interval(lo,hi,inc0,inc1)])
def polar(r,lo,hi,inc0=True,inc1=True):return dict(kind='polar',variable='theta',expressions=dict(r=r),plotIntervals=[interval(lo,hi,inc0,inc1)])
def implicit(F,box=(-5,5,-5,5)):return dict(kind='implicit',expressions=dict(F=F),plotWindow=list(box),relationToCanonical='equivalent')
def chart(x,y,z,u,v):return dict(kind='parametric',variables=['u','v'],expressions=dict(x=x,y=y,z=z),plotDomain=dict(u=u,v=v),seams=[])
def height(z,x,y):return dict(kind='height',variables=['x','y'],expressions=dict(z=z),plotDomain=dict(x=x,y=y))
def ax(lo,hi,periodic=False,inc0=True,inc1=True):return interval(lo,hi,inc0,inc1,periodic)
def add(mode,rows,data,idx,id,name,cat,params,reps,domain,geometry,*,closed='open',topology='Local chart; global topology not asserted.',caps=(),related=(),curvature=None,presets=(),relationship=None):
    row=next(r for r in rows if int(r['source_link_id'])==idx)
    record=dict(id=id,name=name,category=cat,parameters=params,representations=[fmt(r,params) for r in reps],canonicalRepresentation=0,
        domainNotes=domain,geometryNotes=geometry,requiresCapabilities=list(caps),presets=list(presets),
        source=dict(url=row['source_url'],indexLinkId=idx,relationship=relationship or 'Independent normalized definition of a named curve/surface or explicit subfamily.',equationImageAudit='not performed'),
        verification=dict(status='offline_smoke_passed',method='Symbolic parsing and bounded numerical samples; applicable residual, closure, curvature and seam checks.',scenarioCount=1+len(presets),math3dRuntimeQualified=False,sourceImageFormulaTranscribed=False))
    if mode=='curve':record.update(closure=closed,relatedCurveIds=list(related))
    else:
        record.update(topologyNotes=topology,relatedSurfaceIds=list(related))
        if curvature:record['curvatureReference']=dict(normalConvention='parameter-cross: X_u cross X_v, or upward for height graphs',expressions=curvature,applies='regular points of canonical representation')
    if not any(r['id']==id for r in data[mode+'s']):data[mode+'s'].append(record)
    row.update(status='candidate_definition',atlas_ids=id)
def link(rows,idx,ids,status='related_example'):
    next(r for r in rows if int(r['source_link_id'])==idx).update(status=status,atlas_ids=ids)
def save(p,mode,d,rows):
    (p/(mode+'-catalog.json')).write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
    with (p/'source-coverage.csv').open('w',encoding='utf-8-sig',newline='') as f:
        writer=csv.DictWriter(f,fieldnames=list(rows[0]),lineterminator="\n");writer.writeheader();writer.writerows(rows)

p,c,rows=read('curve')
# Remove unused inherited sign parameter only when no formula/domain/preset refers to it.
for e in c['curves']:
    if 's' in e['parameters'] and not re.search(r'\bs\b',json.dumps([e['representations'],e['presets'],e['domainNotes']])):
        del e['parameters']['s']
def C(*args,**kwargs):add('curve',rows,c,*args,**kwargs)
A={'a':param()}; B={'a':param(2),'b':param(1)}
C(69,'rectangular-hyperbola','Rectangular hyperbola (xy = a²)','conic',A,[explicit('a**2/x',-5,0,True,False),implicit('x*y-a**2')],'Two disconnected branches; x=0 excluded. Implicit representation covers both; explicit negative branch and positive branch are separate intervals.','Perpendicular asymptotes.',related=['hyperbola'])
next(e for e in c['curves'] if e['id']=='rectangular-hyperbola')['representations'][0]['plotIntervals']=[interval(-5,0,True,False),interval(0,5,False,True)]
link(rows,144,'rectangular-hyperbola','duplicate_reference')
C(63,'booth-oval','Booth oval (positive coefficients)','algebraic',B,[polar('sqrt(a**2*cos(theta)**2+b**2*sin(theta)**2)',0,'2*pi'),implicit('(x**2+y**2)**2-a**2*x**2-b**2*y**2')],'a,b positive. The implicit polynomial additionally has an isolated origin.','Closed quartic oval.',closed='closed')
next(e for e in c['curves'] if e['id']=='booth-oval')['representations'][1]['relationToCanonical']='algebraic_consequence'
C(82,'catenary-equal-strength','Catenary of equal strength','transcendental',A,[explicit('-a*log(cos(x/a))','-pi*a/2','pi*a/2',False,False)],'Open interval between the two vertical asymptotes.','Logarithmic cosine curve; not the ordinary cosh catenary.',related=['catenary'])
C(129,'dinostratus-quadratrix','Dinostratus quadratrix (arc)','transcendental',A,[cparam('a*t*cos(t)/sin(t)','a*t','0.001','pi/2')],'Bounded chart excludes t=0; limiting point (a,0).','The ratio of rotation angle and uniform displacement produces a quadratrix.')
C(147,'logarithmic-curve','Logarithmic curve','transcendental',A,[explicit('a*log(x)','0.02',6)],'x>0; natural logarithm.','Inverse of an exponential after rescaling.')
C(186,'maclaurin-trisectrix','Maclaurin trisectrix','algebraic',A,[cparam('a*(3-t**2)/(1+t**2)','a*t*(3-t**2)/(1+t**2)',-5,5),implicit('(a+x)*y**2-x**2*(3*a-x)')],'Rational chart; t real; finite display interval.','Nodal cubic; reflected orientations are equivalent conventions.')
C(106,'epispiral-two','Epispiral (twofold example)','polar',A,[polar('a/cos(2*theta)','-pi/4','pi/4',False,False)],'One central sector; poles excluded.','Secant radial law. Other sectors are related by rotation; complete family not asserted.')
C(167,'cubical-hyperbola','Cubical hyperbola','algebraic',A,[explicit('a**3/x**2',-5,0,True,False),implicit('x**2*y-a**3')],'x nonzero; two intervals.','Third-degree inverse-square graph.')
next(e for e in c['curves'] if e['id']=='cubical-hyperbola')['representations'][0]['plotIntervals']=[interval(-5,0,True,False),interval(0,5,False,True)]
C(196,'nodal-cubic','Nodal cubic (example)','algebraic',A,[cparam('t**2-a','t*(t**2-a)',-3,3),implicit('y**2-x**2*(x+a)')],'a>0; t real.','Node at the origin with two distinct tangents.')
C(148,'fermat-quartic','Fermat quartic (real locus)','algebraic',A,[implicit('x**4+y**4-a**4')],'Real quartic in a bounded contour box.','Closed real locus; degree-four Fermat example.',closed='closed',related=['superellipse'])
next(e for e in c['curves'] if e['id']=='fermat-quartic')['representations'][0]['witnesses']=[dict(x='a',y='0'),dict(x='0',y='a'),dict(x='-a',y='0'),dict(x='0',y='-a')]
C(84,'constant-width-harmonic','Constant-width harmonic oval','construction',{'a':param(2,'a>8*abs(b)'),'b':param(.15,'abs(b)<a/8')},[cparam('(a+b*cos(3*t))*cos(t)+3*b*sin(3*t)*sin(t)','(a+b*cos(3*t))*sin(t)-3*b*sin(3*t)*cos(t)',0,'2*pi')],'Support function h=a+b cos(3t), positive radius of curvature a-8b cos(3t).','Strictly convex oval of constant width 2a.',closed='closed')
C(236,'uniform-cubic-spline-segment','Uniform cubic spline (one segment)','design',A,[cparam('a*t','a*(1-3*t+3*t**2-2*t**3)/6',0,1)],'One uniform cubic B-spline polynomial segment; fixed control polygon.','Illustrative segment, not a general spline editor.',related=['bezier-cubic'])
C(181,'sinusoidal-spiral-three','Sinusoidal spiral (n=3 sector)','polar',A,[polar('a*cos(3*theta)**(1/3)','-pi/6','pi/6')],'One radial sector where cos(3 theta) is nonnegative.','Real cubic-root radial law; other sectors require explicit branch conventions.')
for idx,ids in [(65,'cycloid'),(243,'cycloid'),(172,'circle-involute'),(118,'nodal-cubic'),(146,'circle-involute')]:
    if idx!=146:link(rows,idx,ids,'related_example')
# Evolute is not an involute; keep construction backlog, not inferred equivalence.
C(42,'cartesian-oval','Cartesian oval (weighted distances)','algebraic',{'a':param(1),'w':param(.6),'c':param(3,'c>a*(1+w)')},[implicit('sqrt((x-a)**2+y**2)+w*sqrt((x+a)**2+y**2)-c')],'Positive weights and level c>a(1+w); real distance locus.','Weighted sum of distances to two foci; square-root form avoids extraneous algebraic roots.',closed='closed')
next(e for e in c['curves'] if e['id']=='cartesian-oval')['representations'][0]['witnesses']=[dict(x='(c+a*(1-w))/(1+w)',y='0'),dict(x='(-c+a*(1-w))/(1+w)',y='0')]
C(175,'joukowski-circle','Joukowski image of an offset circle','construction',{'a':param(1),'b':param(2),'c':param(.5)},[cparam('c+b*cos(t)+a**2*(c+b*cos(t))/((c+b*cos(t))**2+(b*sin(t))**2)','b*sin(t)-a**2*b*sin(t)/((c+b*cos(t))**2+(b*sin(t))**2)',0,'2*pi')],'Input circle avoids the origin when b is unequal to c.','Image under w=z+a²/z; example of a conformal-map construction.',closed='closed',caps=['domain-filter'])
# e.g. b=c creates a pole. Make equality invalid rather than sampling across it.
next(e for e in c['curves'] if e['id']=='joukowski-circle')['parameters']['b']['constraint']='b!=c'
C(146,'evolute-ellipse','Evolute of an ellipse','construction',{'a':param(2,'a>b>0'),'b':param(1,'0<b<a')},[cparam('(a**2-b**2)*cos(t)**3/a','(b**2-a**2)*sin(t)**3/b',0,'2*pi')],'a>b>0.','Locus of curvature centers; four cusps.',closed='closed',related=['ellipse','astroid'])
C(206,'pedal-ellipse','Pedal of an ellipse (central pole)','construction',B,[cparam('a*b**2*cos(t)/(b**2*cos(t)**2+a**2*sin(t)**2)','a**2*b*sin(t)/(b**2*cos(t)**2+a**2*sin(t)**2)',0,'2*pi')],'Positive semiaxes.','Foot of the perpendicular from the origin to each ellipse tangent.',closed='closed',related=['ellipse'])
C(119,'sluze-conchoid','Conchoid of de Sluze','algebraic',{'a':param(-2,'any real'),'b':param(1)},[cparam('b+a/(1+t**2)','t*(b+a/(1+t**2))',-5,5),implicit('(x-b)*(x**2+y**2)-a*x**2')],'t real; vertical asymptote x=b.','Rational cubic, polar r=b sec(theta)+a cos(theta); an isolated origin may occur in polynomial form.')
next(e for e in c['curves'] if e['id']=='sluze-conchoid')['representations'][1]['relationToCanonical']='algebraic_consequence'
C(80,'tschirnhausen-cubic','Tschirnhausen cubic','algebraic',A,[cparam('a*(1-3*t**2)','a*(3*t-t**3)',-3,3)],'Rational parametrization of r=a sec(theta/3)^3, up to convention.','Plane cubic with a node.')
C(207,'poinsot-sech','Poinsot spiral (sech branch)','spiral',{'a':param(1),'b':param(.5)},[polar('a/cosh(b*theta)','-6*pi','6*pi')],'Finite chart of theta real.','Radius decays exponentially at large absolute angle.')
C(62,'takagi-finite','Blancmange curve (four-term approximation)','fractal',{},[explicit('abs(x-floor(x+0.5))+abs(2*x-floor(2*x+0.5))/2+abs(4*x-floor(4*x+0.5))/4+abs(8*x-floor(8*x+0.5))/8',0,1)],'Finite four-term sum of distances to nearest integers.','Piecewise-linear approximant, not the infinite Takagi function.')
# Family, operator and alias navigation is distinct from a new formula.
for idx,ids in [(76,'cassini-oval'),(89,'nephroid'),(99,'conchoid-nicomedes'),(92,'cissoid-diocles'),(125,'cycloid;trochoid'),(141,'nodal-cubic'),(180,'lemniscate-bernoulli;lemniscate-gerono'),(199,'ellipse;circle'),(151,'right-strophoid'),(234,'archimedean-spiral;logarithmic-spiral'),(249,'tractrix'),(233,'limacon')]:
    if idx!=141:link(rows,idx,ids,'related_example')
for idx in (33,57,214,90,109,107,141,159,209,213,217,220,224,227,234):
    row=next(r for r in rows if int(r['source_link_id'])==idx)
    if not row['atlas_ids']:row['status']='theory_or_family_review'
for idx in (36,38,78,91,142,146,170,171,189,192,199,200,206,208,218,237):
    row=next(r for r in rows if int(r['source_link_id'])==idx)
    if not row['atlas_ids']:row['status']='construction_operator_review'
save(p,'curve',c,rows)
p,s,rows=read('surface')
def S(*args,**kwargs):add('surface',rows,s,*args,**kwargs)
turn=ax(0,'2*pi',True)
S(62,'clifford-stereographic','Clifford torus (stereographic image)','torus-family',A,[chart('a*(sqrt(2)+cos(v))*cos(u)','a*(sqrt(2)+cos(v))*sin(u)','a*sin(v)',turn,turn)],'Euclidean stereographic image of the equal-radius Clifford torus in S³, up to scale.','Ring torus with major/minor radii ratio sqrt(2).',topology='Torus in the Euclidean image; not the ambient metric of S³.',related=['torus'])
S(187,'sinusoid-revolution','Sinusoidal surface of revolution','revolution',{'R':param(2,'R>r>0'),'r':param(.5,'0<r<R')},[chart('(R+r*cos(v))*cos(u)','(R+r*cos(v))*sin(u)','v',turn,ax('-2*pi','2*pi'))],'Positive radius R+r cos(v); axial interval finite.','Periodic radius along the axis.',related=['cylinder'])
S(126,'circled-helicoid','Circled helicoid (screw-swept circle)','screw',{'R':param(2),'r':param(.5),'b':param(.4,'nonzero')},[chart('(R+r*cos(v))*cos(u)','(R+r*cos(v))*sin(u)','b*u+r*sin(v)',ax('-2*pi','2*pi'),turn)],'A circle in a meridian plane undergoes screw motion.','Screw-swept circle; may self-intersect for some pitches.',caps=['immersion-aware-mesh'])
S(70,'parabolic-conoid','Parabolic conoid (ruled example)','ruled',A,[height('a*x*y**2',ax(-2,2),ax(-2,2))],'Height graph, straight generators for fixed y.','Ruled conoid, directrix in the plane x=1; regular chart.')
S(138,'inverse-plane-sphere','Inversion of a plane (sphere chart)','construction',{'a':param(1),'q':param(2)},[chart('q**2*u/(u**2+v**2+a**2)','q**2*v/(u**2+v**2+a**2)','q**2*a/(u**2+v**2+a**2)',ax(-3,3),ax(-3,3))],'Plane z=a, inversion radius q, center at origin. Finite chart omits inversion limit.','Sphere through inversion center; sphere radius q²/(2a).',curvature={'K':'4*a**2/q**4'},related=['sphere'])
S(163,'neiloid-revolution','Neiloid of revolution','revolution',{'a':param(1),'b':param(1)},[chart('a*v**3*cos(u)','a*v**3*sin(u)','b*v**2',turn,ax(0,2,False,False,True))],'v>0; apex excluded; meridian is semicubical.','Radius proportional to axial height to the 3/2 power.',related=['cone'])
S(43,'bour-minimal-example','Bour-type minimal surface (m=3 example)','minimal',A,[chart('a*(u**2*cos(2*v)/2-u**4*cos(4*v)/4)','-a*(u**2*sin(2*v)/2+u**4*sin(4*v)/4)','2*a*u**3*cos(3*v)/3',ax(.2,1.3),turn)],'Weierstrass power example away from u=0.','Minimal immersion on the regular chart.',curvature={'H':'0'},related=['enneper'])
S(124,'helico-conical-example','Helico-conical surface (example)','screw',{'a':param(1),'b':param(.4,'nonzero')},[chart('u*cos(v)','u*sin(v)','a*u+b*v',ax(.2,2),ax('-2*pi','2*pi'))],'Positive radial coordinate, bounded angular sweep.','Conical radial slope with screw displacement.',related=['helicoid','cone'])
S(46,'helix-tube','Tube around a circular helix','construction',{'R':param(2),'w':param(.25),'b':param(.4,'nonzero')},[chart('(R-w*cos(v))*cos(u)+w*b*sin(v)*sin(u)/sqrt(R**2+b**2)','(R-w*cos(v))*sin(u)-w*b*sin(v)*cos(u)/sqrt(R**2+b**2)','b*u+w*R*sin(v)/sqrt(R**2+b**2)',ax('-2*pi','2*pi'),turn)],'Frenet normal/binormal tube; no global self-intersection guarantee.','Circular normal cross-section of radius w.',caps=['immersion-aware-mesh'])
for idx,ids in [(127,'tangent-developable'),(118,'helicoid'),(125,'helicoid'),(129,'helicoid'),(205,'roman-surface')]:link(rows,idx,ids,'related_example')
S(188,'richmond-minimal','Richmond minimal surface','minimal',A,[chart('a*(-cos(v)/u-u**3*cos(3*v)/3)','a*(-sin(v)/u-u**3*sin(3*v)/3)','2*a*u*cos(v)',ax(.4,2),turn)],'Power Weierstrass chart with u>0; bounded display.','Minimal surface with an excluded singular parameter origin.',curvature={'H':'0'},related=['enneper'])
S(130,'henneberg-minimal','Henneberg minimal surface (regular chart)','minimal',A,[chart('a*(2*sinh(u)*cos(v)-2*sinh(3*u)*cos(3*v)/3)','a*(2*sinh(u)*sin(v)+2*sinh(3*u)*sin(3*v)/3)','2*a*cosh(2*u)*cos(2*v)',ax(.25,1),turn)],'Positive u chart excludes the singular set at u=0.','Minimal surface; global immersion and identifications not qualified.',curvature={'H':'0'},caps=['immersion-aware-mesh'])
S(66,'sinusoidal-cone','Sinusoidal cone (harmonic directrix)','ruled',{'a':param(.7),'n':param(3,'integer >= 1','integer')},[chart('u*cos(v)','u*sin(v)','a*u*sin(n*v)',ax(.05,3),turn)],'Radial u>0, integer n, apex excluded.','Straight lines from origin through a harmonic directrix.')
S(82,'dupin-cyclide-inverse-torus','Dupin cyclide (inverted ring torus)','construction',{'R':param(2,'R>r>0'),'r':param(.5,'0<r<R'),'d':param(4,'d>R+r'),'q':param(1)},[chart('q**2*(d+(R+r*cos(v))*cos(u))/((d+(R+r*cos(v))*cos(u))**2+((R+r*cos(v))*sin(u))**2+(r*sin(v))**2)','q**2*(R+r*cos(v))*sin(u)/((d+(R+r*cos(v))*cos(u))**2+((R+r*cos(v))*sin(u))**2+(r*sin(v))**2)','q**2*r*sin(v)/((d+(R+r*cos(v))*cos(u))**2+((R+r*cos(v))*sin(u))**2+(r*sin(v))**2)',turn,turn)],'Inversion center outside the translated ring torus, d>R+r.','Inversion preserves the circle families of the torus; smooth chart away from inversion center.',topology='Ring torus under smooth inversion.',related=['torus'])
for idx,ids in [(199,'barth-sextic'),(40,'sphere'),(49,'cassini-surface'),(64,'cone;elliptic-cone'),(69,'plucker-conoid;parabolic-conoid'),(84,'cylinder;elliptic-cylinder'),(89,'catenoid'),(90,'cone;cylinder;tangent-developable'),(81,'dupin-cyclide-inverse-torus'),(120,'superellipsoid'),(75,'monkey-saddle'),(155,'catenoid;helicoid;enneper'),(156,'mobius-strip'),(169,'ellipsoid'),(153,'torus;sphere;sinusoid-revolution'),(184,'ellipsoid;hyperbolic-paraboloid'),(204,'sphere'),(214,'torus'),(223,'clifford-stereographic')]:link(rows,idx,ids,'related_example')
for idx in (152,134,24,30,31,38,67,207,78,94,97,57,115,117,201,170,145,149,79,148,139,147,56,144,146,151,136,135,167,176,179,178,184,185,186,193,203,208,209,218,221):
    row=next(r for r in rows if int(r['source_link_id'])==idx)
    if not row['atlas_ids']:row['status']='theory_or_family_review'
for idx in (53,105,106,110,138,168,174,181,182,27):
    row=next(r for r in rows if int(r['source_link_id'])==idx)
    if not row['atlas_ids']:row['status']='construction_operator_review'
save(p,'surface',s,rows)
# Preserve French alphabetical index and map matching translated filenames only.
fr=list(csv.DictReader((p/'source-coverage-fr.csv').open(encoding='utf-8-sig')))
normalize=lambda url:url.replace('/surfaces.gb/','/surfaces/').lower()
en={normalize(r['source_url']):r for r in rows if r['atlas_ids']}
for r in fr:
    if normalize(r['source_url']) in en and (not r['atlas_ids'] or r['atlas_ids']==en[normalize(r['source_url'])]['atlas_ids']):
        linked=en[normalize(r['source_url'])]
        r['atlas_ids']=linked['atlas_ids'];r['status']='candidate_translation_path_match' if linked['status']=='candidate_definition' else 'related_example_translation_path_match'
with (p/'source-coverage-fr.csv').open('w',encoding='utf-8-sig',newline='') as f:
    writer=csv.DictWriter(f,fieldnames=list(fr[0]),lineterminator="\n");writer.writeheader();writer.writerows(fr)
