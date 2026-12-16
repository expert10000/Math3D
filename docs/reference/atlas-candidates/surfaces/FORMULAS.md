# Math3D Surface Atlas — 67 mathematical definitions

Independent normalized formulas; linked pages are family references, not source equation image transcriptions. Offline smoke tests are distinct from native editor acceptance and scientific qualification.

## Algebraic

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

---

## Construction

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

---

## Ruled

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

---
