# Math3D Surface Atlas — 112 mathematical definitions

Independent normalized formulas; linked pages are family references, not source equation image transcriptions. Offline smoke tests are distinct from native editor acceptance and scientific qualification.

## Algebraic

### Bouligand pillow (distance-sum locus) — `bouligand-pillow`

**Parameters:** `a=1` (positive).

**Implicit (canonical):**

$$- 2 a + \sqrt{x^{2} + z^{2}} + \sqrt{y^{2} + z^{2}}=0$$

`sqrt(y**2+z**2)+sqrt(x**2+z**2)-2*a = 0`

Plot bounds: [-4, 4, -4, 4, -4, 4]; relation: equivalent.

**Domain:** Two fixed perpendicular coordinate axes in z=0; sum of distances equals 2a.

**Geometry:** Un-squared distance equation selects the pillow alone, not the difference-of-distances components.

**Topology:** Local chart; global topology not asserted.

**Capabilities:** implicit-contouring, implicit-domain-filter.

**Presets:** default.

**Reference:** [MathCurve — Bouligand pillow (distance-sum locus)](https://mathcurve.com/surfaces.gb/coussin/coussin.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Cartan umbrella (regular conical patch) — `cartan-umbrella`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a u \cos{\left(v \right)}\quad y=a u \sin{\left(v \right)}\quad z=a u \sin^{3}{\left(v \right)}$$

`x = a*u*cos(v); y = a*u*sin(v); z = a*u*sin(v)**3`

Display chart: u: [0.1, 2], v: [0, 2*pi] (periodic).

**Implicit:**

$$- y^{3} + z \left(x^{2} + y^{2}\right)=0$$

`z*(x**2+y**2)-y**3 = 0`

Plot bounds: [-4, 4, -4, 4, -4, 4]; relation: algebraic_consequence.

**Domain:** u>0; full angle. Implicit polynomial includes the entire isolated z-axis, not just the conical sheet.

**Geometry:** The graph z=y³/(x²+y²) is homogeneous of degree one; K=0 on the regular chart.

**Topology:** Local chart; global topology not asserted.

**Curvature reference:** `K=0`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Cartan umbrella (regular conical patch)](https://mathcurve.com/surfaces.gb/cartan/cartan.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

**Additional formula references:** [1](https://planetmath.org/cartansumbrella).

---

### Clebsch diagonal cubic (affine chart) — `clebsch-diagonal-cubic`

**Parameters:** none.

**Implicit (canonical):**

$$x^{3} + y^{3} + z^{3} - \left(x + y + z + 1\right)^{3} + 1=0$$

`x**3+y**3+z**3+1-(x+y+z+1)**3 = 0`

Plot bounds: [-3, 3, -3, 3, -3, 3]; relation: equivalent.

**Domain:** Projective model sum Xi=sum Xi³=0, chart X4=1, X5=-(x+y+z+1).

**Geometry:** Affine chart of nonsingular projective cubic; global lines not enumerated here.

**Topology:** Only affine chart; not full projective compactification.

**Capabilities:** implicit-contouring, projective-charts.

**Presets:** default.

**Reference:** [MathCurve — Clebsch diagonal cubic (affine chart)](https://mathcurve.com/surfaces.gb/clebsch/clebsch.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

### Cyclotomic surface (circle through origin) — `cyclotomic-circle`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \cos^{2}{\left(u \right)} \cos{\left(v \right)}\quad y=a \sin{\left(u \right)} \cos{\left(u \right)} \cos{\left(v \right)}\quad z=a \sin{\left(v \right)} \cos{\left(u \right)}$$

`x = a*cos(u)**2*cos(v); y = a*cos(u)*sin(u)*cos(v); z = a*cos(u)*sin(v)`

Display chart: u: [-pi/2+0.12, pi/2-0.12], v: [-pi/2+0.12, pi/2-0.12].

**Implicit:**

$$- a^{2} x^{2} + \left(x^{2} + y^{2}\right) \left(x^{2} + y^{2} + z^{2}\right)=0$$

`(x**2+y**2+z**2)*(x**2+y**2)-a**2*x**2 = 0`

Plot bounds: [-5, 5, -5, 5, -5, 5]; relation: algebraic_consequence.

**Domain:** Open nondegenerate chart; excludes the polar axis and zero-radius directrix point.

**Geometry:** Circles in planes through the z-axis, centered at the origin, radius a cos(u). The quartic also includes the z-axis.

**Topology:** Local chart; global topology not asserted.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Cyclotomic surface (circle through origin)](https://mathcurve.com/surfaces.gb/cyclotomique/cyclotomique.shtml).

Specific independently derived example of the referenced construction or family; not a general operator.

---

### Fresnel wave surface (3:2:1 ellipsoid) — `fresnel-wave-surface`

**Parameters:** `a=1` (positive).

**Implicit (canonical):**

$$36 a^{4} - a^{2} \left(45 x^{2} + 40 y^{2} + 13 z^{2}\right) + \left(x^{2} + y^{2} + z^{2}\right) \left(9 x^{2} + 4 y^{2} + z^{2}\right)=0$$

`(x**2+y**2+z**2)*(9*x**2+4*y**2+z**2)-a**2*(45*x**2+40*y**2+13*z**2)+36*a**4 = 0`

Plot bounds: [-5, 5, -5, 5, -5, 5]; relation: equivalent.

**Domain:** Two radial branches obtained from central plane sections; optic-axis degeneracies require singularity handling.

**Geometry:** Quartic derived from the eigenvalues of the restricted ellipsoid quadratic form.

**Topology:** Local chart; global topology not asserted.

**Capabilities:** implicit-contouring, singularity-masks.

**Presets:** default.

**Reference:** [MathCurve — Fresnel wave surface (3:2:1 ellipsoid)](https://mathcurve.com/surfaces.gb/ondes/ondes.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Kiss surface (quintic of revolution) — `kiss-surface`

**Parameters:** `a=1` (positive).

**Implicit (canonical):**

$$a^{3} \left(x^{2} + y^{2}\right) - z^{4} \left(a - z\right)=0$$

`a**3*(x**2+y**2)-(a-z)*z**4 = 0`

Plot bounds: [-4, 4, -4, 4, -4, 4]; relation: equivalent.

**Domain:** Whole bounded implicit locus with singular origin; negative-z branch included.

**Geometry:** Revolution of the kiss quintic around its x-axis (renamed z).

**Topology:** Local chart; global topology not asserted.

**Capabilities:** implicit-contouring, singularity-masks.

**Presets:** default.

**Reference:** [MathCurve — Kiss surface (quintic of revolution)](https://mathcurve.com/courbes2d/bouche/bouche.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

**Additional formula references:** [1](https://mathworld.wolfram.com/KissSurface.html).

---

### Kummer quartic (mu²=2 affine slice) — `kummer-quartic-mu2`

**Parameters:** none.

**Implicit (canonical):**

$$- \left(- 10 x^{2} + 5 \left(1 - z\right)^{2}\right) \left(- 2 y^{2} + \left(z + 1\right)^{2}\right) + \left(x^{2} + y^{2} + z^{2} - 2\right)^{2}=0$$

`(x**2+y**2+z**2-2)**2-5*((1-z)**2-2*x**2)*((1+z)**2-2*y**2) = 0`

Plot bounds: [-4, 4, -4, 4, -4, 4]; relation: equivalent.

**Domain:** Affine w=1, mu²=2 and lambda=5; finite implicit box. Avoids the mu²=1 Roman-surface special case.

**Geometry:** Quartic algebraic surface; singularity topology is not inferred from the equation.

**Topology:** Local chart; global topology not asserted.

**Capabilities:** implicit-contouring, singularity-masks.

**Presets:** default.

**Reference:** [MathCurve — Kummer quartic (mu²=2 affine slice)](https://mathcurve.com/surfaces.gb/kummer/kummer.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

**Additional formula references:** [1](https://mathworld.wolfram.com/KummerSurface.html).

---

### Two-handled torus (double of a twice-punctured disk) — `double-torus-thickened-region`

**Parameters:** `a=1` (positive).

**Implicit (canonical):**

$$16 a^{4} z^{2} - \left(- \frac{a^{2}}{9} + y^{2} + \left(- a + x\right)^{2}\right) \left(- \frac{a^{2}}{9} + y^{2} + \left(a + x\right)^{2}\right) \left(4 a^{2} - x^{2} - y^{2}\right)=0$$

`16*a**4*z**2-(4*a**2-x**2-y**2)*((x-a)**2+y**2-a**2/9)*((x+a)**2+y**2-a**2/9) = 0`

Plot bounds: [-3, 3, -3, 3, -3, 3]; relation: equivalent.

**Domain:** For a>0, the positive product lies inside the radius-2a disk outside two disjoint radius-a/3 holes. Entire default chart inside reference box.

**Geometry:** The upper and lower graphs glue along three disjoint smooth circles. The analytic surface is the double of a disk with two holes.

**Topology:** Analytic model of genus two; sampled contour is not a topology certificate.

**Capabilities:** implicit-contouring.

**Presets:** default.

**Reference:** [MathCurve — Two-handled torus (double of a twice-punctured disk)](https://mathcurve.com/surfaces.gb/tore/tn.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

## Algebraic-Family

### Astroidal ellipsoid — `astroidal-ellipsoid`

**Parameters:** `a=2` (positive), `b=1.5` (positive), `c=1` (positive).

**Parametric (canonical):**

$$x=a \sin^{3}{\left(v \right)} \cos^{3}{\left(u \right)}\quad y=b \sin^{3}{\left(u \right)} \sin^{3}{\left(v \right)}\quad z=c \cos^{3}{\left(v \right)}$$

`x = a*cos(u)**3*sin(v)**3; y = b*sin(u)**3*sin(v)**3; z = c*cos(v)**3`

Display chart: u: [0, 2*pi] (periodic), v: [0, pi].

**Implicit:**

$$\left|{\frac{x}{a}}\right|^{\frac{2}{3}} + \left|{\frac{y}{b}}\right|^{\frac{2}{3}} + \left|{\frac{z}{c}}\right|^{\frac{2}{3}} - 1=0$$

`abs(x/a)**(2/3)+abs(y/b)**(2/3)+abs(z/c)**(2/3)-1 = 0`

Plot bounds: [-4, 4, -4, 4, -4, 4]; relation: equivalent.

**Domain:** u cyclic, v in [0,pi].

**Geometry:** Singular ridges and vertices; curvature only on regular patches.

**Topology:** Closed genus-0 point-set topology; nonregular strata.

**Capabilities:** rank-masks.

**Presets:** default.

**Reference:** [MathCurve — Astroidal ellipsoid](https://mathcurve.com/surfaces.gb/astroidal/astroidal.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

### Lamé superellipsoid — `superellipsoid`

**Parameters:** `a=2` (positive), `b=1.5` (positive), `c=1` (positive), `p=4` (p>0).

**Parametric (canonical):**

$$x=a \sin^{\frac{2}{p}}{\left(v \right)} \left|{\cos{\left(u \right)}}\right|^{\frac{2}{p}} \operatorname{sign}{\left(\cos{\left(u \right)} \right)}\quad y=b \sin^{\frac{2}{p}}{\left(v \right)} \left|{\sin{\left(u \right)}}\right|^{\frac{2}{p}} \operatorname{sign}{\left(\sin{\left(u \right)} \right)}\quad z=c \left|{\cos{\left(v \right)}}\right|^{\frac{2}{p}} \operatorname{sign}{\left(\cos{\left(v \right)} \right)}$$

`x = a*sign(cos(u))*abs(cos(u))**(2/p)*sin(v)**(2/p); y = b*sign(sin(u))*abs(sin(u))**(2/p)*sin(v)**(2/p); z = c*sign(cos(v))*abs(cos(v))**(2/p)`

Display chart: u: [0, 2*pi] (periodic), v: [0, pi].

**Implicit:**

$$\left|{\frac{x}{a}}\right|^{p} + \left|{\frac{y}{b}}\right|^{p} + \left|{\frac{z}{c}}\right|^{p} - 1=0$$

`abs(x/a)**p+abs(y/b)**p+abs(z/c)**p-1 = 0`

Plot bounds: [-4, 4, -4, 4, -4, 4]; relation: equivalent.

**Domain:** u cyclic, v in [0,pi]; signed powers in real field.

**Geometry:** p=2 ellipsoid; p=1 octahedral facets; p<1 cuspidal axes; differentiability depends on exponent.

**Topology:** Closed genus 0 topological surface; smoothness varies.

**Capabilities:** signed-real-power, rank-masks.

**Presets:** Ellipsoid {"p": 2}; Octahedral {"p": 1}; Concave {"p": 0.7}.

**Reference:** [MathCurve — Lamé superellipsoid](https://mathcurve.com/surfaces.gb/lame/lame.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

### Țițeica affine sphere (positive octant) — `titeica`

**Parameters:** `a=1` (positive).

**Height (canonical):**

$$z=\frac{a^{3}}{x y}$$

`z = a**3/(x*y)`

Display chart: x: [.45, 3], y: [.45, 3].

**Implicit:**

$$- a^{3} + x y z=0$$

`x*y*z-a**3 = 0`

Plot bounds: [-4, 4, -4, 4, -4, 4]; relation: algebraic_consequence.

**constraints:** `["x>0", "y>0", "z>0"]`

**Domain:** x,y positive; other octants excluded from canonical graph.

**Geometry:** Affine sphere example; Euclidean H not constant in general.

**Topology:** Open orientable graph.

**Capabilities:** implicit-domain-filter.

**Presets:** default.

**Reference:** [MathCurve — Țițeica affine sphere (positive octant)](https://mathcurve.com/surfaces.gb/titeica/titeica.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

## Constant-Curvature

### Dini surface — `dini`

**Parameters:** `a=1` (positive), `b=0.2` (any real).

**Parametric (canonical):**

$$x=a \sin{\left(v \right)} \cos{\left(u \right)}\quad y=a \sin{\left(u \right)} \sin{\left(v \right)}\quad z=a \left(\log{\left(\tan{\left(\frac{v}{2} \right)} \right)} + \cos{\left(v \right)}\right) + b u$$

`x = a*cos(u)*sin(v); y = a*sin(u)*sin(v); z = a*(cos(v)+log(tan(v/2)))+b*u`

Display chart: u: [0, 4*pi], v: [.1, pi/2).

**Domain:** 0<v<pi/2 chosen regular patch; u not periodic for b≠0.

**Geometry:** K constant negative; limiting boundary needs rank checks.

**Topology:** Open pseudospherical patch.

**Curvature reference:** `K=-1/(a**2+b**2)`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Dini surface](https://mathcurve.com/surfaces.gb/dini/dini.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

### Kuen pseudospherical surface — `kuen`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=\frac{2 a \left(u \sin{\left(u \right)} + \cos{\left(u \right)}\right) \sin{\left(v \right)}}{u^{2} \sin^{2}{\left(v \right)} + 1}\quad y=\frac{2 a \left(- u \cos{\left(u \right)} + \sin{\left(u \right)}\right) \sin{\left(v \right)}}{u^{2} \sin^{2}{\left(v \right)} + 1}\quad z=a \left(\log{\left(\tan{\left(\frac{v}{2} \right)} \right)} + \frac{2 \cos{\left(v \right)}}{u^{2} \sin^{2}{\left(v \right)} + 1}\right)$$

`x = 2*a*(cos(u)+u*sin(u))*sin(v)/(1+u**2*sin(v)**2); y = 2*a*(sin(u)-u*cos(u))*sin(v)/(1+u**2*sin(v)**2); z = a*(log(tan(v/2))+2*cos(v)/(1+u**2*sin(v)**2))`

Display chart: u: [-3, 3], v: [.2, pi-.2].

**Domain:** 0<v<pi; chart degenerations at exceptional points; u real.

**Geometry:** K=-1/a² at regular points.

**Topology:** Open immersed chart.

**Curvature reference:** `K=-1/a**2`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Capabilities:** rank-masks.

**Presets:** default.

**Reference:** [MathCurve — Kuen pseudospherical surface](https://mathcurve.com/surfaces.gb/kuen/kuen.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

### Sievert surface (C=1, regular patch) — `sievert-positive-curvature`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=\frac{2 a \sqrt{2 \sin^{2}{\left(u \right)} + 2} \sin{\left(v \right)} \cos{\left(\frac{\sqrt{2} u}{2} - \operatorname{atan}{\left(\sqrt{2} \tan{\left(u \right)} \right)} \right)}}{- \sin^{2}{\left(v \right)} \cos^{2}{\left(u \right)} + 2}\quad y=- \frac{2 a \sqrt{2 \sin^{2}{\left(u \right)} + 2} \sin{\left(v \right)} \sin{\left(\frac{\sqrt{2} u}{2} - \operatorname{atan}{\left(\sqrt{2} \tan{\left(u \right)} \right)} \right)}}{- \sin^{2}{\left(v \right)} \cos^{2}{\left(u \right)} + 2}\quad z=a \left(\log{\left(\tan{\left(\frac{v}{2} \right)} \right)} + \frac{4 \cos{\left(v \right)}}{- \sin^{2}{\left(v \right)} \cos^{2}{\left(u \right)} + 2}\right)$$

`x = a*((2/(2-sin(v)**2*cos(u)**2))*sqrt(2*(1+sin(u)**2))*sin(v))*cos((-u/sqrt(2)+atan(sqrt(2)*tan(u)))); y = a*((2/(2-sin(v)**2*cos(u)**2))*sqrt(2*(1+sin(u)**2))*sin(v))*sin((-u/sqrt(2)+atan(sqrt(2)*tan(u)))); z = a*(log(tan(v/2))+2*(2/(2-sin(v)**2*cos(u)**2))*cos(v))`

Display chart: u: [-1.2, 1.2], v: [0.18, 1.38].

**Domain:** Restricted away from angular endpoints and the v=pi/2 rank-degenerate locus.

**Geometry:** Analytical constant Gaussian curvature local patch; uniform coordinate scale a.

**Topology:** Local chart; global topology not asserted.

**Curvature reference:** `K=1/a**2`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Sievert surface (C=1, regular patch)](https://mathcurve.com/surfaces.gb/sievert/sievert.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

**Additional formula references:** [1](https://mathworld.wolfram.com/SievertsSurface.html).

---

### Tractricoid / pseudosphere — `pseudosphere`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=\frac{a \cos{\left(u \right)}}{\cosh{\left(v \right)}}\quad y=\frac{a \sin{\left(u \right)}}{\cosh{\left(v \right)}}\quad z=a \left(v - \tanh{\left(v \right)}\right)$$

`x = a*cos(u)/cosh(v); y = a*sin(u)/cosh(v); z = a*(v-tanh(v))`

Display chart: u: [0, 2*pi] (periodic), v: [.12, 3].

**Domain:** v>0; v=0 singular rim excluded.

**Geometry:** K=-1/a².

**Topology:** Open orientable revolution patch.

**Curvature reference:** `K=-1/a**2`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Tractricoid / pseudosphere](https://mathcurve.com/surfaces.gb/pseudosphere/pseudosphere.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

## Construction

### Cornucopia (exponential spiral sections) — `cornucopia`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(e^{\frac{v}{5}} + e^{\frac{v}{2}} \cos{\left(u \right)}\right) \cos{\left(v \right)}\quad y=a \left(e^{\frac{v}{5}} + e^{\frac{v}{2}} \cos{\left(u \right)}\right) \sin{\left(v \right)}\quad z=a e^{\frac{v}{2}} \sin{\left(u \right)}$$

`x = a*(exp(v/5)+exp(v/2)*cos(u))*cos(v); y = a*(exp(v/5)+exp(v/2)*cos(u))*sin(v); z = a*exp(v/2)*sin(u)`

Display chart: u: [0, 2*pi] (periodic), v: [-6, -0.35].

**Domain:** Finite interval v<0 keeps the section radius less than its radial center distance; no global embedding claim.

**Geometry:** Exponential circular sections following a planar logarithmic spiral.

**Topology:** Local chart; global topology not asserted.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Cornucopia (exponential spiral sections)](https://mathworld.wolfram.com/Cornucopia.html).

Independent normalized definition of a named curve/surface or explicit subfamily.

**Additional formula references:** [1](https://mathworld.wolfram.com/Cornucopia.html).

---

### Darboux surface (screw-swept parabola) — `darboux-screw-parabola`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(u + 2\right) \cos{\left(v \right)}\quad y=a \left(u + 2\right) \sin{\left(v \right)}\quad z=a \left(u^{2} + v\right)$$

`x = a*(u+2)*cos(v); y = a*(u+2)*sin(v); z = a*(u**2+v)`

Display chart: u: [-1, 1], v: [-pi, pi].

**Domain:** Finite regular screw sweep; no periodic height identification.

**Geometry:** Rigid motions preserve the generating parabola as it rotates and translates.

**Topology:** Local chart; global topology not asserted.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Darboux surface (screw-swept parabola)](https://mathcurve.com/surfaces.gb/darboux/darboux.shtml).

Specific independently derived example of the referenced construction or family; not a general operator.

---

### Dupin cyclide (inverted ring torus) — `dupin-cyclide-inverse-torus`

**Parameters:** `R=2` (R>r>0), `r=0.5` (0<r<R), `d=4` (d>R+r), `q=1` (positive).

**Parametric (canonical):**

$$x=\frac{q^{2} \left(d + \left(R + r \cos{\left(v \right)}\right) \cos{\left(u \right)}\right)}{r^{2} \sin^{2}{\left(v \right)} + \left(R + r \cos{\left(v \right)}\right)^{2} \sin^{2}{\left(u \right)} + \left(d + \left(R + r \cos{\left(v \right)}\right) \cos{\left(u \right)}\right)^{2}}\quad y=\frac{q^{2} \left(R + r \cos{\left(v \right)}\right) \sin{\left(u \right)}}{r^{2} \sin^{2}{\left(v \right)} + \left(R + r \cos{\left(v \right)}\right)^{2} \sin^{2}{\left(u \right)} + \left(d + \left(R + r \cos{\left(v \right)}\right) \cos{\left(u \right)}\right)^{2}}\quad z=\frac{q^{2} r \sin{\left(v \right)}}{r^{2} \sin^{2}{\left(v \right)} + \left(R + r \cos{\left(v \right)}\right)^{2} \sin^{2}{\left(u \right)} + \left(d + \left(R + r \cos{\left(v \right)}\right) \cos{\left(u \right)}\right)^{2}}$$

`x = q**2*(d+(R+r*cos(v))*cos(u))/((d+(R+r*cos(v))*cos(u))**2+((R+r*cos(v))*sin(u))**2+(r*sin(v))**2); y = q**2*(R+r*cos(v))*sin(u)/((d+(R+r*cos(v))*cos(u))**2+((R+r*cos(v))*sin(u))**2+(r*sin(v))**2); z = q**2*r*sin(v)/((d+(R+r*cos(v))*cos(u))**2+((R+r*cos(v))*sin(u))**2+(r*sin(v))**2)`

Display chart: u: [0, 2*pi] (periodic), v: [0, 2*pi] (periodic).

**Domain:** Inversion center outside the translated ring torus, d>R+r.

**Geometry:** Inversion preserves the circle families of the torus; smooth chart away from inversion center.

**Topology:** Ring torus under smooth inversion.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Dupin cyclide (inverted ring torus)](https://mathcurve.com/surfaces.gb/cycliddedupin/cyclidededupin.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Equidistance surface of a sphere and plane — `equidistance-sphere-plane`

**Parameters:** `a=1` (positive).

**Height (canonical):**

$$z=\frac{a}{2} + \frac{x^{2} + y^{2}}{6 a}$$

`z = a/2+(x**2+y**2)/(6*a)`

Display chart: x: [-2*a, 2*a], y: [-2*a, 2*a].

**Domain:** Plane z=0 and sphere radius a centred at (0,0,2a); select external equal-distance centres above the plane.

**Geometry:** Solving sqrt(x²+y²+(z-2a)²)=z+a gives this paraboloid.

**Topology:** Local chart; global topology not asserted.

**Curvature reference:** `K=1/(9*a**2*(1+(x**2+y**2)/(9*a**2))**2)`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Equidistance surface of a sphere and plane](https://mathcurve.com/surfaces.gb/equidistance/equidistance.shtml).

Specific independently derived example of the referenced surface family; not a general operator.

---

### Focal sheet of a parabolic cylinder — `focal-parabolic-cylinder`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=- a u^{3}\quad y=a v\quad z=a \left(\frac{3 u^{2}}{2} + 1\right)$$

`x = -a*u**3; y = a*v; z = a*(1+3*u**2/2)`

Display chart: u: [0.15, 2], v: [-2, 2].

**Domain:** Positive regular branch, excludes the singular line of the evolute.

**Geometry:** Locus of the finite principal curvature centers of z=x²/(2a), extruded along y.

**Topology:** Local chart; global topology not asserted.

**Curvature reference:** `K=0`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Focal sheet of a parabolic cylinder](https://mathcurve.com/surfaces.gb/focale/focale.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Inversion of a plane (sphere chart) — `inverse-plane-sphere`

**Parameters:** `a=1` (positive), `q=2` (positive).

**Parametric (canonical):**

$$x=\frac{q^{2} u}{a^{2} + u^{2} + v^{2}}\quad y=\frac{q^{2} v}{a^{2} + u^{2} + v^{2}}\quad z=\frac{a q^{2}}{a^{2} + u^{2} + v^{2}}$$

`x = q**2*u/(u**2+v**2+a**2); y = q**2*v/(u**2+v**2+a**2); z = q**2*a/(u**2+v**2+a**2)`

Display chart: u: [-3, 3], v: [-3, 3].

**Domain:** Plane z=a, inversion radius q, center at origin. Finite chart omits inversion limit.

**Geometry:** Sphere through inversion center; sphere radius q²/(2a).

**Topology:** Local chart; global topology not asserted.

**Curvature reference:** `K=4*a**2/q**4`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Inversion of a plane (sphere chart)](https://mathcurve.com/surfaces.gb/inverse/inverse.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Monge molding (elliptic tube example) — `monge-ellipse-molding`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=2 a \cos{\left(u \right)} + \frac{a \cos{\left(u \right)} \cos{\left(v \right)}}{5 \sqrt{4 \sin^{2}{\left(u \right)} + \cos^{2}{\left(u \right)}}}\quad y=a \sin{\left(u \right)} + \frac{2 a \sin{\left(u \right)} \cos{\left(v \right)}}{5 \sqrt{4 \sin^{2}{\left(u \right)} + \cos^{2}{\left(u \right)}}}\quad z=\frac{a \sin{\left(v \right)}}{5}$$

`x = 2*a*cos(u)+a*cos(v)*cos(u)/(5*sqrt(cos(u)**2+4*sin(u)**2)); y = a*sin(u)+2*a*cos(v)*sin(u)/(5*sqrt(cos(u)**2+4*sin(u)**2)); z = a*sin(v)/5`

Display chart: u: [0, 2*pi] (periodic), v: [0, 2*pi] (periodic).

**Domain:** Elliptic planar directrix with a circular normal-plane profile of radius a/5.

**Geometry:** The profile is swept without twisting around a planar ellipse. Fixed radius below its minimum radius of curvature.

**Topology:** Doubly periodic local chart; welding is not performed.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Monge molding (elliptic tube example)](https://mathcurve.com/surfaces.gb/monge/monge.shtml).

Specific independently derived example of the referenced surface family; not a general operator.

---

### Pedal of an ellipsoid (3:2:1 axes) — `pedal-ellipsoid`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \sqrt{4 \sin^{2}{\left(u \right)} \cos^{2}{\left(v \right)} + \sin^{2}{\left(v \right)} + 9 \cos^{2}{\left(u \right)} \cos^{2}{\left(v \right)}} \cos{\left(u \right)} \cos{\left(v \right)}\quad y=a \sqrt{4 \sin^{2}{\left(u \right)} \cos^{2}{\left(v \right)} + \sin^{2}{\left(v \right)} + 9 \cos^{2}{\left(u \right)} \cos^{2}{\left(v \right)}} \sin{\left(u \right)} \cos{\left(v \right)}\quad z=a \sqrt{4 \sin^{2}{\left(u \right)} \cos^{2}{\left(v \right)} + \sin^{2}{\left(v \right)} + 9 \cos^{2}{\left(u \right)} \cos^{2}{\left(v \right)}} \sin{\left(v \right)}$$

`x = a*sqrt(9*cos(u)**2*cos(v)**2+4*sin(u)**2*cos(v)**2+sin(v)**2)*cos(u)*cos(v); y = a*sqrt(9*cos(u)**2*cos(v)**2+4*sin(u)**2*cos(v)**2+sin(v)**2)*sin(u)*cos(v); z = a*sqrt(9*cos(u)**2*cos(v)**2+4*sin(u)**2*cos(v)**2+sin(v)**2)*sin(v)`

Display chart: u: [0, 2*pi] (periodic), v: [-pi/2+0.05, pi/2-0.05].

**Implicit:**

$$- a^{2} \left(9 x^{2} + 4 y^{2} + z^{2}\right) + \left(x^{2} + y^{2} + z^{2}\right)^{2}=0$$

`(x**2+y**2+z**2)**2-a**2*(9*x**2+4*y**2+z**2) = 0`

Plot bounds: [-5, 5, -5, 5, -5, 5]; relation: algebraic_consequence.

**Domain:** Unit-normal chart excluding the coordinate poles. Implicit equation adds the isolated origin.

**Geometry:** Support distance times unit normal is the orthogonal projection of the origin onto its tangent plane.

**Topology:** Local chart; global topology not asserted.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Pedal of an ellipsoid (3:2:1 axes)](https://mathcurve.com/surfaces.gb/podaire/podaire.shtml).

Specific independently derived example of the referenced construction or family; not a general operator.

---

### Seifert surface (twisted annulus for a Hopf link) — `seifert-hopf-annulus`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(v \cos{\left(u \right)} + 3\right) \cos{\left(u \right)}\quad y=a \left(v \cos{\left(u \right)} + 3\right) \sin{\left(u \right)}\quad z=a v \sin{\left(u \right)}$$

`x = a*(3+v*cos(u))*cos(u); y = a*(3+v*cos(u))*sin(u); z = a*v*sin(u)`

Display chart: u: [0, 2*pi] (periodic), v: [-1, 1].

**Domain:** One full twist of an embedded orientable annulus; both boundary curves are retained.

**Geometry:** A band about a circular core, with full rotation of its perpendicular ruling. Its boundary is a pair of singly linked torus curves.

**Topology:** Analytic annulus with two boundary components; mesh linking and orientation not certified.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Seifert surface (twisted annulus for a Hopf link)](https://mathcurve.com/surfaces.gb/seifert/seifert.shtml).

Independently constructed Seifert surface for a Hopf link, not a general knot algorithm.

---

### Sine torus (first kind, regular sector) — `sine-torus-sector`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(\cos{\left(v \right)} + 3\right) \cos{\left(u \right)}\quad y=a \left(\cos{\left(v \right)} + 3\right) \sin{\left(u \right)}\quad z=a \sin{\left(u \right)} \sin{\left(v \right)}$$

`x = a*(3+cos(v))*cos(u); y = a*(3+cos(v))*sin(u); z = a*sin(u)*sin(v)`

Display chart: u: [0.06, pi-0.06], v: [0, 2*pi] (periodic).

**Domain:** One sector of the k=1 sine torus; vanishing ellipse axes at u=0 and pi are excluded.

**Geometry:** Variable normal-plane ellipse with one semiaxis a and signed sinusoidal second semiaxis; only the regular sector is launched.

**Topology:** Local chart; global topology not asserted.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Sine torus (first kind, regular sector)](https://mathcurve.com/surfaces.gb/klein/toredeklein.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Spherical catacaustic (parallel-line envelope patch) — `spherical-catacaustic-patch`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=\frac{a \left(3 \cos{\left(u \right)} - \cos{\left(3 u \right)}\right)}{4}\quad y=\frac{a \left(3 \sin{\left(u \right)} - \sin{\left(3 u \right)}\right) \cos{\left(v \right)}}{4}\quad z=\frac{a \left(3 \sin{\left(u \right)} - \sin{\left(3 u \right)}\right) \sin{\left(v \right)}}{4}$$

`x = a*(3*cos(u)-cos(3*u))/4; y = (a*(3*sin(u)-sin(3*u))/4)*cos(v); z = (a*(3*sin(u)-sin(3*u))/4)*sin(v)`

Display chart: u: [0.15, 1.4], v: [0, 2*pi] (periodic).

**Domain:** Regular meridian patch of the reflected-line envelope, not a finite-distance optical simulation.

**Geometry:** Envelope of the meridional reflected lines for a spherical mirror under parallel incidence, then rotated about the incidence axis. Related example, not all catacaustics.

**Topology:** Local chart; global topology not asserted.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Spherical catacaustic (parallel-line envelope patch)](https://mathcurve.com/surfaces.gb/caustic/caustic.shtml).

Independent geometric reflected-line envelope example.

---

### Triple orthogonal system (paraboloidal coordinate sheet) — `paraboloidal-coordinate-sheet`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a u \cos{\left(v \right)}\quad y=a u \sin{\left(v \right)}\quad z=\frac{a \left(u^{2} - 1\right)}{2}$$

`x = a*u*cos(v); y = a*u*sin(v); z = a*(u**2-1)/2`

Display chart: u: [0.1, 2], v: [0, 2*pi] (periodic).

**Domain:** Regular constant first-coordinate sheet of the orthogonal parabolic-coordinate map; axis excluded.

**Geometry:** For (p q cos v,p q sin v,(q²−p²)/2), the three coordinate directions are orthogonal. This sheet is p=1, with scale a.

**Topology:** Local chart; global topology not asserted.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Triple orthogonal system (paraboloidal coordinate sheet)](https://mathcurve.com/surfaces.gb/tripleorthogonal/tripleorthog.shtml).

One sheet from a triple orthogonal system, not a representation of the whole system.

---

### Tube around a circular helix — `helix-tube`

**Parameters:** `R=2` (positive), `w=0.25` (positive), `b=0.4` (nonzero).

**Parametric (canonical):**

$$x=\frac{b w \sin{\left(u \right)} \sin{\left(v \right)}}{\sqrt{R^{2} + b^{2}}} + \left(R - w \cos{\left(v \right)}\right) \cos{\left(u \right)}\quad y=- \frac{b w \sin{\left(v \right)} \cos{\left(u \right)}}{\sqrt{R^{2} + b^{2}}} + \left(R - w \cos{\left(v \right)}\right) \sin{\left(u \right)}\quad z=\frac{R w \sin{\left(v \right)}}{\sqrt{R^{2} + b^{2}}} + b u$$

`x = (R-w*cos(v))*cos(u)+w*b*sin(v)*sin(u)/sqrt(R**2+b**2); y = (R-w*cos(v))*sin(u)-w*b*sin(v)*cos(u)/sqrt(R**2+b**2); z = b*u+w*R*sin(v)/sqrt(R**2+b**2)`

Display chart: u: [-2*pi, 2*pi], v: [0, 2*pi] (periodic).

**Domain:** Frenet normal/binormal tube; no global self-intersection guarantee.

**Geometry:** Circular normal cross-section of radius w.

**Topology:** Local chart; global topology not asserted.

**Capabilities:** immersion-aware-mesh.

**Presets:** default.

**Reference:** [MathCurve — Tube around a circular helix](https://mathcurve.com/surfaces.gb/tube/tube.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

## Curvature

### Rembs surface (C=1 regular patch) — `rembs-positive-curvature`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=\frac{\sqrt{2} a \left(- \sin{\left(u \right)} \sinh{\left(u \right)} + \cos{\left(u \right)} \cosh{\left(u \right)}\right) \cos{\left(\sqrt{2} v \right)}}{2 \left(- \frac{\cos^{2}{\left(\sqrt{2} v \right)}}{2} + \cosh^{2}{\left(u \right)}\right)}\quad y=- \frac{\sqrt{2} a \left(\sin{\left(u \right)} \cosh{\left(u \right)} + \cos{\left(u \right)} \sinh{\left(u \right)}\right) \cos{\left(\sqrt{2} v \right)}}{2 \left(- \frac{\cos^{2}{\left(\sqrt{2} v \right)}}{2} + \cosh^{2}{\left(u \right)}\right)}\quad z=a \left(v + \frac{\sqrt{2} \sin{\left(\sqrt{2} v \right)} \cos{\left(\sqrt{2} v \right)}}{2 \left(- \frac{\cos^{2}{\left(\sqrt{2} v \right)}}{2} + \cosh^{2}{\left(u \right)}\right)}\right)$$

`x = a*(cos(sqrt(2)*v)/sqrt(2)/(cosh(u)**2-cos(sqrt(2)*v)**2/2))*(cosh(u)*cos(u)-sinh(u)*sin(u)); y = -a*(cos(sqrt(2)*v)/sqrt(2)/(cosh(u)**2-cos(sqrt(2)*v)**2/2))*(cosh(u)*sin(u)+sinh(u)*cos(u)); z = a*(v+(cos(sqrt(2)*v)/sqrt(2)/(cosh(u)**2-cos(sqrt(2)*v)**2/2))*sin(sqrt(2)*v))`

Display chart: u: [-1.5, 1.5], v: [-0.9, 0.9].

**Domain:** C=1, scale a. The cleft endpoints v=±pi/(2sqrt(2)) are excluded.

**Geometry:** Normalized positive constant Gaussian curvature chart; scaling changes K to 1/a².

**Topology:** Local chart; global topology not asserted.

**Curvature reference:** `K=1/a**2`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Rembs surface (C=1 regular patch)](https://mathworld.wolfram.com/RembsSurface.html).

Independent normalized definition of a named curve/surface or explicit subfamily.

**Additional formula references:** [1](https://mathworld.wolfram.com/RembsSurface.html).

---

## Derived

### Parallel offsets of a sphere — `parallel-sphere`

**Parameters:** `R=2` (positive), `d=0.3` (R+d>0).

**Parametric (canonical):**

$$x=\left(R + d\right) \cos{\left(u \right)} \cos{\left(v \right)}\quad y=\left(R + d\right) \sin{\left(u \right)} \cos{\left(v \right)}\quad z=\left(R + d\right) \sin{\left(v \right)}$$

`x = (R+d)*cos(v)*cos(u); y = (R+d)*cos(v)*sin(u); z = (R+d)*sin(v)`

Display chart: u: [0, 2*pi] (periodic), v: [-pi/2, pi/2].

**Implicit:**

$$x^{2} + y^{2} + z^{2} - \left(R + d\right)^{2}=0$$

`x**2+y**2+z**2-(R+d)**2 = 0`

Plot bounds: [-4, 4, -4, 4, -4, 4]; relation: equivalent.

**Domain:** R+d>0; poles chart-degenerate.

**Geometry:** Normal offset radius R+d; collapse at d=-R excluded.

**Topology:** Closed orientable genus 0.

**Curvature reference:** `K=1/(R+d)**2`, `H=-1/(R+d)`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Parallel offsets of a sphere](https://mathcurve.com/surfaces.gb/parallele/parallele.shtml).

Explicit special case of the referenced parallel-surface operator.

---

## Design

### Bilinear Bézier surface patch — `bezier-bilinear`

**Parameters:** `z00=0` (any real), `z10=0.7` (any real), `z01=-0.3` (any real), `z11=1.1` (any real).

**Parametric (canonical):**

$$x=u\quad y=v\quad z=u v z_{11} + u z_{10} \left(1 - v\right) + v z_{01} \left(1 - u\right) + z_{00} \left(1 - u\right) \left(1 - v\right)$$

`x = u; y = v; z = (1-u)*(1-v)*z00+u*(1-v)*z10+(1-u)*v*z01+u*v*z11`

Display chart: u: [0, 1], v: [0, 1].

**Domain:** u,v in [0,1].

**Geometry:** Four control heights, degree (1,1); interpolates corners.

**Topology:** Orientable rectangular patch.

**Capabilities:** editable-control-points.

**Presets:** default.

**Reference:** [MathCurve — Bilinear Bézier surface patch](https://mathcurve.com/surfaces.gb/beziersu/beziersu.shtml).

Bilinear special case of the referenced Bézier surface family.

---

### Coons patch with sinusoidal boundaries — `coons-patch`

**Parameters:** `a=1.5` (positive), `b=0.7` (positive).

**Parametric (canonical):**

$$x=u\quad y=v\quad z=a \left(1 - v\right) \sin{\left(\pi u \right)} + b u \sin{\left(\pi v \right)}$$

`x = u; y = v; z = a*sin(pi*u)*(1-v)+b*sin(pi*v)*u`

Display chart: u: [0, 1], v: [0, 1].

**Domain:** u,v in [0,1].

**Geometry:** Transfinite blend: nonzero bottom and right edges; endpoint heights zero; bilinear correction vanishes.

**Topology:** Orientable rectangular patch.

**Capabilities:** boundary-curve-editor.

**Presets:** default.

**Reference:** [MathCurve — Coons patch with sinusoidal boundaries](https://mathcurve.com/surfaces.gb/patchcoons/patchcoons.shtml).

Independent example of a Coons boundary interpolation.

---

## Developable

### Circular cone — `cone`

**Parameters:** `m=1.85` (positive), `r=1.28` (positive).

**Parametric (canonical):**

$$x=v \cos{\left(u \right)}\quad y=v \sin{\left(u \right)}\quad z=m \left(\frac{r}{2} - v\right)$$

`x = v*cos(u); y = v*sin(u); z = m*(r/2-v)`

Display chart: u: [0, 2*pi] (periodic), v: [0, r].

**Implicit:**

$$- m^{2} \left(x^{2} + y^{2}\right) + \left(- \frac{m r}{2} + z\right)^{2}=0$$

`(z-m*r/2)**2-m**2*(x**2+y**2) = 0`

Plot bounds: [-4, 4, -4, 4, -4, 4]; relation: algebraic_consequence.

**constraints:** `["z<=m*r/2", "sqrt(x**2+y**2)<=r"]`

**Domain:** v in [0,r] is display truncation; v=0 singular apex; one nappe.

**Geometry:** K=0 off apex; parameter-cross points inward (native orientation flips sign).

**Topology:** Truncated disk including singular apex; no base cap.

**Curvature reference:** `K=0`, `H=m/(2*v*sqrt(1+m**2))`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Existing Atlas v1 ID:** `cone`.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Circular cone](https://mathcurve.com/surfaces.gb/conederevolution/conederevolution.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

### Circular cylinder — `cylinder`

**Parameters:** `R=1.5` (positive).

**Parametric (canonical):**

$$x=R \cos{\left(u \right)}\quad y=R \sin{\left(u \right)}\quad z=v$$

`x = R*cos(u); y = R*sin(u); z = v`

Display chart: u: [0, 2*pi] (periodic), v: [-2, 2].

**Implicit:**

$$- R^{2} + x^{2} + y^{2}=0$$

`x**2+y**2-R**2 = 0`

Plot bounds: [-4, 4, -4, 4, -4, 4]; relation: equivalent.

**Domain:** u cyclic, v real.

**Geometry:** Developable; outward normal.

**Topology:** Orientable, no caps in the analytic surface.

**Curvature reference:** `K=0`, `H=-1/(2*R)`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Existing Atlas v1 ID:** `cylinder`.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Circular cylinder](https://mathcurve.com/surfaces.gb/cylindrederevolution/cylindrederevolution.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

### Elliptic cone — `elliptic-cone`

**Parameters:** `a=2` (positive), `b=1.5` (positive), `c=1` (positive).

**Parametric (canonical):**

$$x=a v \cos{\left(u \right)}\quad y=b v \sin{\left(u \right)}\quad z=c v$$

`x = a*v*cos(u); y = b*v*sin(u); z = c*v`

Display chart: u: [0, 2*pi] (periodic), v: [0, 2].

**Implicit:**

$$- \frac{z^{2}}{c^{2}} + \frac{y^{2}}{b^{2}} + \frac{x^{2}}{a^{2}}=0$$

`x**2/a**2+y**2/b**2-z**2/c**2 = 0`

Plot bounds: [-4, 4, -4, 4, -4, 4]; relation: algebraic_consequence.

**constraints:** `["z>=0"]`

**Domain:** v>=0, apex v=0; opposite nappe not in canonical chart.

**Geometry:** Developable off apex.

**Topology:** Orientable regular region; cone apex singular.

**Curvature reference:** `K=0`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Elliptic cone](https://mathcurve.com/surfaces.gb/coneelliptique/coneelliptique.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

### Elliptic cylinder — `elliptic-cylinder`

**Parameters:** `a=1.5` (positive), `b=0.7` (positive).

**Parametric (canonical):**

$$x=a \cos{\left(u \right)}\quad y=b \sin{\left(u \right)}\quad z=v$$

`x = a*cos(u); y = b*sin(u); z = v`

Display chart: u: [0, 2*pi] (periodic), v: [-2, 2].

**Implicit:**

$$-1 + \frac{y^{2}}{b^{2}} + \frac{x^{2}}{a^{2}}=0$$

`x**2/a**2+y**2/b**2-1 = 0`

Plot bounds: [-4, 4, -4, 4, -4, 4]; relation: equivalent.

**Domain:** u cyclic, v real.

**Geometry:** K=0 everywhere.

**Topology:** Orientable cylinder.

**Curvature reference:** `K=0`, `H=-a*b/(2*(a**2*sin(u)**2+b**2*cos(u)**2)**(3/2))`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Elliptic cylinder](https://mathcurve.com/surfaces.gb/cylindreelliptique/cylindreelliptique.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

### Helix tangent developable — `tangent-developable`

**Parameters:** `a=1.5` (positive), `b=0.7` (positive).

**Parametric (canonical):**

$$x=- a v \sin{\left(u \right)} + a \cos{\left(u \right)}\quad y=a v \cos{\left(u \right)} + a \sin{\left(u \right)}\quad z=b \left(u + v\right)$$

`x = a*cos(u)-a*v*sin(u); y = a*sin(u)+a*v*cos(u); z = b*(u+v)`

Display chart: u: [-2*pi, 2*pi], v: [.1, 2].

**Domain:** u real, v≠0 regular sides; positive v patch displayed.

**Geometry:** Cuspidal edge v=0, K=0 on regular patch.

**Topology:** Open orientable patch; two sides meet singular edge.

**Curvature reference:** `K=0`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Capabilities:** rank-masks.

**Presets:** default.

**Reference:** [MathCurve — Helix tangent developable](https://mathcurve.com/surfaces.gb/devellopabledestangentes/devellopabledestangentes.shtml).

Independent tangent-developable example constructed from a circular helix.

---

### Hyperbolic cylinder — `hyperbolic-cylinder`

**Parameters:** `a=1` (positive), `b=0.7` (positive), `s=1` (-1 or 1).

**Parametric (canonical):**

$$x=a s \cosh{\left(u \right)}\quad y=b \sinh{\left(u \right)}\quad z=v$$

`x = s*a*cosh(u); y = b*sinh(u); z = v`

Display chart: u: [-2, 2], v: [-2, 2].

**Implicit:**

$$-1 - \frac{y^{2}}{b^{2}} + \frac{x^{2}}{a^{2}}=0$$

`x**2/a**2-y**2/b**2-1 = 0`

Plot bounds: [-4, 4, -4, 4, -4, 4]; relation: both_branches.

**Domain:** u,v real; s selects branch.

**Geometry:** K=0 on both branches.

**Topology:** Two disjoint orientable components.

**Curvature reference:** `K=0`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Capabilities:** standard expressions and plotting.

**Presets:** Opposite branch {"s": -1}.

**Reference:** [MathCurve — Hyperbolic cylinder](https://mathcurve.com/surfaces.gb/cylindrehyperbolic/cylindrehyperbolic.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

### Parabolic cylinder — `parabolic-cylinder`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=u\quad y=a u^{2}\quad z=v$$

`x = u; y = a*u**2; z = v`

Display chart: u: [-2, 2], v: [-2, 2].

**Implicit:**

$$- a x^{2} + y=0$$

`y-a*x**2 = 0`

Plot bounds: [-4, 4, -4, 4, -4, 4]; relation: equivalent.

**Domain:** u,v real.

**Geometry:** K=0.

**Topology:** Orientable noncompact.

**Curvature reference:** `K=0`, `H=-a/(1+4*a**2*u**2)**(3/2)`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Parabolic cylinder](https://mathcurve.com/surfaces.gb/cylindreparabolic/cylindreparabolic.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

## Elementary

### Inclined plane — `plane`

**Parameters:** `a=0.4` (any real), `b=-0.25` (any real), `c=0` (any real).

**Height (canonical):**

$$z=a x + b y + c$$

`z = a*x+b*y+c`

Display chart: x: [-2, 2], y: [-2, 2].

**Implicit:**

$$- a x - b y - c + z=0$$

`z-a*x-b*y-c = 0`

Plot bounds: [-4, 4, -4, 4, -4, 4]; relation: equivalent.

**Domain:** x,y real; finite plot rectangle.

**Geometry:** Flat regular surface.

**Topology:** Orientable, noncompact.

**Curvature reference:** `K=0`, `H=0`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Existing Atlas v1 ID:** `plane`.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Inclined plane](https://mathcurve.com/surfaces.gb/plan/plan.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

## Height-Graph

### Egg-box periodic graph — `egg-box`

**Parameters:** `a=1.5` (positive), `b=0.7` (positive).

**Height (canonical):**

$$z=a \cos{\left(\frac{x}{b} \right)} \cos{\left(\frac{y}{b} \right)}$$

`z = a*cos(x/b)*cos(y/b)`

Display chart: x: [-2*pi*b, 2*pi*b], y: [-2*pi*b, 2*pi*b].

**Domain:** x,y real; periodic height in each direction; not a coordinate-identification seam.

**Geometry:** Alternating elliptic peaks and saddle regions.

**Topology:** Orientable graph; finite display crop.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Egg-box periodic graph](https://mathcurve.com/surfaces.gb/boiteaoeufs/boiteaoeufs.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

### Monkey saddle — `monkey-saddle`

**Parameters:** `a=1` (positive).

**Height (canonical):**

$$z=a \left(x^{3} - 3 x y^{2}\right)$$

`z = a*(x**3-3*x*y**2)`

Display chart: x: [-2, 2], y: [-2, 2].

**Implicit:**

$$- a \left(x^{3} - 3 x y^{2}\right) + z=0$$

`z-a*(x**3-3*x*y**2) = 0`

Plot bounds: [-4, 4, -4, 4, -4, 4]; relation: equivalent.

**Domain:** x,y real.

**Geometry:** At origin both Hessian eigenvalues vanish; K≤0, negative away from origin.

**Topology:** Orientable graph.

**Curvature reference:** `K=-36*a**2*(x**2+y**2)/(1+9*a**2*(x**2+y**2)**2)**2`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Monkey saddle](https://mathcurve.com/surfaces.gb/selle/selle.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

### Translation surface (two sinusoidal curves) — `translation-wave`

**Parameters:** `a=1.5` (positive), `b=0.7` (positive).

**Height (canonical):**

$$z=a \cos{\left(x \right)} + b \cos{\left(y \right)}$$

`z = a*cos(x)+b*cos(y)`

Display chart: x: [-2*pi, 2*pi], y: [-2*pi, 2*pi].

**Domain:** x,y real; height is sum of single-variable functions.

**Geometry:** Periodic height; K sign changes with cos(x)cos(y).

**Topology:** Orientable graph.

**Curvature reference:** `K=a*b*cos(x)*cos(y)/(1+a**2*sin(x)**2+b**2*sin(y)**2)**2`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Translation surface (two sinusoidal curves)](https://mathcurve.com/surfaces.gb/translation/translation.shtml).

Independent example of a translation surface.

---

## Immersion

### Morin / Apéry halfway model (bounded chart) — `morin-apery-halfway`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=\frac{\sqrt{3} a \left(2 v + 1\right) \cos{\left(u \right)}}{3 \left(v^{2} - v \left(\sin{\left(2 u \right)} - \cos{\left(2 u \right)}\right) + 1\right)}\quad y=\frac{\sqrt{3} a \left(1 - 2 v\right) \sin{\left(u \right)}}{3 \left(v^{2} - v \left(\sin{\left(2 u \right)} - \cos{\left(2 u \right)}\right) + 1\right)}\quad z=\frac{a}{v^{2} - v \left(\sin{\left(2 u \right)} - \cos{\left(2 u \right)}\right) + 1}$$

`x = a*(1+2*v)*cos(u)/(sqrt(3)*(1+v*v-v*(sin(2*u)-cos(2*u)))); y = a*(1-2*v)*sin(u)/(sqrt(3)*(1+v*v-v*(sin(2*u)-cos(2*u)))); z = a/(1+v*v-v*(sin(2*u)-cos(2*u)))`

Display chart: u: [0, 2*pi] (periodic), v: [-4, 4].

**Domain:** Finite tau strip; poles at infinity are not welded. D is strictly positive by completing the square.

**Geometry:** Apéry closed halfway model coordinates on a bounded subchart; self-intersections are intrinsic to the immersion, not certified by the preview.

**Topology:** Underlying complete parameter sphere has an immersion; the preview omits the end identifications.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Morin / Apéry halfway model (bounded chart)](https://mathcurve.com/surfaces.gb/morin/morin.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

**Additional formula references:** [1](https://mathworld.wolfram.com/SphereEversion.html).

---

### Sine surface — `sine-surface`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \sin{\left(u \right)}\quad y=a \sin{\left(v \right)}\quad z=a \sin{\left(u + v \right)}$$

`x = a*sin(u); y = a*sin(v); z = a*sin(u+v)`

Display chart: u: [0, 2*pi] (periodic), v: [0, 2*pi] (periodic).

**Implicit:**

$$a^{2} \left(x - y - z\right) \left(x - y + z\right) \left(x + y - z\right) \left(x + y + z\right) + 4 x^{2} y^{2} z^{2}=0$$

`4*x**2*y**2*z**2+a**2*(x-y-z)*(x+y-z)*(x-y+z)*(x+y+z) = 0`

Plot bounds: [-4, 4, -4, 4, -4, 4]; relation: algebraic_consequence.

**Domain:** Doubly periodic chart. Multiple points may share XYZ; the implicit polynomial alone is not used as a topology certificate.

**Geometry:** Immersed periodic sine surface, not a single-valued height graph.

**Topology:** Parametric torus; coincident spatial samples are not merged.

**Capabilities:** immersion-aware-mesh.

**Presets:** default.

**Reference:** [MathCurve — Sine surface](https://mathcurve.com/surfaces.gb/sinus/sinus.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

**Additional formula references:** [1](https://mathworld.wolfram.com/SineSurface.html).

---

## Implicit-Family

### Cassini surface of revolution — `cassini-surface`

**Parameters:** `a=1` (positive), `b=1.3` (positive).

**Implicit (canonical):**

$$- b^{4} + \left(y^{2} + z^{2} + \left(- a + x\right)^{2}\right) \left(y^{2} + z^{2} + \left(a + x\right)^{2}\right)=0$$

`((x-a)**2+y**2+z**2)*((x+a)**2+y**2+z**2)-b**4 = 0`

Plot bounds: [-4, 4, -4, 4, -4, 4]; relation: equivalent.

**Domain:** a,b positive.

**Geometry:** b<a two components; b=a pinched level; b>a connected oval of revolution.

**Topology:** Topology changes at b=a.

**Capabilities:** implicit-contouring, singularity-masks.

**Presets:** Two components {"b": 0.7}; Pinch {"b": 1}.

**Reference:** [MathCurve — Cassini surface of revolution](https://mathcurve.com/surfaces.gb/cassini/cassini.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

## Minimal

### Bour-type minimal surface (m=3 example) — `bour-minimal-example`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(- \frac{u^{4} \cos{\left(4 v \right)}}{4} + \frac{u^{2} \cos{\left(2 v \right)}}{2}\right)\quad y=- a \left(\frac{u^{4} \sin{\left(4 v \right)}}{4} + \frac{u^{2} \sin{\left(2 v \right)}}{2}\right)\quad z=\frac{2 a u^{3} \cos{\left(3 v \right)}}{3}$$

`x = a*(u**2*cos(2*v)/2-u**4*cos(4*v)/4); y = -a*(u**2*sin(2*v)/2+u**4*sin(4*v)/4); z = 2*a*u**3*cos(3*v)/3`

Display chart: u: [0.2, 1.3], v: [0, 2*pi] (periodic).

**Domain:** Weierstrass power example away from u=0.

**Geometry:** Minimal immersion on the regular chart.

**Topology:** Local chart; global topology not asserted.

**Curvature reference:** `H=0`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Bour-type minimal surface (m=3 example)](https://mathcurve.com/surfaces.gb/bour/bour.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Catalan minimal surface — `catalan-minimal`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(u - \sin{\left(u \right)} \cosh{\left(v \right)}\right)\quad y=a \left(- \cos{\left(u \right)} \cosh{\left(v \right)} + 1\right)\quad z=4 a \sin{\left(\frac{u}{2} \right)} \sinh{\left(\frac{v}{2} \right)}$$

`x = a*(u-sin(u)*cosh(v)); y = a*(1-cos(u)*cosh(v)); z = 4*a*sin(u/2)*sinh(v/2)`

Display chart: u: [0, 4*pi], v: [-1.2, 1.2].

**Domain:** u,v real; repeated periods in x are translations, not seams.

**Geometry:** Minimal at regular points; cuspidal/stationary sites require rank checks.

**Topology:** Immersed; chart singularities not globally classified.

**Curvature reference:** `H=0`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Capabilities:** rank-masks.

**Presets:** default.

**Reference:** [MathCurve — Catalan minimal surface](https://mathcurve.com/surfaces.gb/minimale/minimale-catalan.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

### Catenoid — `catenoid`

**Parameters:** `a=0.73` (positive).

**Parametric (canonical):**

$$x=a \cos{\left(u \right)} \cosh{\left(v \right)}\quad y=a \sin{\left(u \right)} \cosh{\left(v \right)}\quad z=a v$$

`x = a*cosh(v)*cos(u); y = a*cosh(v)*sin(u); z = a*v`

Display chart: u: [0, 2*pi] (periodic), v: [-1.25, 1.25].

**Implicit:**

$$- a^{2} \cosh^{2}{\left(\frac{z}{a} \right)} + x^{2} + y^{2}=0$$

`x**2+y**2-a**2*cosh(z/a)**2 = 0`

Plot bounds: [-4, 4, -4, 4, -4, 4]; relation: equivalent.

**Domain:** u periodic, v real.

**Geometry:** Minimal H=0; K<0.

**Topology:** Orientable cylinder topology.

**Curvature reference:** `K=-1/(a**2*cosh(v)**4)`, `H=0`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Existing Atlas v1 ID:** `catenoid`.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Catenoid](https://mathcurve.com/surfaces.gb/catenoid/catenoid.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

### Costa minimal surface (square-lattice chart) — `costa-minimal-patch`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \operatorname{costax}{\left(u,v \right)}\quad y=a \operatorname{costay}{\left(u,v \right)}\quad z=a \operatorname{costaz}{\left(u,v \right)}$$

`x = a*costax(u,v); y = a*costay(u,v); z = a*costaz(u,v)`

Display chart: u: [0.075, 0.925], v: [0.075, 0.925].

**Domain:** Open rectangle inside the square lattice; all three punctures on the boundary excluded. Native square Weierstrass P and zeta.

**Geometry:** Gray’s normalized Costa coordinates, with translation constants omitted. The complete surface is a punctured torus; this rectangular patch does not weld periods.

**Topology:** Analytic full surface has genus one and three ends; this chart is not a closed torus or global embedding certificate.

**Capabilities:** native-special-functions.

**Presets:** default.

**Reference:** [MathCurve — Costa minimal surface (square-lattice chart)](https://mathcurve.com/surfaces.gb/costa/costa.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

**Additional formula references:** [1](https://gaceta.rsme.es/abrir.php?id=381).

---

### Degree-five Enneper (Jeener-related example) — `jeener-enneper-degree-five`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(- \frac{u^{5}}{5} + 2 u^{3} v^{2} - u v^{4} + u\right)\quad y=a \left(- u^{4} v + 2 u^{2} v^{3} - \frac{v^{5}}{5} - v\right)\quad z=\frac{2 a \left(u^{3} - 3 u v^{2}\right)}{3}$$

`x = a*(u-(u**5-10*u**3*v**2+5*u*v**4)/5); y = a*(-v-(5*u**4*v-10*u**2*v**3+v**5)/5); z = 2*a*(u**3-3*u*v**2)/3`

Display chart: u: [-1, 1], v: [-1, 1].

**Domain:** Bounded regular chart; immersion need not be globally embedded.

**Geometry:** Generalized Enneper example with Weierstrass data f=1, g=w²; degree five and H=0.

**Topology:** Local chart; global topology not asserted.

**Curvature reference:** `H=0`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Degree-five Enneper (Jeener-related example)](https://mathcurve.com/surfaces.gb/jeener/jeener.shtml).

Independently derived degree-five Weierstrass example related to the referenced minimal flower.

---

### Enneper surface — `enneper`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(- \frac{u^{3}}{3} + u v^{2} + u\right)\quad y=a \left(u^{2} v - \frac{v^{3}}{3} + v\right)\quad z=a \left(u^{2} - v^{2}\right)$$

`x = a*(u-u**3/3+u*v**2); y = a*(v-v**3/3+v*u**2); z = a*(u**2-v**2)`

Display chart: u: [-2, 2], v: [-2, 2].

**Domain:** u,v real.

**Geometry:** Regular immersion; self-intersections for large parameter ranges.

**Topology:** Immersed orientable plane.

**Curvature reference:** `K=-4/(a**2*(1+u**2+v**2)**4)`, `H=0`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Enneper surface](https://mathcurve.com/surfaces.gb/enneper/enneper.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

### Finite Riemann minimal surface (López–Ros chart) — `riemann-finite-lopez-ros`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(\frac{3 u}{8} + \frac{u \left(u^{2} + v^{2} - 1\right)}{4 u^{2} v^{2} + \left(u^{2} - v^{2} - 1\right)^{2}}\right)\quad y=a \left(- \frac{5 v}{8} - \frac{v \left(u^{2} + v^{2} + 1\right)}{4 u^{2} v^{2} + \left(u^{2} - v^{2} - 1\right)^{2}}\right)\quad z=\frac{a \left(u + \log{\left(\frac{v^{2} + \left(u - 1\right)^{2}}{v^{2} + \left(u + 1\right)^{2}} \right)}\right)}{2}$$

`x = a*(3*u/8+(u*(u*u+v*v-1)/((u*u-v*v-1)**2+4*u*u*v*v))); y = a*(-5*v/8+(-v*(u*u+v*v+1)/((u*u-v*v-1)**2+4*u*u*v*v))); z = a*(u+log(((u-1)**2+v*v)/((u+1)**2+v*v)))/2`

Display chart: u: [-2, 2], v: [0.12, 2].

**Domain:** Upper half-plane rectangle avoids the two finite punctures; rho=1/2. Full surface can self-intersect.

**Geometry:** Real Weierstrass primitives for g=(z²+3)/(2(z²−1)), omega=dz. Catenoid-type and planar ends are truncated.

**Topology:** Local chart; global topology not asserted.

**Curvature reference:** `H=0`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Finite Riemann minimal surface (López–Ros chart)](https://mathcurve.com/surfaces.gb/weber/weber.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

**Additional formula references:** [1](https://home.hiroshima-u.ac.jp/fujimori/x3d-finiteriemann3.html).

---

### Henneberg minimal surface (regular chart) — `henneberg-minimal`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(2 \cos{\left(v \right)} \sinh{\left(u \right)} - \frac{2 \cos{\left(3 v \right)} \sinh{\left(3 u \right)}}{3}\right)\quad y=a \left(2 \sin{\left(v \right)} \sinh{\left(u \right)} + \frac{2 \sin{\left(3 v \right)} \sinh{\left(3 u \right)}}{3}\right)\quad z=2 a \cos{\left(2 v \right)} \cosh{\left(2 u \right)}$$

`x = a*(2*sinh(u)*cos(v)-2*sinh(3*u)*cos(3*v)/3); y = a*(2*sinh(u)*sin(v)+2*sinh(3*u)*sin(3*v)/3); z = 2*a*cosh(2*u)*cos(2*v)`

Display chart: u: [0.25, 1], v: [0, 2*pi] (periodic).

**Domain:** Positive u chart excludes the singular set at u=0.

**Geometry:** Minimal surface; global immersion and identifications not qualified.

**Topology:** Local chart; global topology not asserted.

**Curvature reference:** `H=0`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Capabilities:** immersion-aware-mesh.

**Presets:** default.

**Reference:** [MathCurve — Henneberg minimal surface (regular chart)](https://mathcurve.com/surfaces.gb/henneberg/henneberg.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Jorge–Meeks trinoid (regular central patch) — `jorge-meeks-trinoid-patch`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(- \frac{2 \log{\left(v^{2} + \left(u - 1\right)^{2} \right)}}{9} + \frac{\log{\left(\left(u + \frac{1}{2}\right)^{2} + \left(v - \frac{\sqrt{3}}{2}\right)^{2} \right)}}{9} + \frac{\log{\left(\left(u + \frac{1}{2}\right)^{2} + \left(v + \frac{\sqrt{3}}{2}\right)^{2} \right)}}{9} + \frac{\frac{u}{6} - \frac{\sqrt{3} \left(v + \frac{\sqrt{3}}{2}\right)}{18} + \frac{1}{12}}{\left(u + \frac{1}{2}\right)^{2} + \left(v + \frac{\sqrt{3}}{2}\right)^{2}} + \frac{\frac{u}{6} + \frac{\sqrt{3} \left(v - \frac{\sqrt{3}}{2}\right)}{18} + \frac{1}{12}}{\left(u + \frac{1}{2}\right)^{2} + \left(v - \frac{\sqrt{3}}{2}\right)^{2}}\right)\quad y=a \left(- \frac{2 v}{9 v^{2} + 9 \left(u - 1\right)^{2}} + \frac{\sqrt{3} \log{\left(\left(u + \frac{1}{2}\right)^{2} + \left(v - \frac{\sqrt{3}}{2}\right)^{2} \right)}}{9} - \frac{\sqrt{3} \log{\left(\left(u + \frac{1}{2}\right)^{2} + \left(v + \frac{\sqrt{3}}{2}\right)^{2} \right)}}{9} + \frac{- \frac{v}{18} + \frac{\sqrt{3} \left(u + \frac{1}{2}\right)}{18} - \frac{\sqrt{3}}{36}}{\left(u + \frac{1}{2}\right)^{2} + \left(v + \frac{\sqrt{3}}{2}\right)^{2}} + \frac{- \frac{v}{18} - \frac{\sqrt{3} \left(u + \frac{1}{2}\right)}{18} + \frac{\sqrt{3}}{36}}{\left(u + \frac{1}{2}\right)^{2} + \left(v - \frac{\sqrt{3}}{2}\right)^{2}}\right)\quad z=a \left(\frac{\frac{2}{9} - \frac{2 u}{9}}{v^{2} + \left(u - 1\right)^{2}} + \frac{\frac{u}{9} + \frac{\sqrt{3} \left(v + \frac{\sqrt{3}}{2}\right)}{9} + \frac{1}{18}}{\left(u + \frac{1}{2}\right)^{2} + \left(v + \frac{\sqrt{3}}{2}\right)^{2}} + \frac{\frac{u}{9} - \frac{\sqrt{3} \left(v - \frac{\sqrt{3}}{2}\right)}{9} + \frac{1}{18}}{\left(u + \frac{1}{2}\right)^{2} + \left(v - \frac{\sqrt{3}}{2}\right)^{2}}\right)$$

`x = a*(-2*log(v**2 + (u - 1)**2)/9 + log((u + 1/2)**2 + (v - sqrt(3)/2)**2)/9 + log((u + 1/2)**2 + (v + sqrt(3)/2)**2)/9 + (u/6 - sqrt(3)*(v + sqrt(3)/2)/18 + 1/12)/((u + 1/2)**2 + (v + sqrt(3)/2)**2) + (u/6 + sqrt(3)*(v - sqrt(3)/2)/18 + 1/12)/((u + 1/2)**2 + (v - sqrt(3)/2)**2)); y = a*(-2*v/(9*(v**2 + (u - 1)**2)) + sqrt(3)*log((u + 1/2)**2 + (v - sqrt(3)/2)**2)/9 - sqrt(3)*log((u + 1/2)**2 + (v + sqrt(3)/2)**2)/9 + (-v/18 + sqrt(3)*(u + 1/2)/18 - sqrt(3)/36)/((u + 1/2)**2 + (v + sqrt(3)/2)**2) + (-v/18 - sqrt(3)*(u + 1/2)/18 + sqrt(3)/36)/((u + 1/2)**2 + (v - sqrt(3)/2)**2)); z = a*((2/9 - 2*u/9)/(v**2 + (u - 1)**2) + (u/9 + sqrt(3)*(v + sqrt(3)/2)/9 + 1/18)/((u + 1/2)**2 + (v + sqrt(3)/2)**2) + (u/9 - sqrt(3)*(v - sqrt(3)/2)/9 + 1/18)/((u + 1/2)**2 + (v - sqrt(3)/2)**2))`

Display chart: u: [-0.4, 0.7], v: [-0.7, 0.7].

**Domain:** Rectangular complex-coordinate patch excludes all three poles w³=1; not a complete three-ended rendering.

**Geometry:** Real primitive of the Jorge–Meeks Weierstrass differential; minimal regular patch with H=0.

**Topology:** Local chart; global topology not asserted.

**Curvature reference:** `H=0`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Jorge–Meeks trinoid (regular central patch)](https://mathcurve.com/surfaces.gb/trinoide/trinoide.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Minimal helicoid — `helicoid`

**Parameters:** `a=0.7` (positive).

**Parametric (canonical):**

$$x=u \cos{\left(v \right)}\quad y=u \sin{\left(v \right)}\quad z=a v$$

`x = u*cos(v); y = u*sin(v); z = a*v`

Display chart: u: [-2, 2], v: [-2*pi, 2*pi].

**Domain:** u,v real; v not periodic due to pitch.

**Geometry:** Minimal ruled surface; K<0 including axis.

**Topology:** Orientable, simply connected.

**Curvature reference:** `K=-a**2/(a**2+u**2)**2`, `H=0`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Minimal helicoid](https://mathcurve.com/surfaces.gb/helicoidminimal/helicoidminimal.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

### Richmond minimal surface — `richmond-minimal`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(- \frac{u^{3} \cos{\left(3 v \right)}}{3} - \frac{\cos{\left(v \right)}}{u}\right)\quad y=a \left(- \frac{u^{3} \sin{\left(3 v \right)}}{3} - \frac{\sin{\left(v \right)}}{u}\right)\quad z=2 a u \cos{\left(v \right)}$$

`x = a*(-cos(v)/u-u**3*cos(3*v)/3); y = a*(-sin(v)/u-u**3*sin(3*v)/3); z = 2*a*u*cos(v)`

Display chart: u: [0.4, 2], v: [0, 2*pi] (periodic).

**Domain:** Power Weierstrass chart with u>0; bounded display.

**Geometry:** Minimal surface with an excluded singular parameter origin.

**Topology:** Local chart; global topology not asserted.

**Curvature reference:** `H=0`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Richmond minimal surface](https://mathcurve.com/surfaces.gb/richmond/richmond.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Riemann minimal example (skew catenoid patch) — `riemann-skew-catenoid`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(\sqrt{2} \left(\frac{\sqrt{2} u}{2} - \operatorname{jacobiepsilon}{\left(\sqrt{2} u,0.5 \right)} + \frac{\operatorname{jacobidn}{\left(\sqrt{2} u,0.5 \right)} \operatorname{jacobisn}{\left(\sqrt{2} u,0.5 \right)}}{\operatorname{jacobicn}{\left(\sqrt{2} u,0.5 \right)}}\right) + \frac{\cos{\left(v \right)}}{\operatorname{jacobicn}{\left(\sqrt{2} u,0.5 \right)}}\right)\quad y=\frac{a \sin{\left(v \right)}}{\operatorname{jacobicn}{\left(\sqrt{2} u,0.5 \right)}}\quad z=a u$$

`x = a*(sqrt(2)*(jacobisn((sqrt(2)*u),0.5)*jacobidn((sqrt(2)*u),0.5)/jacobicn((sqrt(2)*u),0.5)-jacobiepsilon((sqrt(2)*u),0.5)+(sqrt(2)*u)/2)+cos(v)/jacobicn((sqrt(2)*u),0.5)); y = a*sin(v)/jacobicn((sqrt(2)*u),0.5); z = a*u`

Display chart: u: [-1, 1], v: [0, 2*pi] (periodic).

**Domain:** Horizontal circles; bounded between asymptotic planes. Parameter m=1/2. The periodic continuation is not generated.

**Geometry:** Circle radius r=1/cn(sqrt(2)u|1/2), center c with c′=r² and r′²=r⁴−1; these identities give H=0.

**Topology:** Local chart; global topology not asserted.

**Capabilities:** native-special-functions.

**Presets:** default.

**Reference:** [MathCurve — Riemann minimal example (skew catenoid patch)](https://mathcurve.com/surfaces.gb/catenoid/catenoidgauche.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Scherk minimal graph — `scherk-first`

**Parameters:** `a=1` (positive).

**Height (canonical):**

$$z=a \log{\left(\frac{\cos{\left(\frac{y}{a} \right)}}{\cos{\left(\frac{x}{a} \right)}} \right)}$$

`z = a*log(cos(y/a)/cos(x/a))`

Display chart: x: (-pi*a/2, pi*a/2), y: (-pi*a/2, pi*a/2).

**Implicit:**

$$e^{\frac{z}{a}} \cos{\left(\frac{x}{a} \right)} - \cos{\left(\frac{y}{a} \right)}=0$$

`exp(z/a)*cos(x/a)-cos(y/a) = 0`

Plot bounds: [-4, 4, -4, 4, -4, 4]; relation: algebraic_consequence.

**constraints:** `["abs(x)<pi*a/2", "abs(y)<pi*a/2"]`

**Domain:** One simply connected fundamental square with positive cosines; edges excluded.

**Geometry:** Minimal; divergent at boundary away from corners.

**Topology:** Open graph patch.

**Curvature reference:** `H=0`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Scherk minimal graph](https://mathcurve.com/surfaces.gb/scherk/scherk.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

### Scherk singly periodic implicit surface — `scherk-second`

**Parameters:** `a=1` (positive).

**Implicit (canonical):**

$$\sin{\left(\frac{z}{a} \right)} - \sinh{\left(\frac{x}{a} \right)} \sinh{\left(\frac{y}{a} \right)}=0$$

`sin(z/a)-sinh(x/a)*sinh(y/a) = 0`

Plot bounds: [-3, 3, -3, 3, -6, 6]; relation: equivalent.

**Domain:** Complete implicit level set; regular gradient required.

**Geometry:** Exact minimal surface; verify H using implicit gradient and Hessian.

**Topology:** Singly periodic in z.

**Curvature reference:** `H=0`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Capabilities:** implicit-contouring, implicit-differential.

**Presets:** default.

**Reference:** [MathCurve — Scherk singly periodic implicit surface](https://mathcurve.com/surfaces.gb/scherk/scherk.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

## Nonorientable

### Boy surface (Apéry polynomial chart) — `boy-apery`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=\frac{a \left(\left(\sin^{2}{\left(u \right)} \sin^{2}{\left(v \right)} - \sin^{2}{\left(v \right)} \cos^{2}{\left(u \right)}\right) \sin{\left(u \right)} \sin^{2}{\left(v \right)} \cos{\left(u \right)} + 2 \left(\sin^{2}{\left(u \right)} \sin^{2}{\left(v \right)} - \cos^{2}{\left(v \right)}\right) \sin{\left(u \right)} \sin{\left(v \right)} \cos{\left(v \right)} + \left(\sin^{2}{\left(v \right)} \cos^{2}{\left(u \right)} - \cos^{2}{\left(v \right)}\right) \sin{\left(v \right)} \cos{\left(u \right)} \cos{\left(v \right)} - \sin^{2}{\left(u \right)} \sin^{2}{\left(v \right)} + 2 \sin^{2}{\left(v \right)} \cos^{2}{\left(u \right)} - \cos^{2}{\left(v \right)}\right)}{2}\quad y=\frac{\sqrt{3} a \left(\left(\sin^{2}{\left(u \right)} \sin^{2}{\left(v \right)} - \sin^{2}{\left(v \right)} \cos^{2}{\left(u \right)}\right) \sin{\left(u \right)} \sin^{2}{\left(v \right)} \cos{\left(u \right)} + \left(- \sin^{2}{\left(v \right)} \cos^{2}{\left(u \right)} + \cos^{2}{\left(v \right)}\right) \sin{\left(v \right)} \cos{\left(u \right)} \cos{\left(v \right)} + \sin^{2}{\left(u \right)} \sin^{2}{\left(v \right)} - \cos^{2}{\left(v \right)}\right)}{2}\quad z=\frac{a \left(\left(- \sin{\left(u \right)} \sin{\left(v \right)} + \cos{\left(v \right)}\right) \left(4 \sin{\left(u \right)} \sin{\left(v \right)} - 4 \sin{\left(v \right)} \cos{\left(u \right)}\right) \left(\sin{\left(v \right)} \cos{\left(u \right)} - \cos{\left(v \right)}\right) + \left(\sin{\left(u \right)} \sin{\left(v \right)} + \sin{\left(v \right)} \cos{\left(u \right)} + \cos{\left(v \right)}\right)^{3}\right) \left(\sin{\left(u \right)} \sin{\left(v \right)} + \sin{\left(v \right)} \cos{\left(u \right)} + \cos{\left(v \right)}\right)}{8}$$

`x = a*((2*(sin(v)*cos(u))**2-(sin(v)*sin(u))**2-cos(v)**2)+2*(sin(v)*sin(u))*cos(v)*((sin(v)*sin(u))**2-cos(v)**2)+cos(v)*(sin(v)*cos(u))*((sin(v)*cos(u))**2-cos(v)**2)+(sin(v)*cos(u))*(sin(v)*sin(u))*((sin(v)*sin(u))**2-(sin(v)*cos(u))**2))/2; y = a*sqrt(3)*(((sin(v)*sin(u))**2-cos(v)**2)+cos(v)*(sin(v)*cos(u))*(cos(v)**2-(sin(v)*cos(u))**2)+(sin(v)*cos(u))*(sin(v)*sin(u))*((sin(v)*sin(u))**2-(sin(v)*cos(u))**2))/2; z = a*((sin(v)*cos(u))+(sin(v)*sin(u))+cos(v))*(((sin(v)*cos(u))+(sin(v)*sin(u))+cos(v))**3+4*((sin(v)*sin(u))-(sin(v)*cos(u)))*(cos(v)-(sin(v)*sin(u)))*((sin(v)*cos(u))-cos(v)))/8`

Display chart: u: [0, 2*pi] (periodic), v: [0, pi/2].

**Domain:** Unit hemisphere; antipodal equatorial points map to equal positions. Chart coordinates themselves may degenerate at the pole.

**Geometry:** Polynomial immersion of the projective plane. No global numerical rank or self-intersection certification is claimed.

**Topology:** Immersed real projective plane; reference only because global identification and immersion-aware mesh are required.

**Capabilities:** immersion-aware-mesh, projective-identification, rank-masks.

**Presets:** default.

**Reference:** [MathCurve — Boy surface (Apéry polynomial chart)](https://mathcurve.com/surfaces.gb/boy/boy.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

**Additional formula references:** [1](https://mathworld.wolfram.com/BoySurface.html).

---

### Cross-cap (hemisphere chart) — `cross-cap-projective`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \sin{\left(u \right)} \sin{\left(v \right)} \cos{\left(v \right)}\quad y=a \sin{\left(2 u \right)} \sin^{2}{\left(v \right)}\quad z=a \sin^{2}{\left(v \right)} \cos{\left(2 u \right)}$$

`x = a*sin(u)*sin(v)*cos(v); y = a*sin(2*u)*sin(v)**2; z = a*cos(2*u)*sin(v)**2`

Display chart: u: [0, 2*pi] (periodic), v: [0, pi/2].

**Domain:** A hemisphere chart with equatorial antipodal identification. The pole and rank loss require special handling.

**Geometry:** A projective-plane image with self-intersection and singular points.

**Topology:** Real projective-plane parametrization; distinct sheets and boundary identification are not welded.

**Capabilities:** immersion-aware-mesh, projective-identification, rank-masks.

**Presets:** default.

**Reference:** [MathCurve — Cross-cap (hemisphere chart)](https://mathcurve.com/surfaces.gb/bonnetcroise/bonnetcroise.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

**Additional formula references:** [1](https://mathworld.wolfram.com/Cross-Cap.html).

---

## Parametric

### Bohemian dome — `bohemian-dome`

**Parameters:** `a=1.5` (positive), `b=0.7` (positive).

**Parametric (canonical):**

$$x=a \cos{\left(u \right)} + b \cos{\left(v \right)}\quad y=a \sin{\left(u \right)}\quad z=b \sin{\left(v \right)}$$

`x = a*cos(u)+b*cos(v); y = a*sin(u); z = b*sin(v)`

Display chart: u: [0, 2*pi] (periodic), v: [0, 2*pi] (periodic).

**Domain:** u,v modulo 2*pi.

**Geometry:** Translation of two orthogonal circles; chart rank degenerates at aligned tangent directions.

**Topology:** Periodic parameter domain, possibly singular image; do not equate domain genus with image topology.

**Capabilities:** rank-masks.

**Presets:** default.

**Reference:** [MathCurve — Bohemian dome](https://mathcurve.com/surfaces.gb/boheme/boheme.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

### Logarithmic spiral shell — `seashell`

**Parameters:** `R=2` (R>r>0), `r=0.5` (0<r<R), `b=0.09` (positive), `c=0.3` (any real).

**Parametric (canonical):**

$$x=\left(R + r \cos{\left(v \right)}\right) e^{b u} \cos{\left(u \right)}\quad y=\left(R + r \cos{\left(v \right)}\right) e^{b u} \sin{\left(u \right)}\quad z=\left(c + r \sin{\left(v \right)}\right) e^{b u}$$

`x = exp(b*u)*(R+r*cos(v))*cos(u); y = exp(b*u)*(R+r*cos(v))*sin(u); z = exp(b*u)*(c+r*sin(v))`

Display chart: u: [0, 4*pi], v: [0, 2*pi] (periodic).

**Domain:** u finite growth interval, v cyclic.

**Geometry:** Expanding tube, not claimed to model a specific biological species.

**Topology:** Orientable patch with two end boundaries; self-overlap depends on parameters.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Logarithmic spiral shell](https://mathcurve.com/surfaces.gb/coquillage/coquillage.shtml).

Independent shell-family construction inspired by the referenced sea-shell class.

---

## Periodic-Level-Set

### Gyroid trigonometric level-set approximation — `gyroid-nodal`

**Parameters:** none.

**Implicit (canonical):**

$$\sin{\left(x \right)} \cos{\left(y \right)} + \sin{\left(y \right)} \cos{\left(z \right)} + \sin{\left(z \right)} \cos{\left(x \right)}=0$$

`sin(x)*cos(y)+sin(y)*cos(z)+sin(z)*cos(x) = 0`

Plot bounds: [-6.283, 6.283, -6.283, 6.283, -6.283, 6.283]; relation: equivalent.

**Domain:** All coordinates real, 2*pi periodic.

**Geometry:** Nodal approximation, not an exact minimal surface; compute H instead of assuming zero.

**Topology:** Periodic cell with explicit face gluing required.

**Capabilities:** implicit-contouring, periodic-cell.

**Presets:** default.

**Reference:** [MathCurve — Gyroid trigonometric level-set approximation](https://mathcurve.com/surfaces.gb/Gyroide/gyroide.shtml).

Trigonometric approximation to the referenced gyroid, not its exact minimal parameterization.

---

### Neovius trigonometric level-set approximation — `neovius-nodal`

**Parameters:** none.

**Implicit (canonical):**

$$4 \cos{\left(x \right)} \cos{\left(y \right)} \cos{\left(z \right)} + 3 \cos{\left(x \right)} + 3 \cos{\left(y \right)} + 3 \cos{\left(z \right)}=0$$

`3*(cos(x)+cos(y)+cos(z))+4*cos(x)*cos(y)*cos(z) = 0`

Plot bounds: [-6.283, 6.283, -6.283, 6.283, -6.283, 6.283]; relation: equivalent.

**Domain:** 2*pi periodic each coordinate.

**Geometry:** Nodal approximation; do not identify with exact minimal surface.

**Topology:** Periodic cell only.

**Capabilities:** implicit-contouring, periodic-cell.

**Presets:** default.

**Reference:** [MathCurve — Neovius trigonometric level-set approximation](https://mathcurve.com/surfaces.gb/neovius/neovius.shtml).

Trigonometric approximation to the referenced surface.

---

### Schwarz D trigonometric level-set approximation — `schwarz-d-nodal`

**Parameters:** none.

**Implicit (canonical):**

$$\sin{\left(x \right)} \sin{\left(y \right)} \sin{\left(z \right)} + \sin{\left(x \right)} \cos{\left(y \right)} \cos{\left(z \right)} + \sin{\left(y \right)} \cos{\left(x \right)} \cos{\left(z \right)} + \sin{\left(z \right)} \cos{\left(x \right)} \cos{\left(y \right)}=0$$

`sin(x)*sin(y)*sin(z)+sin(x)*cos(y)*cos(z)+cos(x)*sin(y)*cos(z)+cos(x)*cos(y)*sin(z) = 0`

Plot bounds: [-6.283, 6.283, -6.283, 6.283, -6.283, 6.283]; relation: equivalent.

**Domain:** 2*pi periodic each coordinate.

**Geometry:** Nodal approximation; not certified minimal.

**Topology:** Periodic cell only.

**Capabilities:** implicit-contouring, periodic-cell.

**Presets:** default.

**Reference:** [MathCurve — Schwarz D trigonometric level-set approximation](https://mathcurve.com/surfaces.gb/schwarz/schwarz.shtml).

Nodal approximation of a referenced Schwarz family member.

---

### Schwarz P trigonometric level-set approximation — `schwarz-p-nodal`

**Parameters:** none.

**Implicit (canonical):**

$$\cos{\left(x \right)} + \cos{\left(y \right)} + \cos{\left(z \right)}=0$$

`cos(x)+cos(y)+cos(z) = 0`

Plot bounds: [-6.283, 6.283, -6.283, 6.283, -6.283, 6.283]; relation: equivalent.

**Domain:** All coordinates real; 2*pi periodic.

**Geometry:** Approximation to P minimal surface; not exactly H=0.

**Topology:** Periodic cell only.

**Capabilities:** implicit-contouring, periodic-cell.

**Presets:** default.

**Reference:** [MathCurve — Schwarz P trigonometric level-set approximation](https://mathcurve.com/surfaces.gb/schwarz/schwarz.shtml).

Nodal approximation of a referenced Schwarz family member.

---

## Quadric

### Ellipsoid of revolution — `spheroid`

**Parameters:** `a=2` (positive), `c=1.3` (positive).

**Parametric (canonical):**

$$x=a \cos{\left(u \right)} \cos{\left(v \right)}\quad y=a \sin{\left(u \right)} \cos{\left(v \right)}\quad z=c \sin{\left(v \right)}$$

`x = a*cos(v)*cos(u); y = a*cos(v)*sin(u); z = c*sin(v)`

Display chart: u: [0, 2*pi] (periodic), v: [-pi/2, pi/2].

**Implicit:**

$$-1 + \frac{z^{2}}{c^{2}} + \frac{x^{2} + y^{2}}{a^{2}}=0$$

`(x**2+y**2)/a**2+z**2/c**2-1 = 0`

Plot bounds: [-4, 4, -4, 4, -4, 4]; relation: equivalent.

**Domain:** a,c positive; same angular chart as sphere.

**Geometry:** c>a prolate; c=a sphere; c<a oblate.

**Topology:** Closed orientable genus 0.

**Capabilities:** standard expressions and plotting.

**Presets:** Prolate {"c": 3}; Sphere {"c": 2}.

**Reference:** [MathCurve — Ellipsoid of revolution](https://mathcurve.com/surfaces.gb/ellipsoid/ellipsoidrevol.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

### Elliptic paraboloid — `elliptic-paraboloid`

**Parameters:** `a=1.5` (positive), `b=0.7` (positive).

**Height (canonical):**

$$z=a x^{2} + b y^{2}$$

`z = a*x**2+b*y**2`

Display chart: x: [-2, 2], y: [-2, 2].

**Implicit:**

$$- a x^{2} - b y^{2} + z=0$$

`z-a*x**2-b*y**2 = 0`

Plot bounds: [-4, 4, -4, 4, -4, 4]; relation: equivalent.

**Domain:** x,y real; a,b positive.

**Geometry:** Positive K; upward normal.

**Topology:** Orientable noncompact.

**Curvature reference:** `K=4*a*b/(1+4*a**2*x**2+4*b**2*y**2)**2`, `H=(a*(1+4*b**2*y**2)+b*(1+4*a**2*x**2))/(1+4*a**2*x**2+4*b**2*y**2)**(3/2)`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Elliptic paraboloid](https://mathcurve.com/surfaces.gb/paraboloidelliptic/paraboloidelliptic.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

### Hyperbolic paraboloid — `hyperbolic-paraboloid`

**Parameters:** `a=1.5` (positive), `b=0.7` (positive).

**Height (canonical):**

$$z=a x^{2} - b y^{2}$$

`z = a*x**2-b*y**2`

Display chart: x: [-2, 2], y: [-2, 2].

**Implicit:**

$$- a x^{2} + b y^{2} + z=0$$

`z-a*x**2+b*y**2 = 0`

Plot bounds: [-4, 4, -4, 4, -4, 4]; relation: equivalent.

**Domain:** x,y real; a,b positive.

**Geometry:** Every point has K<0. Doubly ruled.

**Topology:** Orientable noncompact.

**Curvature reference:** `K=-4*a*b/(1+4*a**2*x**2+4*b**2*y**2)**2`, `H=(a*(1+4*b**2*y**2)-b*(1+4*a**2*x**2))/(1+4*a**2*x**2+4*b**2*y**2)**(3/2)`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Existing Atlas v1 ID:** `saddle`.

**Capabilities:** standard expressions and plotting.

**Presets:** Equal coefficients {"b": 1.5}.

**Reference:** [MathCurve — Hyperbolic paraboloid](https://mathcurve.com/surfaces.gb/paraboloidhyperbolic/paraboloidhyperbolic.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

### One-sheet hyperboloid — `hyperboloid-one-sheet`

**Parameters:** `a=2` (positive), `b=1.5` (positive), `c=1` (positive).

**Parametric (canonical):**

$$x=a \cos{\left(u \right)} \cosh{\left(v \right)}\quad y=b \sin{\left(u \right)} \cosh{\left(v \right)}\quad z=c \sinh{\left(v \right)}$$

`x = a*cosh(v)*cos(u); y = b*cosh(v)*sin(u); z = c*sinh(v)`

Display chart: u: [0, 2*pi] (periodic), v: [-2, 2].

**Implicit:**

$$-1 - \frac{z^{2}}{c^{2}} + \frac{y^{2}}{b^{2}} + \frac{x^{2}}{a^{2}}=0$$

`x**2/a**2+y**2/b**2-z**2/c**2-1 = 0`

Plot bounds: [-4, 4, -4, 4, -4, 4]; relation: equivalent.

**Domain:** u cyclic, v real.

**Geometry:** Doubly ruled; K<0.

**Topology:** Orientable cylinder topology; no ends included.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — One-sheet hyperboloid](https://mathcurve.com/surfaces.gb/hyperboloid/hyperboloid1.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

### Paraboloid of revolution — `revolution-paraboloid`

**Parameters:** `a=1` (positive).

**Height (canonical):**

$$z=a \left(x^{2} + y^{2}\right)$$

`z = a*(x**2+y**2)`

Display chart: x: [-2, 2], y: [-2, 2].

**Implicit:**

$$- a \left(x^{2} + y^{2}\right) + z=0$$

`z-a*(x**2+y**2) = 0`

Plot bounds: [-4, 4, -4, 4, -4, 4]; relation: equivalent.

**Domain:** x,y real.

**Geometry:** Elliptic umbilic at origin.

**Topology:** Orientable noncompact.

**Curvature reference:** `K=4*a**2/(1+4*a**2*(x**2+y**2))**2`, `H=2*a*(1+2*a**2*(x**2+y**2))/(1+4*a**2*(x**2+y**2))**(3/2)`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Paraboloid of revolution](https://mathcurve.com/surfaces.gb/paraboloidrevolution/paraboloidrevolution.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

### Sphere — `sphere`

**Parameters:** `R=2` (positive).

**Parametric (canonical):**

$$x=R \cos{\left(u \right)} \cos{\left(v \right)}\quad y=R \sin{\left(u \right)} \cos{\left(v \right)}\quad z=R \sin{\left(v \right)}$$

`x = R*cos(v)*cos(u); y = R*cos(v)*sin(u); z = R*sin(v)`

Display chart: u: [0, 2*pi] (periodic), v: [-pi/2, pi/2].

**Implicit:**

$$- R^{2} + x^{2} + y^{2} + z^{2}=0$$

`x**2+y**2+z**2-R**2 = 0`

Plot bounds: [-4, 4, -4, 4, -4, 4]; relation: equivalent.

**Domain:** u modulo 2*pi, v in [-pi/2,pi/2]; poles are chart degeneracies.

**Geometry:** Outward parameter normal; constant curvature.

**Topology:** Closed orientable genus 0; weld all longitude samples at each pole.

**Curvature reference:** `K=1/R**2`, `H=-1/R`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Existing Atlas v1 ID:** `sphere`.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Sphere](https://mathcurve.com/surfaces.gb/sphere/sphere.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

### Triaxial ellipsoid — `ellipsoid`

**Parameters:** `a=2` (positive), `b=1.5` (positive), `c=1` (positive).

**Parametric (canonical):**

$$x=a \cos{\left(u \right)} \cos{\left(v \right)}\quad y=b \sin{\left(u \right)} \cos{\left(v \right)}\quad z=c \sin{\left(v \right)}$$

`x = a*cos(v)*cos(u); y = b*cos(v)*sin(u); z = c*sin(v)`

Display chart: u: [0, 2*pi] (periodic), v: [-pi/2, pi/2].

**Implicit:**

$$-1 + \frac{z^{2}}{c^{2}} + \frac{y^{2}}{b^{2}} + \frac{x^{2}}{a^{2}}=0$$

`x**2/a**2+y**2/b**2+z**2/c**2-1 = 0`

Plot bounds: [-4, 4, -4, 4, -4, 4]; relation: equivalent.

**Domain:** u cyclic; latitude endpoints collapse.

**Geometry:** Positive Gaussian curvature everywhere; pole charts degenerate.

**Topology:** Closed orientable genus 0.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Triaxial ellipsoid](https://mathcurve.com/surfaces.gb/ellipsoid/ellipsoid.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

### Two-sheet hyperboloid — `hyperboloid-two-sheet`

**Parameters:** `a=2` (positive), `b=1.5` (positive), `c=1` (positive), `s=1` (-1 or 1).

**Parametric (canonical):**

$$x=a \cos{\left(u \right)} \sinh{\left(v \right)}\quad y=b \sin{\left(u \right)} \sinh{\left(v \right)}\quad z=c s \cosh{\left(v \right)}$$

`x = a*sinh(v)*cos(u); y = b*sinh(v)*sin(u); z = s*c*cosh(v)`

Display chart: u: [0, 2*pi] (periodic), v: [0, 2].

**Implicit:**

$$-1 + \frac{z^{2}}{c^{2}} - \frac{y^{2}}{b^{2}} - \frac{x^{2}}{a^{2}}=0$$

`z**2/c**2-x**2/a**2-y**2/b**2-1 = 0`

Plot bounds: [-4, 4, -4, 4, -4, 4]; relation: both_branches.

**Domain:** v>=0; s selects sheet; v=0 chart collapse.

**Geometry:** Positive Gaussian curvature on both sheets.

**Topology:** Two disjoint orientable components.

**Capabilities:** standard expressions and plotting.

**Presets:** Lower sheet {"s": -1}.

**Reference:** [MathCurve — Two-sheet hyperboloid](https://mathcurve.com/surfaces.gb/hyperboloid/hyperboloid2.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

## Revolution

### Gabriel horn — `gabriel-horn`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=\frac{a \cos{\left(u \right)}}{v}\quad y=\frac{a \sin{\left(u \right)}}{v}\quad z=a v$$

`x = a*cos(u)/v; y = a*sin(u)/v; z = a*v`

Display chart: u: [0, 2*pi] (periodic), v: [1, 8].

**Implicit:**

$$- a^{4} + z^{2} \left(x^{2} + y^{2}\right)=0$$

`(x**2+y**2)*z**2-a**4 = 0`

Plot bounds: [-4, 4, -4, 4, -4, 4]; relation: algebraic_consequence.

**constraints:** `["z>=a"]`

**Domain:** v>=1, u cyclic; finite display cap at v=8.

**Geometry:** Infinite analytic lateral area; finite enclosed volume with base disk.

**Topology:** Open-ended orientable surface; base not included.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Gabriel horn](https://mathcurve.com/surfaces.gb/trompette/gabriel.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

### Horn torus — `horn-torus`

**Parameters:** `r=1` (positive).

**Parametric (canonical):**

$$x=r \left(\cos{\left(v \right)} + 1\right) \cos{\left(u \right)}\quad y=r \left(\cos{\left(v \right)} + 1\right) \sin{\left(u \right)}\quad z=r \sin{\left(v \right)}$$

`x = r*(1+cos(v))*cos(u); y = r*(1+cos(v))*sin(u); z = r*sin(v)`

Display chart: u: [0, 2*pi] (periodic), v: [0, 2*pi] (periodic).

**Implicit:**

$$- 4 r^{2} \left(x^{2} + y^{2}\right) + \left(x^{2} + y^{2} + z^{2}\right)^{2}=0$$

`(x**2+y**2+z**2)**2-4*r**2*(x**2+y**2) = 0`

Plot bounds: [-4, 4, -4, 4, -4, 4]; relation: equivalent.

**Domain:** Both angles periodic; v=pi collapses to origin.

**Geometry:** Pinched critical R=r limit; do not treat as regular manifold globally.

**Topology:** Singular surface; seam and pinch distinct.

**Curvature reference:** `K=cos(v)/(r**2*(1+cos(v)))`, `H=-(1+2*cos(v))/(2*r*(1+cos(v)))`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Horn torus](https://mathcurve.com/surfaces.gb/tore/tore.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

### Lemon (inner spindle torus patch) — `lemon-spindle-inner`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(2 \cos{\left(u \right)} - 1\right) \cos{\left(v \right)}\quad y=a \left(2 \cos{\left(u \right)} - 1\right) \sin{\left(v \right)}\quad z=2 a \sin{\left(u \right)}$$

`x = a*(2*cos(u)-1)*cos(v); y = a*(2*cos(u)-1)*sin(v); z = 2*a*sin(u)`

Display chart: u: [-pi/3+.02, pi/3-.02], v: [0, 2*pi] (periodic).

**Domain:** Circle of radius 2a offset by a; regular open chart excludes both conical tips.

**Geometry:** Revolving the shorter circular arc about its chord yields a lemon surface.

**Topology:** Completed surface is sphere-like with two nonsmooth tips; no pole welding.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Lemon (inner spindle torus patch)](https://fr.wikipedia.org/wiki/Citron_(g%C3%A9om%C3%A9trie)).

Independent normalized definition of a named curve/surface or explicit subfamily.

**Additional formula references:** [1](https://mathworld.wolfram.com/LemonSurface.html).

---

### Neiloid of revolution — `neiloid-revolution`

**Parameters:** `a=1` (positive), `b=1` (positive).

**Parametric (canonical):**

$$x=a v^{3} \cos{\left(u \right)}\quad y=a v^{3} \sin{\left(u \right)}\quad z=b v^{2}$$

`x = a*v**3*cos(u); y = a*v**3*sin(u); z = b*v**2`

Display chart: u: [0, 2*pi] (periodic), v: (0, 2].

**Domain:** v>0; apex excluded; meridian is semicubical.

**Geometry:** Radius proportional to axial height to the 3/2 power.

**Topology:** Local chart; global topology not asserted.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Neiloid of revolution](https://mathcurve.com/surfaces.gb/neiloide/neiloide.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Ring torus — `torus`

**Parameters:** `R=1.6` (R>r>0), `r=0.68` (0<r<R).

**Parametric (canonical):**

$$x=\left(R + r \cos{\left(v \right)}\right) \cos{\left(u \right)}\quad y=\left(R + r \cos{\left(v \right)}\right) \sin{\left(u \right)}\quad z=r \sin{\left(v \right)}$$

`x = (R+r*cos(v))*cos(u); y = (R+r*cos(v))*sin(u); z = r*sin(v)`

Display chart: u: [0, 2*pi] (periodic), v: [0, 2*pi] (periodic).

**Implicit:**

$$- 4 R^{2} \left(x^{2} + y^{2}\right) + \left(R^{2} - r^{2} + x^{2} + y^{2} + z^{2}\right)^{2}=0$$

`(x**2+y**2+z**2+R**2-r**2)**2-4*R**2*(x**2+y**2) = 0`

Plot bounds: [-4, 4, -4, 4, -4, 4]; relation: equivalent.

**Domain:** Both parameters periodic; ring R>r.

**Geometry:** K positive outside, negative inside, zero at v=pi/2,3pi/2.

**Topology:** Closed orientable genus 1.

**Curvature reference:** `K=cos(v)/(r*(R+r*cos(v)))`, `H=-(R+2*r*cos(v))/(2*r*(R+r*cos(v)))`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Existing Atlas v1 ID:** `torus`.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Ring torus](https://mathcurve.com/surfaces.gb/tore/tore.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

### Second tractroid — `second-tractroid`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(v - \tanh{\left(v \right)}\right) \cos{\left(u \right)}\quad y=a \left(v - \tanh{\left(v \right)}\right) \sin{\left(u \right)}\quad z=\frac{a}{\cosh{\left(v \right)}}$$

`x = a*(v-tanh(v))*cos(u); y = a*(v-tanh(v))*sin(u); z = a/cosh(v)`

Display chart: u: [0, 2*pi] (periodic), v: [0.15, 4].

**Domain:** Rotate the positive-x tractrix branch about its perpendicular symmetry axis; exclude the limiting apex and unbounded tail.

**Geometry:** Radial coordinate grows while height decreases. Distinct from rotation about the tractrix asymptote.

**Topology:** Local chart; global topology not asserted.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Second tractroid](https://mathcurve.com/surfaces.gb/tractroide/tractroid.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Sinusoidal surface of revolution — `sinusoid-revolution`

**Parameters:** `R=2` (R>r>0), `r=0.5` (0<r<R).

**Parametric (canonical):**

$$x=\left(R + r \cos{\left(v \right)}\right) \cos{\left(u \right)}\quad y=\left(R + r \cos{\left(v \right)}\right) \sin{\left(u \right)}\quad z=v$$

`x = (R+r*cos(v))*cos(u); y = (R+r*cos(v))*sin(u); z = v`

Display chart: u: [0, 2*pi] (periodic), v: [-2*pi, 2*pi].

**Domain:** Positive radius R+r cos(v); axial interval finite.

**Geometry:** Periodic radius along the axis.

**Topology:** Local chart; global topology not asserted.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Sinusoidal surface of revolution](https://mathcurve.com/surfaces.gb/revolution/revolsin.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Solid of maximal attraction (dipole boundary patch) — `maximal-attraction-dipole`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \cos^{\frac{3}{2}}{\left(u \right)}\quad y=a \sin{\left(u \right)} \sqrt{\cos{\left(u \right)}} \cos{\left(v \right)}\quad z=a \sin{\left(u \right)} \sin{\left(v \right)} \sqrt{\cos{\left(u \right)}}$$

`x = a*cos(u)**(3/2); y = a*sqrt(cos(u))*sin(u)*cos(v); z = a*sqrt(cos(u))*sin(u)*sin(v)`

Display chart: u: [0.05, pi/2-.05], v: [0, 2*pi] (periodic).

**Domain:** Regular portion of the dipole meridian; axis points and origin excluded.

**Geometry:** Boundary r²=a² cos(u) is a level set of the axial Newtonian attraction density cos(u)/r²; rotation gives the stated boundary.

**Topology:** Local chart; global topology not asserted.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Solid of maximal attraction (dipole boundary patch)](https://mathcurve.com/surfaces.gb/attraction/attraction.shtml).

Independently derived dipole meridian with positive axial direction.

---

### Spindle torus — `spindle-torus`

**Parameters:** `R=0.6` (0<R<r), `r=1` (r>R>0).

**Parametric (canonical):**

$$x=\left(R + r \cos{\left(v \right)}\right) \cos{\left(u \right)}\quad y=\left(R + r \cos{\left(v \right)}\right) \sin{\left(u \right)}\quad z=r \sin{\left(v \right)}$$

`x = (R+r*cos(v))*cos(u); y = (R+r*cos(v))*sin(u); z = r*sin(v)`

Display chart: u: [0, 2*pi] (periodic), v: [0, 2*pi] (periodic).

**Implicit:**

$$- 4 R^{2} \left(x^{2} + y^{2}\right) + \left(R^{2} - r^{2} + x^{2} + y^{2} + z^{2}\right)^{2}=0$$

`(x**2+y**2+z**2+R**2-r**2)**2-4*R**2*(x**2+y**2) = 0`

Plot bounds: [-4, 4, -4, 4, -4, 4]; relation: algebraic_consequence.

**Domain:** R<r; singular chart circles when R+r*cos(v)=0.

**Geometry:** Signed radial coordinate; do not assume embedded ring topology.

**Topology:** Singular immersed image; orientation requires chart handling.

**Capabilities:** signed-radius, singularity-masks.

**Presets:** default.

**Reference:** [MathCurve — Spindle torus](https://mathcurve.com/surfaces.gb/tore/tore.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

### Tannery pear (regular meridian patch) — `tannery-pear`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \sin{\left(u \right)} \cos{\left(v \right)}\quad y=a \sin{\left(u \right)} \sin{\left(v \right)}\quad z=4 \sqrt{2} a \sin{\left(\frac{u}{2} \right)}$$

`x = a*sin(u)*cos(v); y = a*sin(u)*sin(v); z = 4*sqrt(2)*a*sin(u/2)`

Display chart: u: [0.06, pi-0.06], v: [0, 2*pi] (periodic).

**Domain:** Regular patch excluding the cone point u=0 and spherical coordinate pole u=pi.

**Geometry:** The metric is a²(2+cos u)² du²+a²sin²u dv²; no geodesic-closure verification is implied.

**Topology:** Local chart; global topology not asserted.

**Curvature reference:** `K=2/(a**2*(2+cos(u))**3)`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Tannery pear (regular meridian patch)](https://mathcurve.com/surfaces.gb/tannery/tannery.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

**Additional formula references:** [1](https://orbifolds.com/Publications/Publication%20PDFs/oninfinitely.pdf).

---

### Tower with constant pressure (exponential radius) — `constant-pressure-tower`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a e^{- u} \cos{\left(v \right)}\quad y=a e^{- u} \sin{\left(v \right)}\quad z=a u$$

`x = a*exp(-u)*cos(v); y = a*exp(-u)*sin(v); z = a*u`

Display chart: u: [-1, 3], v: [0, 2*pi] (periodic).

**Domain:** Finite height range; positive exponential radius.

**Geometry:** Revolution of a logarithmic meridian about its asymptote. Cross-sectional area decays exponentially with height.

**Topology:** Local chart; global topology not asserted.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Tower with constant pressure (exponential radius)](https://mathcurve.com/surfaces.gb/tour%20a%20pression%20constante/pressionconstante.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

## Ruled

### Catalan ruled surface (sinusoidal example) — `catalan-ruled`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a v\quad y=a \left(v \cos{\left(u \right)} + \sin{\left(u \right)}\right)\quad z=a u$$

`x = a*v; y = a*(sin(u)+v*cos(u)); z = a*u`

Display chart: u: [-pi, pi], v: [-2, 2].

**Domain:** Generators are parallel to the xy-plane; u identifies a horizontal plane.

**Geometry:** A ruled Catalan surface, not Catalan’s minimal surface.

**Topology:** Local chart; global topology not asserted.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Catalan ruled surface (sinusoidal example)](https://mathcurve.com/surfaces.gb/catalan/catalan.shtml).

Specific independently derived example of the referenced surface family; not a general operator.

---

### Cayley ruled cubic (affine graph) — `cayley-ruled-cubic`

**Parameters:** `a=1` (positive).

**Height (canonical):**

$$z=a x^{3} + x y$$

`z = x*y+a*x**3`

Display chart: x: [-2, 2], y: [-2, 2].

**Implicit:**

$$- a x^{3} - x y + z=0$$

`z-x*y-a*x**3 = 0`

Plot bounds: [-4, 4, -4, 4, -4, 4]; relation: equivalent.

**Domain:** x,y real; lines in y for fixed x.

**Geometry:** Hessian determinant -1; ruled, K<0.

**Topology:** Orientable graph.

**Curvature reference:** `K=-1/(1+(y+3*a*x**2)**2+x**2)**2`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Cayley ruled cubic (affine graph)](https://mathcurve.com/surfaces.gb/cubic/cubique_reglee.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

### Conocuneus (regular circular-directrix patch) — `conocuneus`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a u\quad y=a u \cos{\left(v \right)}\quad z=a \sin{\left(v \right)}$$

`x = a*u; y = a*u*cos(v); z = a*sin(v)`

Display chart: u: [0.15, 2], v: [0, 2*pi] (periodic).

**Implicit:**

$$- a^{2} y^{2} + x^{2} \left(a^{2} - z^{2}\right)=0$$

`x**2*(a**2-z**2)-a**2*y**2 = 0`

Plot bounds: [-5, 5, -5, 5, -5, 5]; relation: algebraic_consequence.

**Domain:** Positive radial chart; at u=0 the directrix collapses onto the z-axis and is excluded.

**Geometry:** Conoid joining the z-axis to the circle in x=a, with horizontal generators.

**Topology:** Local chart; global topology not asserted.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Conocuneus (regular circular-directrix patch)](https://mathcurve.com/surfaces.gb/coinconic/coinconic.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Constant-slope surface (elliptic embankment) — `constant-slope-ellipse`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=2 a \cos{\left(u \right)} + \frac{v \cos{\left(u \right)}}{\sqrt{8 \sin^{2}{\left(u \right)} + 2 \cos^{2}{\left(u \right)}}}\quad y=a \sin{\left(u \right)} + \frac{2 v \sin{\left(u \right)}}{\sqrt{8 \sin^{2}{\left(u \right)} + 2 \cos^{2}{\left(u \right)}}}\quad z=\frac{\sqrt{2} v}{2}$$

`x = 2*a*cos(u)+v*cos(u)/sqrt(2*(cos(u)**2+4*sin(u)**2)); y = a*sin(u)+2*v*sin(u)/sqrt(2*(cos(u)**2+4*sin(u)**2)); z = v/sqrt(2)`

Display chart: u: [0, 2*pi] (periodic), v: [0, 2*a].

**Domain:** Outward normals to a planar ellipse, with straight generators at 45° to the horizontal.

**Geometry:** Regular outward patch, constant slope and developable K=0.

**Topology:** Local chart; global topology not asserted.

**Curvature reference:** `K=0`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Constant-slope surface (elliptic embankment)](https://mathcurve.com/surfaces.gb/talus/talus.shtml).

Specific independently derived example of the referenced surface family; not a general operator.

---

### Fixed axoid (composed rotations) — `axoid-rotation-cone`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=- a v \sin{\left(u \right)}\quad y=a v \cos{\left(u \right)}\quad z=a v$$

`x = -a*v*sin(u); y = a*v*cos(u); z = a*v`

Display chart: u: [0, 2*pi] (periodic), v: [0.1, 2].

**Domain:** Positive regular chart of instantaneous axes, with cone apex excluded.

**Geometry:** For Rz(u)Ry(u), the spatial angular velocity is (−sin u,cos u,1); the instantaneous rotation axes pass through the origin.

**Topology:** Local chart; global topology not asserted.

**Curvature reference:** `K=0`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Fixed axoid (composed rotations)](https://mathcurve.com/surfaces.gb/axoid/axoid.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Gaudí sinusoidal conoid — `gaudi-sinusoidal-conoid`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a u\quad y=a v\quad z=a v \sin{\left(u \right)}$$

`x = a*u; y = a*v; z = a*v*sin(u)`

Display chart: u: [-pi, pi], v: [-1, 1].

**Height:**

$$z=y \sin{\left(\frac{x}{a} \right)}$$

`z = y*sin(x/a)`

Display chart: x: [-pi*a, pi*a], y: [-a, a].

**Domain:** Local rectangular roof chart; axis is the x-axis.

**Geometry:** Straight transverse rulings between a horizontal axis and a sinusoidal directrix.

**Topology:** Local chart; global topology not asserted.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Gaudí sinusoidal conoid](https://mathcurve.com/surfaces.gb/gaudi/gaudi.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Guimard-related sinusoidal ruled roof — `guimard-related-roof`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a v \cos{\left(u \right)}\quad y=a v \sin{\left(u \right)}\quad z=a \left(v \sin{\left(2 u \right)} + \left(1 - v\right) \sin{\left(u \right)}\right)$$

`x = a*v*cos(u); y = a*v*sin(u); z = a*((1-v)*sin(u)+v*sin(2*u))`

Display chart: u: [0, 2*pi] (periodic), v: [0.12, 1].

**Domain:** Positive radial parameter avoids the axis degeneracy.

**Geometry:** Independent example of straight rulings from a sinusoidally moving axial point to a two-arch cylindrical sinusoid.

**Topology:** Local chart; global topology not asserted.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Guimard-related sinusoidal ruled roof](https://mathcurve.com/surfaces.gb/guimard/guimard.shtml).

Related construction example, not a transcription of the historical roof formula.

---

### Milk carton (ruled regular band) — `milk-carton`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(u + 1\right) \cos{\left(v \right)}\quad y=a \left(1 - u\right) \sin{\left(v \right)}\quad z=a u$$

`x = a*(1+u)*cos(v); y = a*(1-u)*sin(v); z = a*u`

Display chart: u: [-0.95, 0.95], v: [0, 2*pi] (periodic).

**Implicit:**

$$x^{2} \left(a - z\right)^{2} + y^{2} \left(a + z\right)^{2} - \left(a^{2} - z^{2}\right)^{2}=0$$

`(a-z)**2*x**2+(a+z)**2*y**2-(a**2-z**2)**2 = 0`

Plot bounds: [-5, 5, -5, 5, -5, 5]; relation: algebraic_consequence.

**Domain:** Restricted to -a<z<a; endpoint line segments and pinch geometry are excluded.

**Geometry:** Straight generators through perpendicular skew lines z=±a and the midplane circle; horizontal sections are ellipses.

**Topology:** Local chart; global topology not asserted.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Milk carton (ruled regular band)](https://mathcurve.com/surfaces.gb/berlingot/berlingot.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Normal surface along a helicoid helix — `normal-surface-helicoid`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \cos{\left(u \right)} + \frac{\sqrt{2} v \sin{\left(u \right)}}{2}\quad y=a \sin{\left(u \right)} - \frac{\sqrt{2} v \cos{\left(u \right)}}{2}\quad z=a u + \frac{\sqrt{2} v}{2}$$

`x = a*cos(u)+v*sin(u)/sqrt(2); y = a*sin(u)-v*cos(u)/sqrt(2); z = a*u+v/sqrt(2)`

Display chart: u: [-2*pi, 2*pi], v: [-a, a].

**Domain:** Helicoid radius a, pitch parameter a; v is signed displacement along its unit normal.

**Geometry:** Ruled by the normals of the helicoid along its fixed-radius helix; not a general normal-surface constructor.

**Topology:** Local chart; global topology not asserted.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Normal surface along a helicoid helix](https://mathcurve.com/surfaces.gb/normalie/normalie.shtml).

Specific independently derived example of the referenced surface family; not a general operator.

---

### Oloid (regular supporting-ruling patch) — `oloid-support-patch`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(v \left(1 + \frac{\cos{\left(u \right)}}{1 - \cos{\left(u \right)}}\right) + \left(1 - v\right) \cos{\left(u \right)}\right)\quad y=a \left(1 - v\right) \sin{\left(u \right)}\quad z=a v \sqrt{1 - \frac{\cos^{2}{\left(u \right)}}{\left(1 - \cos{\left(u \right)}\right)^{2}}}$$

`x = a*((1-v)*cos(u)+v*(1+cos(u)/(1-cos(u)))); y = a*(1-v)*sin(u); z = a*v*sqrt(1-(cos(u)/(1-cos(u)))**2)`

Display chart: u: [pi/2+0.1, pi-0.1], v: [0.04, 0.96].

**Domain:** One interior developable patch; two equal circles in perpendicular planes, each through the other center. Boundary circles and endpoints excluded.

**Geometry:** Each ruling joins a common supporting tangent-plane pair on the defining circles. No complete hull or seam claim.

**Topology:** Local chart; global topology not asserted.

**Curvature reference:** `K=0`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Oloid (regular supporting-ruling patch)](https://mathcurve.com/surfaces.gb/orthobicycle/orthobicycle.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Parabolic conoid (ruled example) — `parabolic-conoid`

**Parameters:** `a=1` (positive).

**Height (canonical):**

$$z=a x y^{2}$$

`z = a*x*y**2`

Display chart: x: [-2, 2], y: [-2, 2].

**Domain:** Height graph, straight generators for fixed y.

**Geometry:** Ruled conoid, directrix in the plane x=1; regular chart.

**Topology:** Local chart; global topology not asserted.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Parabolic conoid (ruled example)](https://mathcurve.com/surfaces.gb/conoide_parabolique/conoide_parabolique.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Plücker conoid — `plucker-conoid`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=u \cos{\left(v \right)}\quad y=u \sin{\left(v \right)}\quad z=a \sin{\left(2 v \right)}$$

`x = u*cos(v); y = u*sin(v); z = a*sin(2*v)`

Display chart: u: [-2, 2], v: [0, 2*pi] (periodic).

**Implicit:**

$$- 2 a x y + z \left(x^{2} + y^{2}\right)=0$$

`(x**2+y**2)*z-2*a*x*y = 0`

Plot bounds: [-4, 4, -4, 4, -4, 4]; relation: algebraic_consequence.

**constraints:** `["abs(z)<=a"]`

**Domain:** u real, v angle; signed radial rulings.

**Geometry:** Implicit axis is extra outside selected z bounds; intersecting rulings and rank degeneracies possible.

**Topology:** Singular ruled image.

**Capabilities:** rank-masks, implicit-domain-filter.

**Presets:** default.

**Reference:** [MathCurve — Plücker conoid](https://mathcurve.com/surfaces.gb/plucker/plucker.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

### Polar developable of a circular helix — `polar-developable-helix`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=- a \cos{\left(u \right)} + \frac{\sqrt{2} v \sin{\left(u \right)}}{2}\quad y=- a \sin{\left(u \right)} - \frac{\sqrt{2} v \cos{\left(u \right)}}{2}\quad z=a u + \frac{\sqrt{2} v}{2}$$

`x = -a*cos(u)+v*sin(u)/sqrt(2); y = -a*sin(u)-v*cos(u)/sqrt(2); z = a*u+v/sqrt(2)`

Display chart: u: [-2*pi, 2*pi], v: [a/5, 2*a].

**Domain:** Helix radius and pitch parameter both a. Positive rulings exclude the cuspidal edge.

**Geometry:** Lines through curvature centers in binormal directions; regular developable chart.

**Topology:** Local chart; global topology not asserted.

**Curvature reference:** `K=0`; parameter-cross: X_u cross X_v, or upward for height graphs; regular points of canonical representation.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Polar developable of a circular helix](https://mathcurve.com/surfaces.gb/polaire/surface%20polaire.shtml).

Specific independently derived example of the referenced construction or family; not a general operator.

---

### Rotoid (circular spine, one full twist) — `rotoid-full-twist`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=\left(3 a + v \cos{\left(u \right)}\right) \cos{\left(u \right)}\quad y=\left(3 a + v \cos{\left(u \right)}\right) \sin{\left(u \right)}\quad z=v \sin{\left(u \right)}$$

`x = (3*a+v*cos(u))*cos(u); y = (3*a+v*cos(u))*sin(u); z = v*sin(u)`

Display chart: u: [0, 2*pi] (periodic), v: [-a, a].

**Domain:** One full rotation of a normal-plane line about the tangent to a circle of radius 3a. Periodic open chart.

**Geometry:** Ordinary full-turn seam, not a Möbius half-twist; general rotoid construction remains separate.

**Topology:** Local chart; global topology not asserted.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Rotoid (circular spine, one full twist)](https://mathcurve.com/surfaces.gb/rotoide/rotoide.shtml).

Specific independently derived example of the referenced construction or family; not a general operator.

---

### Sinusoidal cone (harmonic directrix) — `sinusoidal-cone`

**Parameters:** `a=0.7` (positive), `n=3` (integer >= 1).

**Parametric (canonical):**

$$x=u \cos{\left(v \right)}\quad y=u \sin{\left(v \right)}\quad z=a u \sin{\left(n v \right)}$$

`x = u*cos(v); y = u*sin(v); z = a*u*sin(n*v)`

Display chart: u: [0.05, 3], v: [0, 2*pi] (periodic).

**Domain:** Radial u>0, integer n, apex excluded.

**Geometry:** Straight lines from origin through a harmonic directrix.

**Topology:** Local chart; global topology not asserted.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Sinusoidal cone (harmonic directrix)](https://mathcurve.com/surfaces.gb/conesinusoidal/conesinusoidal.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Zindler conoid (tangent-wave sector) — `zindler-conoid-sector`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a u \cos{\left(v \right)}\quad y=a u \sin{\left(v \right)}\quad z=a \tan{\left(2 v \right)}$$

`x = a*u*cos(v); y = a*u*sin(v); z = a*tan(2*v)`

Display chart: u: [0.1, 2], v: [-pi/4+0.06, pi/4-0.06].

**Implicit:**

$$- 2 a x y + z \left(x^{2} - y^{2}\right)=0$$

`z*(x**2-y**2)-2*a*x*y = 0`

Plot bounds: [-4, 4, -4, 4, -4, 4]; relation: algebraic_consequence.

**Domain:** One sector of the tangent wave z=a tan(2v), with positive radius and excluded asymptotes.

**Geometry:** Right conoid with horizontal generators. The full cubic includes the double axis; the visible chart is only one sector.

**Topology:** Local chart; global topology not asserted.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Zindler conoid (tangent-wave sector)](https://mathcurve.com/surfaces.gb/zindler/zindler.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

## Screw

### Circled helicoid (screw-swept circle) — `circled-helicoid`

**Parameters:** `R=2` (positive), `r=0.5` (positive), `b=0.4` (nonzero).

**Parametric (canonical):**

$$x=\left(R + r \cos{\left(v \right)}\right) \cos{\left(u \right)}\quad y=\left(R + r \cos{\left(v \right)}\right) \sin{\left(u \right)}\quad z=b u + r \sin{\left(v \right)}$$

`x = (R+r*cos(v))*cos(u); y = (R+r*cos(v))*sin(u); z = b*u+r*sin(v)`

Display chart: u: [-2*pi, 2*pi], v: [0, 2*pi] (periodic).

**Domain:** A circle in a meridian plane undergoes screw motion.

**Geometry:** Screw-swept circle; may self-intersect for some pitches.

**Topology:** Local chart; global topology not asserted.

**Capabilities:** immersion-aware-mesh.

**Presets:** default.

**Reference:** [MathCurve — Circled helicoid (screw-swept circle)](https://mathcurve.com/surfaces.gb/helicoidcercle/helicoidcercle.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Helico-conical surface (example) — `helico-conical-example`

**Parameters:** `a=1` (positive), `b=0.4` (nonzero).

**Parametric (canonical):**

$$x=u \cos{\left(v \right)}\quad y=u \sin{\left(v \right)}\quad z=a u + b v$$

`x = u*cos(v); y = u*sin(v); z = a*u+b*v`

Display chart: u: [0.2, 2], v: [-2*pi, 2*pi].

**Domain:** Positive radial coordinate, bounded angular sweep.

**Geometry:** Conical radial slope with screw displacement.

**Topology:** Local chart; global topology not asserted.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Helico-conical surface (example)](https://mathcurve.com/surfaces.gb/helicoconique/helicoconique.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

## Singular-Algebraic

### Barth sextic (affine chart) — `barth-sextic`

**Parameters:** none.

**Implicit (canonical):**

$$\left(- x^{2} + z^{2} \left(\frac{1}{2} + \frac{\sqrt{5}}{2}\right)^{2}\right) \left(4 x^{2} \left(\frac{1}{2} + \frac{\sqrt{5}}{2}\right)^{2} - 4 y^{2}\right) \left(y^{2} \left(\frac{1}{2} + \frac{\sqrt{5}}{2}\right)^{2} - z^{2}\right) - \left(2 + \sqrt{5}\right) \left(x^{2} + y^{2} + z^{2} - 1\right)^{2}=0$$

`4*(((1+sqrt(5))/2)**2*x**2-y**2)*(((1+sqrt(5))/2)**2*y**2-z**2)*(((1+sqrt(5))/2)**2*z**2-x**2)-(2+sqrt(5))*(x**2+y**2+z**2-1)**2 = 0`

Plot bounds: [-2, 2, -2, 2, -2, 2]; relation: equivalent.

**Domain:** Affine chart w=1 of projective sextic.

**Geometry:** High-degree nodal surface; full singularity count not verified in this seed.

**Topology:** Affine algebraic surface.

**Capabilities:** implicit-contouring, high-degree-root-classification.

**Presets:** default.

**Reference:** [MathCurve — Barth sextic (affine chart)](https://mathcurve.com/surfaces.gb/barth/barth.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

### Cayley nodal cubic — `cayley-nodal-cubic`

**Parameters:** none.

**Implicit (canonical):**

$$x^{2} + 2 x y z + y^{2} + z^{2} - 1=0$$

`x**2+y**2+z**2+2*x*y*z-1 = 0`

Plot bounds: [-2, 2, -2, 2, -2, 2]; relation: equivalent.

**Domain:** Affine nodal normal form.

**Geometry:** Four ordinary real nodes at sign triples with xyz=-1.

**Topology:** Noncompact affine algebraic surface.

**Capabilities:** implicit-contouring, singularity-masks.

**Presets:** default.

**Reference:** [MathCurve — Cayley nodal cubic](https://mathcurve.com/surfaces.gb/cayley/cayley.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

### Roman / Steiner surface — `roman-surface`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \sin{\left(u \right)} \sin{\left(v \right)} \cos{\left(v \right)}\quad y=a \sin{\left(v \right)} \cos{\left(u \right)} \cos{\left(v \right)}\quad z=a \sin{\left(u \right)} \sin^{2}{\left(v \right)} \cos{\left(u \right)}$$

`x = a*sin(u)*sin(v)*cos(v); y = a*cos(u)*sin(v)*cos(v); z = a*sin(u)*cos(u)*sin(v)**2`

Display chart: u: [0, 2*pi] (periodic), v: [0, pi].

**Implicit:**

$$- a x y z + x^{2} y^{2} + x^{2} z^{2} + y^{2} z^{2}=0$$

`x**2*y**2+y**2*z**2+z**2*x**2-a*x*y*z = 0`

Plot bounds: [-4, 4, -4, 4, -4, 4]; relation: algebraic_consequence.

**Domain:** Map the unit sphere by pairwise coordinate products; antipodal parameters identified.

**Geometry:** Self-intersections and singularities; algebraic locus can exceed parameterized image.

**Topology:** Projective-plane image, not globally embedded.

**Capabilities:** singularity-masks, projective-identification.

**Presets:** default.

**Reference:** [MathCurve — Roman / Steiner surface](https://mathcurve.com/surfaces.gb/romaine/romaine.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

### Whitney umbrella — `whitney-umbrella`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a u v\quad y=a u\quad z=a v^{2}$$

`x = a*u*v; y = a*u; z = a*v**2`

Display chart: u: [-2, 2], v: [-2, 2].

**Implicit:**

$$a x^{2} - y^{2} z=0$$

`a*x**2-y**2*z = 0`

Plot bounds: [-4, 4, -4, 4, -4, 4]; relation: algebraic_consequence.

**constraints:** `["z>=0"]`

**Domain:** u,v real; polynomial includes additional points on negative z-axis.

**Geometry:** Pinch at origin; doubled image along positive z-axis.

**Topology:** Singular image, do not treat as regular mesh globally.

**Capabilities:** rank-masks, implicit-domain-filter.

**Presets:** default.

**Reference:** [MathCurve — Whitney umbrella](https://mathcurve.com/surfaces.gb/whitney/whitney.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

## Topological

### Klein bottle (figure-eight immersion) — `klein-bottle`

**Parameters:** `R=3` (R>2).

**Parametric (canonical):**

$$x=\left(R - \sin{\left(\frac{u}{2} \right)} \sin{\left(2 v \right)} + \sin{\left(v \right)} \cos{\left(\frac{u}{2} \right)}\right) \cos{\left(u \right)}\quad y=\left(R - \sin{\left(\frac{u}{2} \right)} \sin{\left(2 v \right)} + \sin{\left(v \right)} \cos{\left(\frac{u}{2} \right)}\right) \sin{\left(u \right)}\quad z=\sin{\left(\frac{u}{2} \right)} \sin{\left(v \right)} + \sin{\left(2 v \right)} \cos{\left(\frac{u}{2} \right)}$$

`x = (R+cos(u/2)*sin(v)-sin(u/2)*sin(2*v))*cos(u); y = (R+cos(u/2)*sin(v)-sin(u/2)*sin(2*v))*sin(u); z = sin(u/2)*sin(v)+cos(u/2)*sin(2*v)`

Display chart: u: [0, 2*pi], v: [0, 2*pi] (periodic).

**seams:** `[{"identify": "u=2*pi with u=0", "map": "v -> -v modulo 2*pi", "orientation": "reversing"}]`

**Domain:** u,v angle charts; twisted u seam.

**Geometry:** Immersed Klein bottle; intersection is not a mesh weld.

**Topology:** Closed nonorientable abstract surface; image self-intersects.

**Capabilities:** twisted-seam, immersion-aware-mesh.

**Presets:** default.

**Reference:** [MathCurve — Klein bottle (figure-eight immersion)](https://mathcurve.com/surfaces.gb/klein/klein.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

### Möbius strip — `mobius-strip`

**Parameters:** `R=2` (R>w>0), `w=0.65` (0<w<R).

**Parametric (canonical):**

$$x=\left(R + v \cos{\left(\frac{u}{2} \right)}\right) \cos{\left(u \right)}\quad y=\left(R + v \cos{\left(\frac{u}{2} \right)}\right) \sin{\left(u \right)}\quad z=v \sin{\left(\frac{u}{2} \right)}$$

`x = (R+v*cos(u/2))*cos(u); y = (R+v*cos(u/2))*sin(u); z = v*sin(u/2)`

Display chart: u: [0, 2*pi], v: [-w, w].

**seams:** `[{"identify": "u=2*pi with u=0", "map": "v -> -v", "orientation": "reversing"}]`

**Domain:** u range [0,2*pi], v in [-w,w], twisted seam.

**Geometry:** No continuous global oriented normal; use local patches.

**Topology:** Nonorientable; one boundary component.

**Capabilities:** twisted-seam, local-orientation.

**Presets:** default.

**Reference:** [MathCurve — Möbius strip](https://mathcurve.com/surfaces.gb/mobius/mobius.shtml).

Independent normalized definition of a named surface or explicit subfamily.

---

## Torus-Family

### Clifford torus (stereographic image) — `clifford-stereographic`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(\cos{\left(v \right)} + \sqrt{2}\right) \cos{\left(u \right)}\quad y=a \left(\cos{\left(v \right)} + \sqrt{2}\right) \sin{\left(u \right)}\quad z=a \sin{\left(v \right)}$$

`x = a*(sqrt(2)+cos(v))*cos(u); y = a*(sqrt(2)+cos(v))*sin(u); z = a*sin(v)`

Display chart: u: [0, 2*pi] (periodic), v: [0, 2*pi] (periodic).

**Domain:** Euclidean stereographic image of the equal-radius Clifford torus in S³, up to scale.

**Geometry:** Ring torus with major/minor radii ratio sqrt(2).

**Topology:** Torus in the Euclidean image; not the ambient metric of S³.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Clifford torus (stereographic image)](https://mathcurve.com/surfaces.gb/clifford/clifford.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---
