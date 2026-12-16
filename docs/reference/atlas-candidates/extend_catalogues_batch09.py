"""CA-09 / SA-09: independently constructed exact subfamilies and traceable examples.
No image equation transcription or generalized construction equivalence is asserted.
"""
from catalogue_batch_helpers import *
A={'a':param()}
p,c,rows=read('curve')
new={'antiparallelogram-crossed-midpoint','mixed-cissoid-cubic','toroid-ellipse-outward','torpedo-three-motions','brocard-conic-two','swimming-dog-equal-speed','cyclic-concentric-envelope','glissette-ellipse-rod','circular-mirror-anamorphosis','hanging-chain-bessel-mode','elastic-catenary-hooke'}
c['curves']=[e for e in c['curves'] if e['id'] not in new]
def C(*args,**kw):add('curve',rows,c,*args,**kw)
def W(rep,*points):
    rep['witnesses']=[dict(zip(('x','y','z'),q)) for q in points];return rep
# Two rod-circle intersections: Q is reflection of parallel-assembly Q0 about PB.
D='(5-4*cos(t))'
C(39,'antiparallelogram-crossed-midpoint','Articulated antiparallelogram (crossed rod midpoint)','construction',A,[
    cparam(f'a*(cos(t)+2*(2-cos(t))**2/{D}-1)',f'a*(sin(t)-2*(2-cos(t))*sin(t)/{D})',0,'2*pi')],
    'Pivots separation 2a; crank length a; coupler length 2a. Full reflected assembly, with collinear change points.',
    'Midpoint of the coupler on the crossed assembly, obtained by reflecting the parallel assembly across the line from P to the second pivot.',closed='closed')
r=cparam('a*(1+1/t**2)','a*(t+1/t)',-4,-.25)
r['plotIntervals'].append(interval(.25,4))
q=implicit('(x-a)*y**2-a*x**2');q['relationToCanonical']='algebraic_consequence'
C(117,'mixed-cissoid-cubic','Mixed cubic (line and parabola cissoid)','algebraic',A,[r,W(q,('0','0'),('2*a','2*a'),('2*a','-2*a'))],
    'Nonzero slope t; two bounded branches. The algebraic equation also contains an isolated origin, not drawn by this chart.',
    'Subtract radial intersection with y²=−a x from radial intersection with x=a. The cubic has a linear and a parabolic asymptote.')
n='sqrt(cos(t)**2+4*sin(t)**2)'
C(247,'toroid-ellipse-outward','Toroid (outer offset of an ellipse)','construction',A,[
    cparam(f'a*(2*cos(t)+cos(t)/(3*{n}))',f'a*(sin(t)+2*sin(t)/(3*{n}))',0,'2*pi')],
    'Ellipse semiaxes 2a,a. Outward normal offset a/3, regular closed outer component.',
    'A parallel curve of the ellipse, with the inward and cusp-forming components left outside this example.',closed='closed',related=['ellipse','evolute-ellipse'])
C(248,'torpedo-three-motions','Torpedo curve (three circular motions)','construction',A,[
    cparam('a*(2*cos(t)+cos(2*t))/3','a*sin(2*t)/3',0,'2*pi')],
    'Three equal-radius circular motions with angular speeds 1, −1, 2 and a common initial phase.',
    'Their centroid traces a torpedo-type curve; this independently fixes the phases in the construction.',closed='closed',relationship='Explicit equal-radius, common-phase member of the circular-motion construction.')
C(67,'brocard-conic-two','Brocard transformation (two-fold focal ellipse)','polar',A,[
    polar('a/(1+cos(2*theta)/2)',0,'2*pi')], 'Positive radius, eccentricity 1/2, angular division by two and both rotated copies.',
    'Apply the angular fan transformation to a focal ellipse and duplicate by rotation through pi.',closed='closed',related=['focus-conic'])
C(132,'swimming-dog-equal-speed','Swimming dog curve (equal current and swimming speeds)','construction',A,[
    cparam('a*t','a*(1-t**2)/2',.05,3)],
    'Positive horizontal branch truncated before the beacon at the origin; equal swimming and current speeds.',
    'Trajectory solves dy/dx=(y−sqrt(x²+y²))/x for motion toward the origin in upward uniform current.',related=['parabola'])
C(123,'cyclic-concentric-envelope','Cyclic curve (concentric circle envelope)','construction',A,[
    cparam('3*a*cos(t)/2','3*a*sin(t)/2',0,'2*pi')],
    'Circle of centers radius a; moving circle radius a/2 and fixed inversion power 3a²/4. Outer envelope chart; inner component also exists.',
    'The envelopes have radii 3a/2 and a/2; inversion swaps them.',closed='closed',related=['circle'],relationship='Exact outer component of a two-component envelope; the inner component is not parametrized here.')
C(160,'glissette-ellipse-rod','Glissette (point on a sliding rod)','construction',A,[
    cparam('2*a*cos(t)','a*sin(t)',0,'2*pi')],
    'Rod endpoints slide on orthogonal coordinate axes, rod length 3a; point divides the rod in ratio 1:2.',
    'The two track constraints and fixed rod length give an ellipse.',closed='closed',related=['ellipse'])
# In the second (normal-reflection) definition, reflect the circle center at (a/2,0), radius a/4,
# across the tangent at its radial nearest point on the circular mirror of radius a.
X='(2+cos(t))';Y='sin(t)';R=f'sqrt({X}**2+{Y}**2)'
C(36,'circular-mirror-anamorphosis','Circular mirror anamorphosis (normal-reflected circle)','construction',A,[
    cparam(f'a*(2-{R}/4)*{X}/{R}',f'a*(2-{R}/4)*{Y}/{R}',0,'2*pi')],
    'One radial projection onto the circular mirror; input circle avoids the origin. Second definition (normal reflection), not optical perspective.',
    'Map each source point P to 2a P/|P|−P, using the nearest normal projection on the mirror.',closed='closed')
C(162,'hanging-chain-bessel-mode','Hanging chain (first small-oscillation Bessel mode)','transcendental',A,[
    cparam('a*besselj0(t)','a*t**2',0,2.404825557695773)],
    'First J0 mode, from free tip t=0 to the approximate first positive J0 zero (fixed end). The parameter derivative vanishes at the free tip.',
    'Normalized small-amplitude hanging-chain transverse displacement J0(sqrt(y/a)), evaluated by the new native Bessel kernel.',
    caps=['native-special-functions'],relationship='Normalized first-mode formula using the source definition, not an image transcription.')
C(138,'elastic-catenary-hooke','Elastic catenary (Hookean wire)','transcendental',A,[
    cparam('a*(asinh(t)+t/4)','a*(sqrt(1+t**2)-1+t*t/8)',-3,3)],
    'Dimensionless unstretched arc coordinate t; horizontal tension/axial stiffness = 1/4; bounded symmetric equilibrium chart.',
    'Hookean stretch 1+sqrt(1+t²)/4 multiplies the unit tension direction. Integration gives the extensible catenary.',
    related=['catenary'],relationship='Independently derived constant-density-at-rest Hookean equilibrium example.')
# Gaichenkov definition admits constant scalar acceleration and uniform angular speed.
# If path speed is s=t, angular speed is 1, radial equation (r')²+r²=t²;
# no simple elementary chart assumed. Keep unresolved pending exact construction.
for idx,ids in [(35,'circle;right-strophoid;cassini-oval'),(38,'cyclic-concentric-envelope'),(43,'right-strophoid'),(74,'cartesian-oval;limacon'),(78,'cardioid;nephroid'),(152,'right-strophoid'),(215,'limacon;lemniscate-bernoulli;antiparallelogram-crossed-midpoint'),(66,'cycloid'),(83,'catenary'),
 (173,'cycloid'),(190,'cayley-sextic;watt-linkage-branch'),(222,'circle;cycloid;catenary;parabola'),
 (237,'logarithmic-spiral;circle'),(240,'line'),(251,'ellipse;elliptic-cubic;fermat-quartic'),(61,'toroid-ellipse-outward'),
 (229,'line;circle')]:
    link(rows,idx,ids,'related_example')
save(p,'curve',c,rows)
p,s,rows=read('surface')
new={'axoid-rotation-cone','double-torus-thickened-region','maximal-attraction-dipole','seifert-hopf-annulus','paraboloidal-coordinate-sheet'}
s['surfaces']=[e for e in s['surfaces'] if e['id'] not in new]
def S(*args,**kw):add('surface',rows,s,*args,**kw)
S(33,'axoid-rotation-cone','Fixed axoid (composed rotations)','ruled',A,[
    chart('-a*v*sin(u)','a*v*cos(u)','a*v',ax(0,'2*pi',True),ax(.1,2))],
    'Positive regular chart of instantaneous axes, with cone apex excluded.',
    'For Rz(u)Ry(u), the spatial angular velocity is (−sin u,cos u,1); the instantaneous rotation axes pass through the origin.',curvature={'K':'0'},related=['cone'])
F='16*a**4*z**2-(4*a**2-x**2-y**2)*((x-a)**2+y**2-a**2/9)*((x+a)**2+y**2-a**2/9)'
S(99,'double-torus-thickened-region','Two-handled torus (double of a twice-punctured disk)','algebraic',A,[
    W(dict(kind='implicit',expressions={'F':F},plotBox=[-3,3,-3,3,-3,3],relationToCanonical='equivalent'),
    ('2*a','0','0'),('0','2*a','0'),('2*a/3','0','0'),('-2*a/3','0','0'),('0','0','4*a/9'))],
    'For a>0, the positive product lies inside the radius-2a disk outside two disjoint radius-a/3 holes. Entire default chart inside reference box.',
    'The upper and lower graphs glue along three disjoint smooth circles. The analytic surface is the double of a disk with two holes.',
    topology='Analytic model of genus two; sampled contour is not a topology certificate.',caps=['implicit-contouring'],related=['torus'])
S(32,'maximal-attraction-dipole','Solid of maximal attraction (dipole boundary patch)','revolution',A,[
    chart('a*cos(u)**(3/2)','a*sqrt(cos(u))*sin(u)*cos(v)','a*sqrt(cos(u))*sin(u)*sin(v)',ax(.05,'pi/2-.05'),ax(0,'2*pi',True))],
    'Regular portion of the dipole meridian; axis points and origin excluded.',
    'Boundary r²=a² cos(u) is a level set of the axial Newtonian attraction density cos(u)/r²; rotation gives the stated boundary.',relationship='Independently derived dipole meridian with positive axial direction.')
S(198,'seifert-hopf-annulus','Seifert surface (twisted annulus for a Hopf link)','construction',A,[
    chart('a*(3+v*cos(u))*cos(u)','a*(3+v*cos(u))*sin(u)','a*v*sin(u)',ax(0,'2*pi',True),ax(-1,1))],
    'One full twist of an embedded orientable annulus; both boundary curves are retained.',
    'A band about a circular core, with full rotation of its perpendicular ruling. Its boundary is a pair of singly linked torus curves.',
    topology='Analytic annulus with two boundary components; mesh linking and orientation not certified.',relationship='Independently constructed Seifert surface for a Hopf link, not a general knot algorithm.')
S(210,'paraboloidal-coordinate-sheet','Triple orthogonal system (paraboloidal coordinate sheet)','construction',A,[
    chart('a*u*cos(v)','a*u*sin(v)','a*(u**2-1)/2',ax(.1,2),ax(0,'2*pi',True))],
    'Regular constant first-coordinate sheet of the orthogonal parabolic-coordinate map; axis excluded.',
    'For (p q cos v,p q sin v,(q²−p²)/2), the three coordinate directions are orthogonal. This sheet is p=1, with scale a.',
    related=['revolution-paraboloid'],relationship='One sheet from a triple orthogonal system, not a representation of the whole system.')
for idx,ids in [(30,'hyperbolic-paraboloid'),(31,'hyperbolic-paraboloid'),(38,'sphere;torus;double-torus-thickened-region'),
  (207,'double-torus-thickened-region'),(168,'sphere;torus'),(94,'clebsch-diagonal-cubic'),
  (97,'elliptic-paraboloid;hyperbolic-paraboloid'),(57,'sphere;torus;double-torus-thickened-region'),
  (115,'sphere;torus;double-torus-thickened-region'),(117,'sphere'),(145,'hyperbolic-paraboloid'),
  (79,'torus'),(139,'sphere'),(56,'helicoid'),(144,'sphere;torus'),(203,'sphere;elliptic-paraboloid'),
  (218,'sphere;ellipsoid')]:
    link(rows,idx,ids,'related_example')
save(p,'surface',s,rows)
# Preserve bilingual path matches, without treating unmatched French pages as definitions.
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
