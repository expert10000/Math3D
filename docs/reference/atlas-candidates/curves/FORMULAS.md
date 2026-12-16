# Math3D Curve Atlas — 149 mathematical definitions

Independent normalized formulas; linked pages are family references, not source equation image transcriptions. Offline smoke tests are distinct from native editor acceptance and scientific qualification.

## Algebraic

### Alain (Juhel) quartic, bounded lobes — `alain-juhel-quartic`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=\frac{a \cos{\left(t \right)}}{1 - \frac{\sin^{2}{\left(t \right)}}{4}}\quad y=\frac{a \sin{\left(t \right)} \cos{\left(t \right)}}{2 - \frac{\sin^{2}{\left(t \right)}}{2}}$$

`x = a*cos(t)/(1-sin(t)**2/4); y = a*cos(t)*sin(t)/(2*(1-sin(t)**2/4))`

Display intervals: [0, 2*pi].

**Implicit:**

$$- a^{2} x^{2} + 4 a^{2} y^{2} + \left(x^{2} - y^{2}\right)^{2}=0$$

`(x*x-y*y)**2-a*a*x*x+4*a*a*y*y = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** Alpha=a, beta=2a; bounded real lobes pass through an ordinary node.

**Geometry:** The quartic obtained by an elliptic cone and hyperbolic paraboloid projection.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Alain (Juhel) quartic, bounded lobes](https://mathcurve.com/courbes2d.gb/alain/alain.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

**Additional formula references:** [1](https://mathworld.wolfram.com/AlainsCurve.html).

---

### Anguinea (serpentine cubic) — `anguinea`

**Parameters:** `a=1` (positive).

**Explicit (canonical):**

$$y=\frac{a^{2} x}{a^{2} + x^{2}}$$

`y = a**2*x/(x**2+a**2)`

Display intervals: [-8*a, 8*a].

**Implicit:**

$$- a^{2} x + y \left(a^{2} + x^{2}\right)=0$$

`(x**2+a**2)*y-a**2*x = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** All real x; finite display interval. No real poles.

**Geometry:** Serpentine rational cubic; horizontal asymptote y=0.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Anguinea (serpentine cubic)](https://mathcurve.com/courbes2d.gb/anguinee/anguinee.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Atriphthaloid (circular sextic) — `atriphthaloid-sextic`

**Parameters:** `a=1` (positive).

**Implicit (canonical):**

$$x^{4} \left(x^{2} + y^{2}\right) - \left(- a^{3} + 2 a x^{2}\right)^{2}=0$$

`x**4*(x*x+y*y)-(2*a*x*x-a**3)**2 = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** Normalized positive constants 2a and a³. Bounded implicit window only; no global branch count.

**Geometry:** Sextic from a radial equation x² r = ±(2a x²−a³).

**Capabilities:** implicit-contouring.

**Presets:** default.

**Reference:** [MathCurve — Atriphthaloid (circular sextic)](https://mathcurve.com/courbes2d.gb/atriphtaloid/atriphtaloid.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

**Additional formula references:** [1](https://mathworld.wolfram.com/Atriphtaloid.html).

---

### Bernoulli lemniscate — `lemniscate-bernoulli`

**Parameters:** `a=2` (positive).

**Parametric (canonical):**

$$x=\frac{a \cos{\left(t \right)}}{\sin^{2}{\left(t \right)} + 1}\quad y=\frac{a \sin{\left(t \right)} \cos{\left(t \right)}}{\sin^{2}{\left(t \right)} + 1}$$

`x = a*cos(t)/(1+sin(t)**2); y = a*sin(t)*cos(t)/(1+sin(t)**2)`

Display intervals: [0, 2*pi].

**Implicit:**

$$- a^{2} \left(x^{2} - y^{2}\right) + \left(x^{2} + y^{2}\right)^{2}=0$$

`(x**2+y**2)**2-a**2*(x**2-y**2) = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Polar:**

$$r=a \sqrt{\cos{\left(2 \theta \right)}}$$

`r = a*sqrt(cos(2*theta))`

Display intervals: [-pi/4, pi/4], [3*pi/4, 5*pi/4].

**Domain:** Parameter t modulo 2*pi; polar radicand must be nonnegative.

**Geometry:** Node at t=pi/2,3*pi/2; tangents y=±x; total lobe area a**2.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Bernoulli lemniscate](https://mathcurve.com/courbes2d.gb/lemniscate/lemniscate.shtml).

reference entry; independent normalized mathematical definition

---

### Bernoullian quartic (two concentric circles) — `bernoullian-quartic`

**Parameters:** `a=1` (positive).

**Implicit (canonical):**

$$- \left(a^{2} - x^{2}\right) \left(16 a^{2} - 4 x^{2}\right) + \left(- 5 a^{2} + 2 x^{2} + 4 y^{2}\right)^{2}=0$$

`(4*y**2-5*a**2+2*x**2)**2-4*(4*a**2-x**2)*(a**2-x**2) = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** Radii 2a and a; all choices of signed vertical intersections on the common x coordinate.

**Geometry:** Midpoints of concentric-circle intersections with parallel vertical lines. Quartic, not the Bernoulli lemniscate.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Bernoullian quartic (two concentric circles)](https://mathcurve.com/courbes2d.gb/bernoulli/bernoulli.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Bicorn — `bicorn`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \sin{\left(t \right)}\quad y=\frac{a \left(\cos{\left(t \right)} + 2\right) \cos^{2}{\left(t \right)}}{\sin^{2}{\left(t \right)} + 3}$$

`x = a*sin(t); y = a*cos(t)**2*(2+cos(t))/(3+sin(t)**2)`

Display intervals: [0, 2*pi].

**Implicit:**

$$y^{2} \left(a^{2} - x^{2}\right) - \left(- a^{2} + 2 a y + x^{2}\right)^{2}=0$$

`y**2*(a**2-x**2)-(x**2+2*a*y-a**2)**2 = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** Full periodic chart; cusps at (±a,0).

**Geometry:** The quartic equation is checked against the rational trigonometric chart.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Bicorn](https://mathcurve.com/courbes2d.gb/bicorne/bicorne.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

**Additional formula references:** [1](https://mathworld.wolfram.com/Bicorn.html).

---

### Bifolium (regular double folium) — `bifolium`

**Parameters:** `a=1` (positive).

**Polar (canonical):**

$$r=4 a \sin^{2}{\left(\theta \right)} \cos{\left(\theta \right)}$$

`r = 4*a*sin(theta)**2*cos(theta)`

Display intervals: [0, pi].

**Implicit:**

$$- 4 a x y^{2} + \left(x^{2} + y^{2}\right)^{2}=0$$

`(x**2+y**2)**2-4*a*x*y**2 = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** Signed polar radius; theta spanning pi traces the full curve.

**Geometry:** A quartic pedal-curve example of the deltoid.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Bifolium (regular double folium)](https://mathcurve.com/courbes2d.gb/bifolium/bifolium.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

**Additional formula references:** [1](https://mathworld.wolfram.com/Bifolium.html).

---

### Booth oval (positive coefficients) — `booth-oval`

**Parameters:** `a=2` (positive), `b=1` (positive).

**Polar (canonical):**

$$r=\sqrt{a^{2} \cos^{2}{\left(\theta \right)} + b^{2} \sin^{2}{\left(\theta \right)}}$$

`r = sqrt(a**2*cos(theta)**2+b**2*sin(theta)**2)`

Display intervals: [0, 2*pi].

**Implicit:**

$$- a^{2} x^{2} - b^{2} y^{2} + \left(x^{2} + y^{2}\right)^{2}=0$$

`(x**2+y**2)**2-a**2*x**2-b**2*y**2 = 0`

Plot bounds: [-5, 5, -5, 5]; relation: algebraic_consequence.

**Domain:** a,b positive. The implicit polynomial additionally has an isolated origin.

**Geometry:** Closed quartic oval.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Booth oval (positive coefficients)](https://mathcurve.com/courbes2d.gb/booth/booth.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Bullet-nose quartic — `bullet-nose`

**Parameters:** `a=2` (positive), `b=1` (positive).

**Parametric (canonical):**

$$x=a \sin{\left(t \right)}\quad y=b \tan{\left(t \right)}$$

`x = a*sin(t); y = b*tan(t)`

Display intervals: (-pi/2, pi/2), (pi/2, 3*pi/2).

**Implicit:**

$$- b^{2} x^{2} + y^{2} \left(a^{2} - x^{2}\right)=0$$

`(a**2-x**2)*y**2-b**2*x**2 = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** Both branches are drawn separately, with poles at odd multiples of pi/2 excluded.

**Geometry:** Vertical asymptotes x=±a, two branches through the origin.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Bullet-nose quartic](https://mathcurve.com/courbes2d.gb/puntiforme/puntiforme.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

**Additional formula references:** [1](https://mathcurve.com/courbes2d.gb/puntiforme/puntiforme.shtml), [2](https://en.wikipedia.org/wiki/Bullet-nose_curve).

---

### Capricornoid (b=2a²) — `capricornoid`

**Parameters:** `a=1` (positive).

**Polar (canonical):**

$$r=\frac{a \sin{\left(\theta \right)}}{\frac{\sqrt{2} \cos{\left(\theta \right)}}{2} + 1}$$

`r = a*sin(theta)/(1+cos(theta)/sqrt(2))`

Display intervals: [0, 2*pi].

**Implicit:**

$$x^{2} \left(x^{2} + y^{2}\right) - 2 \left(a y - x^{2} - y^{2}\right)^{2}=0$$

`x**2*(x**2+y**2)-2*(a*y-x**2-y**2)**2 = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** Signed-radius full turn; denominator is strictly positive.

**Geometry:** Normalized capricornoid quartic with the two signs covered by the signed-radius sweep.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Capricornoid (b=2a²)](https://mathcurve.com/courbes2d.gb/capricornoid/Capricornoide.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

**Additional formula references:** [1](https://mathworld.wolfram.com/Capricornoid.html).

---

### Cartesian oval (weighted distances) — `cartesian-oval`

**Parameters:** `a=1` (positive), `w=0.6` (positive), `c=3` (c>a*(1+w)).

**Implicit (canonical):**

$$- c + w \sqrt{y^{2} + \left(a + x\right)^{2}} + \sqrt{y^{2} + \left(- a + x\right)^{2}}=0$$

`sqrt((x-a)**2+y**2)+w*sqrt((x+a)**2+y**2)-c = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** Positive weights and level c>a(1+w); real distance locus.

**Geometry:** Weighted sum of distances to two foci; square-root form avoids extraneous algebraic roots.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Cartesian oval (weighted distances)](https://mathcurve.com/courbes2d.gb/descartes/descartes.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Cassini oval — `cassini-oval`

**Parameters:** `a=1` (positive), `b=1.3` (positive).

**Implicit (canonical):**

$$- b^{4} + \left(y^{2} + \left(- a + x\right)^{2}\right) \left(y^{2} + \left(a + x\right)^{2}\right)=0$$

`((x-a)**2+y**2)*((x+a)**2+y**2)-b**4 = 0`

Plot bounds: [-4, 4, -4, 4]; relation: equivalent.

**Domain:** All real x,y satisfying F=0; a,b>0.

**Geometry:** b<a two disjoint loops; b=a Bernoulli node; b>a one loop.

**Capabilities:** implicit-contouring.

**Presets:** Two components {"b": 0.7}; Nodal transition {"b": 1}; One component {"b": 1.3}.

**Reference:** [MathCurve — Cassini oval](https://mathcurve.com/courbes2d.gb/cassini/cassini.shtml).

reference entry; independent normalized mathematical definition

---

### Cayley oval — `cayley-oval`

**Parameters:** `a=1` (positive), `b=1` (positive).

**Implicit (canonical):**

$$- b \left(\sqrt{y^{2} + \left(- a + x\right)^{2}} + \sqrt{y^{2} + \left(a + x\right)^{2}}\right) + 2 \sqrt{y^{2} + \left(- a + x\right)^{2}} \sqrt{y^{2} + \left(a + x\right)^{2}}=0$$

`2*sqrt((x-a)**2+y**2)*sqrt((x+a)**2+y**2)-b*(sqrt((x-a)**2+y**2)+sqrt((x+a)**2+y**2)) = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** Foci (±a,0), positive harmonic mean b. Fixed finite plotting window; not a topology certificate.

**Geometry:** The harmonic mean of the two focal distances is constant.

**Capabilities:** standard expressions and plotting.

**Presets:** Smaller mean {"b": 0.5}; Larger mean {"b": 2}.

**Reference:** [MathCurve — Cayley oval](https://mathcurve.com/courbes2d.gb/cayleyovale/cayleyovale.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Ceva trisectrix — `ceva-trisectrix`

**Parameters:** `a=1` (positive).

**Polar (canonical):**

$$r=a \left(2 \cos{\left(2 \theta \right)} + 1\right)$$

`r = a*(1+2*cos(2*theta))`

Display intervals: [0, 2*pi].

**Implicit:**

$$- a^{2} \left(3 x^{2} - y^{2}\right)^{2} + \left(x^{2} + y^{2}\right)^{3}=0$$

`(x**2+y**2)**3-a**2*(3*x**2-y**2)**2 = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** Signed radius, full 2pi sweep.

**Geometry:** From equal lengths OP=PQ=QM, the nontrivial radius is a(4 cos²(theta)-1).

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Ceva trisectrix](https://mathcurve.com/courbes2d.gb/trisectricedeceva/trisectricedeceva.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Chasles cubic (homogeneous example) — `chasles-homogeneous-cubic`

**Parameters:** `a=1` (positive).

**Implicit (canonical):**

$$- a^{2} y + x^{3} + y^{3}=0$$

`x**3+y**3-a**2*y = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** Fixed finite real viewport.

**Geometry:** A member of the Chasles family: a homogeneous cubic in x,y equal to a linear y term.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Chasles cubic (homogeneous example)](https://mathcurve.com/courbes2d.gb/cubicdechasles/cubicdechasles.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Cissoid of Diocles — `cissoid-diocles`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=\frac{2 a t^{2}}{t^{2} + 1}\quad y=\frac{2 a t^{3}}{t^{2} + 1}$$

`x = 2*a*t**2/(1+t**2); y = 2*a*t**3/(1+t**2)`

Display intervals: [-5, 5].

**Implicit:**

$$- x^{3} + y^{2} \left(2 a - x\right)=0$$

`(2*a-x)*y**2-x**3 = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** t is real; display truncates tails.

**Geometry:** Cusp at origin; asymptote x=2*a.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Cissoid of Diocles](https://mathcurve.com/courbes2d.gb/cissoiddroite/cissoiddroite.shtml).

reference entry; independent normalized mathematical definition

---

### Conchal (point-line distance product) — `conchal`

**Parameters:** `a=1` (positive), `c=1` (positive).

**Implicit (canonical):**

$$- c^{4} + \left(- a + x\right)^{2} \left(y^{2} + \left(a + x\right)^{2}\right)=0$$

`((x+a)**2+y**2)*(x-a)**2-c**4 = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** Focus (-a,0), directrix x=a; distance product c². Bounded implicit display, not a complete unbounded contour.

**Geometry:** Circular quartic. Unlike a conic, distance product rather than ratio is fixed.

**Capabilities:** standard expressions and plotting.

**Presets:** Smaller product {"c": 0.7}; Larger product {"c": 1.4}.

**Reference:** [MathCurve — Conchal (point-line distance product)](https://mathcurve.com/courbes2d.gb/conchale/conchale.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Conchoid of de Sluze — `sluze-conchoid`

**Parameters:** `a=-2` (any real), `b=1` (positive).

**Parametric (canonical):**

$$x=\frac{a}{t^{2} + 1} + b\quad y=t \left(\frac{a}{t^{2} + 1} + b\right)$$

`x = b+a/(1+t**2); y = t*(b+a/(1+t**2))`

Display intervals: [-5, 5].

**Implicit:**

$$- a x^{2} + \left(- b + x\right) \left(x^{2} + y^{2}\right)=0$$

`(x-b)*(x**2+y**2)-a*x**2 = 0`

Plot bounds: [-5, 5, -5, 5]; relation: algebraic_consequence.

**Domain:** t real; vertical asymptote x=b.

**Geometry:** Rational cubic, polar r=b sec(theta)+a cos(theta); an isolated origin may occur in polynomial form.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Conchoid of de Sluze](https://mathcurve.com/courbes2d.gb/cubicsluze/cubicsluze.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Conchoid of Nicomedes — `conchoid-nicomedes`

**Parameters:** `a=1` (positive), `b=1.6` (positive).

**Parametric (canonical):**

$$x=a + b \cos{\left(t \right)}\quad y=a \tan{\left(t \right)} + b \sin{\left(t \right)}$$

`x = a+b*cos(t); y = a*tan(t)+b*sin(t)`

Display intervals: (-pi/2, pi/2), (pi/2, 3*pi/2).

**Implicit:**

$$- b^{2} x^{2} + \left(- a + x\right)^{2} \left(x^{2} + y^{2}\right)=0$$

`(x-a)**2*(x**2+y**2)-b**2*x**2 = 0`

Plot bounds: [-5, 5, -5, 5]; relation: algebraic_consequence.

**Domain:** t excludes pi/2+k*pi; separate intervals.

**Geometry:** x=a asymptote; b>a loop; b=a cusp; implicit polynomial may include isolated origin for b<a.

**Capabilities:** standard expressions and plotting.

**Presets:** Loop {"b": 1.6}; Cusp {"b": 1}; No loop {"b": 0.6}.

**Reference:** [MathCurve — Conchoid of Nicomedes](https://mathcurve.com/courbes2d.gb/conchoiddenicomede/conchoiddenicomede.shtml).

reference entry; independent normalized mathematical definition

---

### Cornoid — `cornoid`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \cos{\left(t \right)} \cos{\left(2 t \right)}\quad y=a \left(2 \cos^{2}{\left(t \right)} + 1\right) \sin{\left(t \right)}$$

`x = a*cos(t)*cos(2*t); y = a*sin(t)*(1+2*cos(t)**2)`

Display intervals: [0, 2*pi].

**Domain:** Complete periodic projection chart.

**Geometry:** Project a point of a circle on the line parallel to its radius through the opposite horizontal intersection.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Cornoid](https://mathcurve.com/courbes2d.gb/cornoid/cornoid.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Cross curve — `crosscurve`

**Parameters:** `a=2` (positive), `b=1` (positive).

**Parametric (canonical):**

$$x=\frac{a}{\cos{\left(t \right)}}\quad y=\frac{b}{\sin{\left(t \right)}}$$

`x = a/cos(t); y = b/sin(t)`

Display intervals: (0, pi/2), (pi/2, pi), (pi, 3*pi/2), (3*pi/2, 2*pi).

**Implicit:**

$$a^{2} y^{2} + b^{2} x^{2} - x^{2} y^{2}=0$$

`a**2*y**2+b**2*x**2-x**2*y**2 = 0`

Plot bounds: [-6, 6, -6, 6]; relation: algebraic_consequence.

**constraints:** `["x != 0", "y != 0"]`

**Domain:** Geometric curve defined by a**2/x**2+b**2/y**2=1; exclude x=0 or y=0, especially isolated origin in the polynomial.

**Geometry:** Four unbounded components; asymptotes x=±a and y=±b.

**Capabilities:** implicit-contouring, domain-filter.

**Presets:** default.

**Reference:** [MathCurve — Cross curve](https://mathcurve.com/courbes2d.gb/cruciforme/cruciforme.shtml).

reference entry; independent normalized mathematical definition

---

### Cubic parabola — `cubic-parabola`

**Parameters:** `a=1` (positive).

**Explicit (canonical):**

$$y=a x^{3}$$

`y = a*x**3`

Display intervals: [-5, 5].

**Implicit:**

$$- a x^{3} + y=0$$

`y-a*x**3 = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** x is real.

**Geometry:** Regular graph with an inflection at the origin.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Cubic parabola](https://mathcurve.com/courbes2d.gb/parabolecubic/parabolecubic.shtml).

reference entry; independent normalized mathematical definition

---

### Cubical hyperbola — `cubical-hyperbola`

**Parameters:** `a=1` (positive).

**Explicit (canonical):**

$$y=\frac{a^{3}}{x^{2}}$$

`y = a**3/x**2`

Display intervals: [-5, 0), (0, 5].

**Implicit:**

$$- a^{3} + x^{2} y=0$$

`x**2*y-a**3 = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** x nonzero; two intervals.

**Geometry:** Third-degree inverse-square graph.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Cubical hyperbola](https://mathcurve.com/courbes2d.gb/hyperbolecubique/hyperbolecubique.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Divergent parabola (nondegenerate cubic) — `divergent-parabola`

**Parameters:** `a=1` (positive).

**Implicit (canonical):**

$$- a^{3} - a^{2} x + a y^{2} - x^{3}=0$$

`a*y**2-x**3-a**2*x-a**3 = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** Bounded plotting window on a real nonsingular cubic.

**Geometry:** An example of the Newton family y²=P3(x), with three distinct roots over the complex numbers, one real.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Divergent parabola (nondegenerate cubic)](https://mathcurve.com/courbes2d.gb/paraboledivergente/paraboledivergente.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Duplicatrix cubic (toxoid) — `duplicatrix-cubic`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(t^{2} + 1\right)\quad y=a t \left(t^{2} + 1\right)$$

`x = a*(1+t**2); y = a*t*(1+t**2)`

Display intervals: [-3, 3].

**Implicit:**

$$- a \left(x^{2} + y^{2}\right) + x^{3}=0$$

`x**3-a*(x**2+y**2) = 0`

Plot bounds: [-5, 5, -5, 5]; relation: algebraic_consequence.

**Domain:** t=tan(theta); x≥a on the real parametrized branch. The implicit polynomial adds the isolated origin.

**Geometry:** Projection construction yields r cos³(theta)=a. The isolated origin must not be launched as an equivalent contour.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Duplicatrix cubic (toxoid)](https://mathcurve.com/courbes2d.gb/cubicduplicatrice/cubicduplicatrice.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Dürer shell curve — `durer-shell`

**Parameters:** `a=2` (positive), `b=1` (positive).

**Implicit (canonical):**

$$- \left(b^{2} - x^{2}\right) \left(a + x - y\right)^{2} + \left(a x - b^{2} + x^{2} + x y\right)^{2}=0$$

`(x**2+x*y+a*x-b**2)**2-(b**2-x**2)*(x-y+a)**2 = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** Positive construction scales a and b. Implicit display of the algebraic locus; no branch-completeness certification.

**Geometry:** Rational bicircular quartic of a sliding-segment construction.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Dürer shell curve](https://mathcurve.com/courbes2d.gb/durer/durer.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

**Additional formula references:** [1](https://mathshistory.st-andrews.ac.uk/Curves/Durers/).

---

### Equilateral trefoil (Longchamps trisectrix) — `equilateral-trefoil`

**Parameters:** `a=1` (positive).

**Polar (canonical):**

$$r=\frac{a}{\cos{\left(3 \theta \right)}}$$

`r = a/cos(3*theta)`

Display intervals: (-pi/6, pi/6), (pi/2, 5*pi/6), (7*pi/6, 3*pi/2).

**Implicit:**

$$- a \left(x^{2} + y^{2}\right) + x^{3} - 3 x y^{2}=0$$

`x**3-3*x*y**2-a*(x**2+y**2) = 0`

Plot bounds: [-5, 5, -5, 5]; relation: algebraic_consequence.

**Domain:** Three separate positive-radius sectors, avoiding the asymptote angles. The implicit polynomial adds the isolated origin.

**Geometry:** Three-branch epispiral and inverse of the three-petal rose.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Equilateral trefoil (Longchamps trisectrix)](https://mathcurve.com/courbes2d.gb/trefleequilatere/trefleequilatere.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Fermat quartic (real locus) — `fermat-quartic`

**Parameters:** `a=1` (positive).

**Implicit (canonical):**

$$- a^{4} + x^{4} + y^{4}=0$$

`x**4+y**4-a**4 = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** Real quartic in a bounded contour box.

**Geometry:** Closed real locus; degree-four Fermat example.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Fermat quartic (real locus)](https://mathcurve.com/courbes2d.gb/fermat/fermatcourbe.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Folium of Descartes — `folium-descartes`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=\frac{3 a t}{t^{3} + 1}\quad y=\frac{3 a t^{2}}{t^{3} + 1}$$

`x = 3*a*t/(1+t**3); y = 3*a*t**2/(1+t**3)`

Display intervals: [-8, -1), (-1, 8].

**Implicit:**

$$- 3 a x y + x^{3} + y^{3}=0$$

`x**3+y**3-3*a*x*y = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** Real t except -1; origin at t=0 and as |t|→∞; plot branches separately.

**Geometry:** Node at origin; asymptote x+y=-a; loop area 3*a**2/2.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Folium of Descartes](https://mathcurve.com/courbes2d.gb/foliumdedescartes/foliumdedescartes.shtml).

reference entry; independent normalized mathematical definition

---

### Gerono lemniscate — `lemniscate-gerono`

**Parameters:** `a=2` (positive), `b=1` (positive).

**Parametric (canonical):**

$$x=a \sin{\left(t \right)}\quad y=b \sin{\left(t \right)} \cos{\left(t \right)}$$

`x = a*sin(t); y = b*sin(t)*cos(t)`

Display intervals: [0, 2*pi].

**Implicit:**

$$\frac{y^{2}}{b^{2}} - \frac{x^{2} \left(1 - \frac{x^{2}}{a^{2}}\right)}{a^{2}}=0$$

`y**2/b**2-(x**2/a**2)*(1-x**2/a**2) = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** t modulo 2*pi.

**Geometry:** Node at t=0,pi; tangents y=±b*x/a.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Gerono lemniscate](https://mathcurve.com/courbes2d.gb/gerono/gerono.shtml).

reference entry; independent normalized mathematical definition

---

### Humbert cubic — `humbert-cubic`

**Parameters:** `a=1` (positive).

**Polar (canonical):**

$$r=\frac{a}{\sqrt[3]{\cos{\left(3 \theta \right)}}}$$

`r = a/cos(3*theta)**(1/3)`

Display intervals: (-pi/6, pi/6), (pi/2, 5*pi/6), (7*pi/6, 3*pi/2).

**Implicit:**

$$- a^{3} + x^{3} - 3 x y^{2}=0$$

`x**3-3*x*y**2-a**3 = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** Three disjoint angular sectors on which cos(3theta)>0; endpoints are poles.

**Geometry:** Inverse of the three-pole sinusoidal spiral; homogeneous cubic level set.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Humbert cubic](https://mathcurve.com/courbes2d.gb/humbert/humbert.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Kampyle of Eudoxus — `kampyle`

**Parameters:** `a=1` (positive).

**Polar (canonical):**

$$r=\frac{a}{\cos^{2}{\left(\theta \right)}}$$

`r = a/cos(theta)**2`

Display intervals: (-pi/2, pi/2), (pi/2, 3*pi/2).

**Implicit:**

$$- a^{2} \left(x^{2} + y^{2}\right) + x^{4}=0$$

`x**4-a**2*(x**2+y**2) = 0`

Plot bounds: [-5, 5, -5, 5]; relation: algebraic_consequence.

**Domain:** cos(theta) nonzero.

**Geometry:** Two unbounded branches; implicit equation introduces isolated origin not in polar trace.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Kampyle of Eudoxus](https://mathcurve.com/courbes2d.gb/campyle/campyle.shtml).

reference entry; independent normalized mathematical definition

---

### Kappa curve — `kappa`

**Parameters:** `a=1` (positive).

**Polar (canonical):**

$$r=a \tan{\left(\theta \right)}$$

`r = a*tan(theta)`

Display intervals: (-pi/2, pi/2), (pi/2, 3*pi/2).

**Implicit:**

$$- a^{2} y^{2} + x^{2} \left(x^{2} + y^{2}\right)=0$$

`x**2*(x**2+y**2)-a**2*y**2 = 0`

Plot bounds: [-5, 5, -5, 5]; relation: algebraic_consequence.

**Domain:** cos(theta) nonzero; signed r.

**Geometry:** Two infinite branches, vertical asymptotes x=±a; origin is a singular algebraic point.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Kappa curve](https://mathcurve.com/courbes2d.gb/kappa/kappa.shtml).

reference entry; independent normalized mathematical definition

---

### Kepler folium (axially symmetric family) — `folium-family`

**Parameters:** `a=1` (positive), `b=2` (nonnegative).

**Polar (canonical):**

$$r=a \left(- b + 4 \sin^{2}{\left(\theta \right)}\right) \cos{\left(\theta \right)}$$

`r = a*cos(theta)*(4*sin(theta)**2-b)`

Display intervals: [0, pi].

**Implicit:**

$$- 4 a x y^{2} + \left(x^{2} + y^{2}\right) \left(a b x + x^{2} + y^{2}\right)=0$$

`(x**2+y**2)*(x**2+y**2+a*b*x)-4*a*x*y**2 = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** b is a dimensionless shape coefficient. b=0 is the bifolium; b=4 gives the simple folium up to reflection and scale.

**Geometry:** A family of quartics containing double- and three-lobed regimes; no inferred loop-count proof.

**Capabilities:** standard expressions and plotting.

**Presets:** Bifolium {"b": 0}; Trifolium example {"b": 1}; Simple folium {"b": 4}.

**Reference:** [MathCurve — Kepler folium (axially symmetric family)](https://mathcurve.com/courbes2d.gb/folium/folium.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

**Additional formula references:** [1](https://mathworld.wolfram.com/KeplersFolium.html).

---

### Kiss curve (quintic) — `kiss-quintic`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(1 - t^{2}\right)\quad y=a t \left(1 - t^{2}\right)^{2}$$

`x = a*(1-t**2); y = a*t*(1-t**2)**2`

Display intervals: [-1.6, 1.6].

**Implicit:**

$$a y^{2} - \frac{x^{4} \left(a - x\right)}{a^{2}}=0$$

`a*y**2-(a-x)*x**4/a**2 = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** Finite chart including the tangential closing point at x=0 and the unbounded branches truncated in t.

**Geometry:** Normalized meridian of the kiss surface; y²=(1−x)x⁴ in unit coordinates.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Kiss curve (quintic)](https://mathcurve.com/courbes2d.gb/bouche/bouche.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

**Additional formula references:** [1](https://mathworld.wolfram.com/KissSurface.html).

---

### Klein quartic (real affine section) — `klein-quartic-real-affine`

**Parameters:** none.

**Implicit (canonical):**

$$x^{3} y + x + y^{3}=0$$

`x**3*y+y**3+x = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** Real affine chart z=1 of the homogeneous quartic; finite viewport.

**Geometry:** Only the real plane equation is represented. No claim to display the complex projective genus-three Riemann surface.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Klein quartic (real affine section)](https://mathcurve.com/courbes2d.gb/klein/klein.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

**Additional formula references:** [1](https://mathworld.wolfram.com/KleinQuartic.html).

---

### Lamé cubic — `lame-cubic`

**Parameters:** `a=1` (positive).

**Explicit (canonical):**

$$y=\sqrt[3]{\left|{a^{3} - x^{3}}\right|} \operatorname{sign}{\left(a^{3} - x^{3} \right)}$$

`y = sign(a**3-x**3)*abs(a**3-x**3)**(1/3)`

Display intervals: [-3*a, 3*a].

**Implicit:**

$$- a^{3} + x^{3} + y^{3}=0$$

`x**3+y**3-a**3 = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** Real cube-root convention; at x=a the explicit chart has a vertical tangent.

**Geometry:** Algebraic cubic associated with the exponent-three Lamé family; distinct from the absolute-value superellipse.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Lamé cubic](https://mathcurve.com/courbes2d.gb/cubiclame/cubiclame.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Lemoine concurrency septic — `lemoine-concurrency-septic`

**Parameters:** none.

**Implicit (canonical):**

$$- x^{4} + 18 x^{2} y^{2} - 7 x y^{2} + x \left(x^{2} + y^{2}\right)^{3} + x \left(x^{2} + y^{2}\right) \left(3 x^{2} - 19 y^{2}\right) + 5 y^{4} + y^{2} - \left(x^{2} + y^{2}\right)^{2} \left(3 x^{2} - 7 y^{2}\right)=0$$

`x*(x*x+y*y)**3-(3*x*x-7*y*y)*(x*x+y*y)**2+x*(3*x*x-19*y*y)*(x*x+y*y)-(x**4-18*x*x*y*y-5*y**4)-7*x*y*y+y*y = 0`

Plot bounds: [-2, 3, -2, 2]; relation: equivalent.

**Domain:** Published degree-seven equation, bounded implicit contour; concurrency degeneracies not filtered.

**Geometry:** Algebraic locus associated with concurrency of triangle altitude, median and bisector.

**Capabilities:** implicit-contouring.

**Presets:** default.

**Reference:** [MathCurve — Lemoine concurrency septic](https://mathcurve.com/courbes2d.gb/septic/septic.shtml).

The source gives the polynomial as text; independently checked exact witnesses.

---

### L’Hospital constant reaction quintic — `lhospital-reaction-quintic`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(\frac{t^{5}}{10} - \frac{t}{2}\right)\quad y=\frac{a \left(t^{2} + 1\right)^{2}}{4}$$

`x = a*(t**5/10-t/2); y = a*(1+t*t)**2/4`

Display intervals: [-2, 2].

**Domain:** Downward vertical coordinate; energy convention speed²=2gy. Bounded polynomial chart.

**Geometry:** The normal reaction divided by mg equals −1 with the oriented normal, hence its magnitude is constant.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — L’Hospital constant reaction quintic](https://mathcurve.com/courbes2d.gb/quintique%20de%20l%27hospital/quintique%20de%20l%27hospital.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Maclaurin trisectrix — `maclaurin-trisectrix`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=\frac{a \left(3 - t^{2}\right)}{t^{2} + 1}\quad y=\frac{a t \left(3 - t^{2}\right)}{t^{2} + 1}$$

`x = a*(3-t**2)/(1+t**2); y = a*t*(3-t**2)/(1+t**2)`

Display intervals: [-5, 5].

**Implicit:**

$$- x^{2} \left(3 a - x\right) + y^{2} \left(a + x\right)=0$$

`(a+x)*y**2-x**2*(3*a-x) = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** Rational chart; t real; finite display interval.

**Geometry:** Nodal cubic; reflected orientations are equivalent conventions.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Maclaurin trisectrix](https://mathcurve.com/courbes2d.gb/maclaurin/maclaurin.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Maltese cross (Besant sextic) — `maltese-cross-sextic`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(\cos^{2}{\left(t \right)} + 1\right) \sin{\left(t \right)}\quad y=a \sin^{2}{\left(t \right)} \cos{\left(t \right)}$$

`x = a*sin(t)*(1+cos(t)**2); y = a*sin(t)**2*cos(t)`

Display intervals: [0, 2*pi].

**Domain:** Signed periodic chart; cusps where 3cos²(t)=1.

**Geometry:** Where tangent and normal meet the x-axis at finite points, their intercepts satisfy T=N/2.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Maltese cross (Besant sextic)](https://mathcurve.com/courbes2d.gb/croixdemalte/croixdemalte.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Mixed cubic (line and parabola cissoid) — `mixed-cissoid-cubic`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(1 + \frac{1}{t^{2}}\right)\quad y=a \left(t + \frac{1}{t}\right)$$

`x = a*(1+1/t**2); y = a*(t+1/t)`

Display intervals: [-4, -0.25], [0.25, 4].

**Implicit:**

$$- a x^{2} + y^{2} \left(- a + x\right)=0$$

`(x-a)*y**2-a*x**2 = 0`

Plot bounds: [-5, 5, -5, 5]; relation: algebraic_consequence.

**Domain:** Nonzero slope t; two bounded branches. The algebraic equation also contains an isolated origin, not drawn by this chart.

**Geometry:** Subtract radial intersection with y²=−a x from radial intersection with x=a. The cubic has a linear and a parabolic asymptote.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Mixed cubic (line and parabola cissoid)](https://mathcurve.com/courbes2d.gb/cubicmixte/cubicmixte.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Newton trident — `newton-trident`

**Parameters:** `a=1` (nonzero), `b=0` (any real), `c=0` (any real), `d=1` (nonzero).

**Explicit (canonical):**

$$y=\frac{a x^{3} + b x^{2} + c x + d}{x}$$

`y = (a*x**3+b*x**2+c*x+d)/x`

Display intervals: [-4, 0), (0, 4].

**Implicit:**

$$- a x^{3} - b x^{2} - c x - d + x y=0$$

`x*y-a*x**3-b*x**2-c*x-d = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** x≠0; a,d nonzero.

**Geometry:** Vertical asymptote x=0; quadratic asymptote y=a*x**2+b*x+c.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Newton trident](https://mathcurve.com/courbes2d.gb/trident/trident.shtml).

reference entry; independent normalized mathematical definition

---

### Nodal cubic (example) — `nodal-cubic`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=- a + t^{2}\quad y=t \left(- a + t^{2}\right)$$

`x = t**2-a; y = t*(t**2-a)`

Display intervals: [-3, 3].

**Implicit:**

$$- x^{2} \left(a + x\right) + y^{2}=0$$

`y**2-x**2*(x+a) = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** a>0; t real.

**Geometry:** Node at the origin with two distinct tangents.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Nodal cubic (example)](https://mathcurve.com/courbes2d.gb/noeud/noeud.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Nonsingular elliptic cubic (three real roots) — `elliptic-cubic`

**Parameters:** `a=1` (positive).

**Implicit (canonical):**

$$a^{2} x - x^{3} + y^{2}=0$$

`y**2-x**3+a**2*x = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** a>0 gives a nonzero discriminant; bounded implicit display only.

**Geometry:** Weierstrass normal form with compact oval and unbounded real component. No elliptic-function parametrization is claimed.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Nonsingular elliptic cubic (three real roots)](https://mathcurve.com/courbes2d.gb/cubicelliptique/cubicelliptique.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Ophiuroid (circle-line cissoid) — `ophiuroid`

**Parameters:** `a=1` (positive), `b=0.5` (any real).

**Polar (canonical):**

$$r=- a \cos{\left(\theta \right)} + \frac{a}{\cos{\left(\theta \right)}} - b \sin{\left(\theta \right)}$$

`r = a/cos(theta)-a*cos(theta)-b*sin(theta)`

Display intervals: (-pi/2, pi/2).

**Implicit:**

$$- a y^{2} + b x y + x \left(x^{2} + y^{2}\right)=0$$

`x*(x**2+y**2)-a*y**2+b*x*y = 0`

Plot bounds: [-5, 5, -5, 5]; relation: algebraic_consequence.

**Domain:** Circle diameter endpoints (0,0),(a,b); line x=a. Open angle interval, signed radius.

**Geometry:** Difference of radial distances of the line and circle; the polynomial is a consequence of the construction.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Ophiuroid (circle-line cissoid)](https://mathcurve.com/courbes2d.gb/ophiuride/ophiuride.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Piriform quartic — `piriform-quartic`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \sin^{2}{\left(t \right)}\quad y=a \sin^{3}{\left(t \right)} \cos{\left(t \right)}$$

`x = a*sin(t)**2; y = a*sin(t)**3*cos(t)`

Display intervals: [0, pi].

**Implicit:**

$$a^{2} y^{2} - x^{3} \left(a - x\right)=0$$

`a**2*y**2-x**3*(a-x) = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** t from 0 to pi covers the loop.

**Geometry:** Cusp at origin; smooth turn at (a,0).

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Piriform quartic](https://mathcurve.com/courbes2d.gb/piriforme/piriforme.shtml).

reference entry; independent normalized mathematical definition

---

### Right focal circular cubic (elliptic family example) — `right-focal-elliptic-example`

**Parameters:** `a=1` (positive).

**Implicit (canonical):**

$$a^{2} x + \left(- a + x\right) \left(x^{2} + y^{2}\right)=0$$

`(x*x+y*y)*(x-a)+a*a*x = 0`

Plot bounds: [-2, 2, -4, 4]; relation: equivalent.

**Domain:** a>0; bounded implicit window. It has a circular cubic with focus at the origin and vertical asymptote x=a.

**Geometry:** At the cyclic points, the two projective tangent lines intersect at the origin, which belongs to the cubic. This independent family example is NOT the unavailable exact Right Serpentine II formula.

**Capabilities:** implicit-contouring.

**Presets:** default.

**Reference:** [MathCurve — Right focal circular cubic (elliptic family example)](https://mathcurve.com/courbes2d.gb/serpentinedroite/serpentinedroite2.shtml).

Related family example only; original Right Serpentine II equation remains unread.

**Additional formula references:** [1](https://mathcurve.com/courbes2d.gb/focaledevanrees/focaledevanrees.shtml).

---

### Right parabolic folium (nodal example) — `parabolic-folium`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(1 - t^{2}\right)\quad y=a t \left(1 - t^{2}\right)$$

`x = a*(1-t**2); y = a*t*(1-t**2)`

Display intervals: [-2.5, 2.5].

**Implicit:**

$$a y^{2} - x^{2} \left(a - x\right)=0$$

`a*y**2-x**2*(a-x) = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** t real; finite display interval. The nodal loop is traced for -1≤t≤1.

**Geometry:** Nodal rational cubic, equivalent by reflection and scaling to a nodal-cubic form; included as a named parameter convention.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Right parabolic folium (nodal example)](https://mathcurve.com/courbes2d.gb/foliumparabolic/foliumparabolic.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Right serpentine 1 — `right-serpentine-one`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=\frac{a t^{3}}{t^{2} + 1}\quad y=\frac{a t}{t^{2} + 1}$$

`x = a*t**3/(1+t*t); y = a*t/(1+t*t)`

Display intervals: [-5, 5].

**Implicit:**

$$- a^{2} x + y \left(x + y\right)^{2}=0$$

`y*(x+y)**2-a*a*x = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** Normalized rational cubic with parameter t=(x+y)/a.

**Geometry:** A rational shear of Newton’s serpentine; the projective isolated point is not part of this real affine trace.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Right serpentine 1](https://mathcurve.com/courbes2d.gb/serpentinedroite/serpentinedroite1.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

**Additional formula references:** [1](https://dspace.univ-bba.dz/server/api/core/bitstreams/8a2879c5-55a6-40d1-b8c9-c96692962fe4/content).

---

### Right strophoid — `right-strophoid`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=\frac{a \left(1 - t^{2}\right)}{t^{2} + 1}\quad y=\frac{a t \left(1 - t^{2}\right)}{t^{2} + 1}$$

`x = a*(1-t**2)/(1+t**2); y = a*t*(1-t**2)/(1+t**2)`

Display intervals: [-5, 5].

**Implicit:**

$$- x^{2} \left(a - x\right) + y^{2} \left(a + x\right)=0$$

`(a+x)*y**2-x**2*(a-x) = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** t is real.

**Geometry:** Node at t=±1; vertical asymptote x=-a.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Right strophoid](https://mathcurve.com/courbes2d.gb/strophoiddroite/strophoiddroite.shtml).

reference entry; independent normalized mathematical definition

---

### Semicubical parabola — `semicubical-parabola`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a t^{2}\quad y=a t^{3}$$

`x = a*t**2; y = a*t**3`

Display intervals: [-2, 2].

**Implicit:**

$$a y^{2} - x^{3}=0$$

`a*y**2-x**3 = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** t is real.

**Geometry:** Ordinary cusp at t=0, (0,0); common tangent y=0.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Semicubical parabola](https://mathcurve.com/courbes2d.gb/parabolesemicubic/parabolesemicubic.shtml).

reference entry; independent normalized mathematical definition

---

### Simple folium (Kepler egg) — `simple-folium`

**Parameters:** `a=1` (positive).

**Polar (canonical):**

$$r=a \cos^{3}{\left(\theta \right)}$$

`r = a*cos(theta)**3`

Display intervals: [-pi/2, pi/2].

**Implicit:**

$$- a x^{3} + \left(x^{2} + y^{2}\right)^{2}=0$$

`(x**2+y**2)**2-a*x**3 = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** Closed chart with both ends at the origin.

**Geometry:** Single-loop quartic, the b=4 folium regime after reflection and rescaling.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Simple folium (Kepler egg)](https://mathcurve.com/courbes2d.gb/foliumsimple/foliumsimple.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Superellipse (Lamé family) — `superellipse`

**Parameters:** `a=2` (positive), `b=1.5` (positive), `n=4` (n>0).

**Parametric (canonical):**

$$x=a \left|{\cos{\left(t \right)}}\right|^{\frac{2}{n}} \operatorname{sign}{\left(\cos{\left(t \right)} \right)}\quad y=b \left|{\sin{\left(t \right)}}\right|^{\frac{2}{n}} \operatorname{sign}{\left(\sin{\left(t \right)} \right)}$$

`x = a*sign(cos(t))*abs(cos(t))**(2/n); y = b*sign(sin(t))*abs(sin(t))**(2/n)`

Display intervals: [0, 2*pi].

**Implicit:**

$$\left|{\frac{x}{a}}\right|^{n} + \left|{\frac{y}{b}}\right|^{n} - 1=0$$

`abs(x/a)**n+abs(y/b)**n-1 = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** t modulo 2*pi; use real signed powers.

**Geometry:** n=2 ellipse; n=1 diamond; n>2 rounded rectangle; 0<n<1 inward cusps/pointed axes.

**Capabilities:** abs, sign, real-power.

**Presets:** Ellipse {"n": 2}; Diamond {"n": 1}; Concave {"n": 0.6}.

**Reference:** [MathCurve — Superellipse (Lamé family)](https://mathcurve.com/courbes2d.gb/lame/lame.shtml).

reference entry; independent normalized mathematical definition

---

### Teardrop (degree-six example) — `teardrop-sextic`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \sin^{2}{\left(t \right)}\quad y=a \sin^{5}{\left(t \right)} \cos{\left(t \right)}$$

`x = a*sin(t)**2; y = a*sin(t)**5*cos(t)`

Display intervals: [0, pi].

**Implicit:**

$$a^{4} y^{2} - x^{5} \left(a - x\right)=0$$

`a**4*y**2-x**5*(a-x) = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** Closed loop x in [0,a]; degree-six example of a higher-order teardrop.

**Geometry:** The n=4 example uses a higher-order tip than the piriform quartic.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Teardrop (degree-six example)](https://mathcurve.com/courbes2d.gb/larme/larme.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Tschirnhausen cubic — `tschirnhausen-cubic`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(1 - 3 t^{2}\right)\quad y=a \left(- t^{3} + 3 t\right)$$

`x = a*(1-3*t**2); y = a*(3*t-t**3)`

Display intervals: [-3, 3].

**Domain:** Rational parametrization of r=a sec(theta/3)^3, up to convention.

**Geometry:** Plane cubic with a node.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Tschirnhausen cubic](https://mathcurve.com/courbes2d.gb/tschirnhausen/tschirnhausen.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Witch of Agnesi — `witch-of-agnesi`

**Parameters:** `a=1` (positive).

**Explicit (canonical):**

$$y=\frac{a^{3}}{a^{2} + x^{2}}$$

`y = a**3/(x**2+a**2)`

Display intervals: [-5, 5].

**Implicit:**

$$- a^{3} + y \left(a^{2} + x^{2}\right)=0$$

`(x**2+a**2)*y-a**3 = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** x is real.

**Geometry:** Horizontal asymptote y=0; maximum (0,a).

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Witch of Agnesi](https://mathcurve.com/courbes2d.gb/agnesi/agnesi.shtml).

reference entry; independent normalized mathematical definition

---

## Conic

### Circle — `circle`

**Parameters:** `a=2` (positive).

**Parametric (canonical):**

$$x=a \cos{\left(t \right)}\quad y=a \sin{\left(t \right)}$$

`x = a*cos(t); y = a*sin(t)`

Display intervals: [0, 2*pi].

**Implicit:**

$$- a^{2} + x^{2} + y^{2}=0$$

`x**2+y**2-a**2 = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** t modulo 2*pi.

**Geometry:** Regular, constant curvature 1/a; enclosed area pi*a**2.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Circle](https://mathcurve.com/courbes2d.gb/cercle/cercle.shtml).

reference entry; independent normalized mathematical definition

---

### Ellipse — `ellipse`

**Parameters:** `a=2` (positive), `b=1` (positive).

**Parametric (canonical):**

$$x=a \cos{\left(t \right)}\quad y=b \sin{\left(t \right)}$$

`x = a*cos(t); y = b*sin(t)`

Display intervals: [0, 2*pi].

**Implicit:**

$$-1 + \frac{y^{2}}{b^{2}} + \frac{x^{2}}{a^{2}}=0$$

`x**2/a**2+y**2/b**2-1 = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** a,b>0; t modulo 2*pi.

**Geometry:** Regular; enclosed area pi*a*b.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Ellipse](https://mathcurve.com/courbes2d.gb/ellipse/ellipse.shtml).

reference entry; independent normalized mathematical definition

---

### Focus-directrix conic — `focus-conic`

**Parameters:** `p=1` (positive), `e=0.7` (nonnegative).

**Polar (canonical):**

$$r=\frac{p}{e \cos{\left(\theta \right)} + 1}$$

`r = p/(1+e*cos(theta))`

Display intervals: [-pi, pi].

**excludeWhen:** `"1+e*cos(theta)=0"`

**dynamicBreakpoints:** `{"when": "e>=1", "expression": "±acos(-1/e)+2*k*pi", "note": "insert only points within each display interval; k integer"}`

**Implicit:**

$$- x^{2} - y^{2} + \left(- e x + p\right)^{2}=0$$

`(p-e*x)**2-x**2-y**2 = 0`

Plot bounds: [-5, 5, -5, 5]; relation: algebraic_consequence.

**Domain:** Denominator 1+e*cos(theta)≠0; signed radius allowed; split at all poles before sampling.

**Geometry:** e=0 circle; 0<e<1 ellipse; e=1 parabola; e>1 hyperbola.

**Capabilities:** dynamic-domain-splitting.

**Presets:** Ellipse {"e": 0.7}; Parabola {"e": 1}; Hyperbola {"e": 1.5}.

**Reference:** [MathCurve — Focus-directrix conic](https://mathcurve.com/courbes2d.gb/conic/conic.shtml).

reference entry; independent normalized mathematical definition

---

### Hyperbola — `hyperbola`

**Parameters:** `a=2` (positive), `b=1` (positive), `s=1` (-1 or 1).

**Parametric (canonical):**

$$x=a s \cosh{\left(t \right)}\quad y=b \sinh{\left(t \right)}$$

`x = s*a*cosh(t); y = b*sinh(t)`

Display intervals: [-3, 3].

**Implicit:**

$$-1 - \frac{y^{2}}{b^{2}} + \frac{x^{2}}{a^{2}}=0$$

`x**2/a**2-y**2/b**2-1 = 0`

Plot bounds: [-5, 5, -5, 5]; relation: both_branches.

**Domain:** t is real; s selects right or left branch.

**Geometry:** Asymptotes y=±b*x/a.

**Capabilities:** standard expressions and plotting.

**Presets:** Left branch {"s": -1}.

**Reference:** [MathCurve — Hyperbola](https://mathcurve.com/courbes2d.gb/hyperbole/hyperbole.shtml).

reference entry; independent normalized mathematical definition

---

### Parabola — `parabola`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=2 a t\quad y=a t^{2}$$

`x = 2*a*t; y = a*t**2`

Display intervals: [-5, 5].

**Implicit:**

$$- 4 a y + x^{2}=0$$

`x**2-4*a*y = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Explicit:**

$$y=\frac{x^{2}}{4 a}$$

`y = x**2/(4*a)`

Display intervals: [-5, 5].

**Domain:** t and x range over the reals; display window finite.

**Geometry:** Vertex (0,0); focus (0,a).

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Parabola](https://mathcurve.com/courbes2d.gb/parabole/parabole.shtml).

reference entry; independent normalized mathematical definition

---

### Rectangular hyperbola (xy = a²) — `rectangular-hyperbola`

**Parameters:** `a=1` (positive).

**Explicit (canonical):**

$$y=\frac{a^{2}}{x}$$

`y = a**2/x`

Display intervals: [-5, 0), (0, 5].

**Implicit:**

$$- a^{2} + x y=0$$

`x*y-a**2 = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** Two disconnected branches; x=0 excluded. Implicit representation covers both; explicit negative branch and positive branch are separate intervals.

**Geometry:** Perpendicular asymptotes.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Rectangular hyperbola (xy = a²)](https://mathcurve.com/courbes2d.gb/hyperbole/hyperboleequilatere.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

## Construction

### Abdank quadratrix — `abdank-quadratrix`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \sin{\left(t \right)}\quad y=a^{2} \left(\frac{t}{2} + \frac{\sin{\left(2 t \right)}}{4}\right)$$

`x = a*sin(t); y = a**2*(t/2+sin(2*t)/4)`

Display intervals: [-pi/2, pi/2].

**Domain:** Finite integraph arc; coordinates use a normalized dimension convention.

**Geometry:** Integral curve of the semicircle ordinate: dy/dx=sqrt(a²-x²) in the interior.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Abdank quadratrix](https://mathcurve.com/courbes2d.gb/abdank/abdank.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Articulated antiparallelogram (crossed rod midpoint) — `antiparallelogram-crossed-midpoint`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(\frac{2 \left(2 - \cos{\left(t \right)}\right)^{2}}{5 - 4 \cos{\left(t \right)}} + \cos{\left(t \right)} - 1\right)\quad y=a \left(- \frac{\left(4 - 2 \cos{\left(t \right)}\right) \sin{\left(t \right)}}{5 - 4 \cos{\left(t \right)}} + \sin{\left(t \right)}\right)$$

`x = a*(cos(t)+2*(2-cos(t))**2/(5-4*cos(t))-1); y = a*(sin(t)-2*(2-cos(t))*sin(t)/(5-4*cos(t)))`

Display intervals: [0, 2*pi].

**Domain:** Pivots separation 2a; crank length a; coupler length 2a. Full reflected assembly, with collinear change points.

**Geometry:** Midpoint of the coupler on the crossed assembly, obtained by reflecting the parallel assembly across the line from P to the second pivot.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Articulated antiparallelogram (crossed rod midpoint)](https://mathcurve.com/courbes2d.gb/antiparallelogramme/antiparallelogramme.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Atzema spiral (circular inverse caustic) — `atzema-inverse-caustic`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(- t \sin{\left(t \right)} - 2 \cos{\left(t \right)} + \frac{\sin{\left(t \right)}}{t}\right)\quad y=a \left(t \cos{\left(t \right)} - 2 \sin{\left(t \right)} - \frac{\cos{\left(t \right)}}{t}\right)$$

`x = a*(sin(t)/t-2*cos(t)-t*sin(t)); y = a*(-cos(t)/t-2*sin(t)+t*cos(t))`

Display intervals: [1, 1+2*pi].

**Domain:** t≥1, one bounded branch. Reflected rays envelope the circle of radius 2a.

**Geometry:** Inverse reflection caustic of a circle centered at the radiant point.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Atzema spiral (circular inverse caustic)](https://mathcurve.com/courbes2d.gb/caustique_inverse_de_cercle/caustique_inverse_de_cercle.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

**Additional formula references:** [1](https://mathworld.wolfram.com/AtzemaSpiral.html).

---

### Barycentric curve of a uniformly traversed circle — `barycentric-circle`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \operatorname{sinc}{\left(t \right)}\quad y=\frac{a t \operatorname{sinc}^{2}{\left(\frac{t}{2} \right)}}{2}$$

`x = a*sinc(t); y = a*t*sinc(t/2)**2/2`

Display intervals: [0, 2*pi].

**Domain:** Includes the continuous limit at t=0; one turn of the generating circle.

**Geometry:** Centroid of the portion of a uniformly parametrized circular arc between 0 and t.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Barycentric curve of a uniformly traversed circle](https://mathcurve.com/courbes2d.gb/barycentric/barycentric.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Beetle (translated astroid pedal) — `beetle-astroid-pedal`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(\sin{\left(t \right)} \cos{\left(t \right)} + 2 \sin{\left(t \right)} + \frac{\cos{\left(t \right)}}{2}\right) \sin{\left(t \right)}\quad y=a \left(\sin{\left(t \right)} \cos{\left(t \right)} + 2 \sin{\left(t \right)} + \frac{\cos{\left(t \right)}}{2}\right) \cos{\left(t \right)}$$

`x = a*(2*sin(t)+cos(t)/2+sin(t)*cos(t))*sin(t); y = a*(2*sin(t)+cos(t)/2+sin(t)*cos(t))*cos(t)`

Display intervals: [0, 2*pi].

**Domain:** Limiting tangent line is used at astroid cusps.

**Geometry:** Foot of the perpendicular from the origin to tangents of the astroid centered at (2a,a/2).

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Beetle (translated astroid pedal)](https://mathcurve.com/courbes2d.gb/scarabee/scarabee.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Besace (oblique Viviani projection) — `besace-viviani`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=\frac{\sqrt{2} a \left(\sin{\left(t \right)} \cos{\left(t \right)} + \cos^{2}{\left(t \right)}\right)}{2}\quad y=a \sin{\left(t \right)}$$

`x = a*(cos(t)**2+cos(t)*sin(t))/sqrt(2); y = a*sin(t)`

Display intervals: [0, 2*pi].

**Domain:** Full periodic chart, horizontal projection at 45 degrees.

**Geometry:** Projection of a Viviani curve onto a plane parallel to its cylinder axis; a specific besace member.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Besace (oblique Viviani projection)](https://mathcurve.com/courbes2d.gb/besace/besace.shtml).

Specific projection constructed from the geometric definition.

---

### Circular mirror anamorphosis (normal-reflected circle) — `circular-mirror-anamorphosis`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=\frac{a \left(2 - \frac{\sqrt{\left(\cos{\left(t \right)} + 2\right)^{2} + \sin^{2}{\left(t \right)}}}{4}\right) \left(\cos{\left(t \right)} + 2\right)}{\sqrt{\left(\cos{\left(t \right)} + 2\right)^{2} + \sin^{2}{\left(t \right)}}}\quad y=\frac{a \left(2 - \frac{\sqrt{\left(\cos{\left(t \right)} + 2\right)^{2} + \sin^{2}{\left(t \right)}}}{4}\right) \sin{\left(t \right)}}{\sqrt{\left(\cos{\left(t \right)} + 2\right)^{2} + \sin^{2}{\left(t \right)}}}$$

`x = a*(2-sqrt((2+cos(t))**2+sin(t)**2)/4)*(2+cos(t))/sqrt((2+cos(t))**2+sin(t)**2); y = a*(2-sqrt((2+cos(t))**2+sin(t)**2)/4)*sin(t)/sqrt((2+cos(t))**2+sin(t)**2)`

Display intervals: [0, 2*pi].

**Domain:** One radial projection onto the circular mirror; input circle avoids the origin. Second definition (normal reflection), not optical perspective.

**Geometry:** Map each source point P to 2a P/|P|−P, using the nearest normal projection on the mirror.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Circular mirror anamorphosis (normal-reflected circle)](https://mathcurve.com/courbes2d.gb/anamorphose/anamorphose.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Constant-width harmonic oval — `constant-width-harmonic`

**Parameters:** `a=2` (a>8*abs(b)), `b=0.15` (abs(b)<a/8).

**Parametric (canonical):**

$$x=3 b \sin{\left(t \right)} \sin{\left(3 t \right)} + \left(a + b \cos{\left(3 t \right)}\right) \cos{\left(t \right)}\quad y=- 3 b \sin{\left(3 t \right)} \cos{\left(t \right)} + \left(a + b \cos{\left(3 t \right)}\right) \sin{\left(t \right)}$$

`x = (a+b*cos(3*t))*cos(t)+3*b*sin(3*t)*sin(t); y = (a+b*cos(3*t))*sin(t)-3*b*sin(3*t)*cos(t)`

Display intervals: [0, 2*pi].

**Domain:** Support function h=a+b cos(3t), positive radius of curvature a-8b cos(3t).

**Geometry:** Strictly convex oval of constant width 2a.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Constant-width harmonic oval](https://mathcurve.com/courbes2d.gb/largeur%20constante/largeur%20constante.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Cyclic curve (concentric circle envelope) — `cyclic-concentric-envelope`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=\frac{3 a \cos{\left(t \right)}}{2}\quad y=\frac{3 a \sin{\left(t \right)}}{2}$$

`x = 3*a*cos(t)/2; y = 3*a*sin(t)/2`

Display intervals: [0, 2*pi].

**Domain:** Circle of centers radius a; moving circle radius a/2 and fixed inversion power 3a²/4. Outer envelope chart; inner component also exists.

**Geometry:** The envelopes have radii 3a/2 and a/2; inversion swaps them.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Cyclic curve (concentric circle envelope)](https://mathcurve.com/courbes2d.gb/cyclic/cyclic.shtml).

Exact outer component of a two-component envelope; the inner component is not parametrized here.

---

### Double-heart (internally tangent circles median branch) — `double-heart-tangent-circles`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \cos{\left(t \right)}\quad y=\frac{a \left(\sqrt{4 - \left(\cos{\left(t \right)} - 1\right)^{2}} + \sin{\left(t \right)}\right)}{2}$$

`x = a*cos(t); y = a*(sin(t)+sqrt(4-(cos(t)-1)**2))/2`

Display intervals: [0.02, pi-.02].

**Domain:** Circle centers (0,0),(a,0), radii a,2a; upper-upper median branch with tangency endpoint excluded.

**Geometry:** Average the ordinates of two internally tangent circles over their shared abscissa interval.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Double-heart (internally tangent circles median branch)](https://mathcurve.com/courbes2d.gb/doublecoeur/doublecoeur.shtml).

Explicit subexample of the tangent-circle polyzomal construction, not a transcription of the original quartic.

---

### Evolute of an ellipse — `evolute-ellipse`

**Parameters:** `a=2` (a>b>0), `b=1` (0<b<a).

**Parametric (canonical):**

$$x=\frac{\left(a^{2} - b^{2}\right) \cos^{3}{\left(t \right)}}{a}\quad y=\frac{\left(- a^{2} + b^{2}\right) \sin^{3}{\left(t \right)}}{b}$$

`x = (a**2-b**2)*cos(t)**3/a; y = (b**2-a**2)*sin(t)**3/b`

Display intervals: [0, 2*pi].

**Domain:** a>b>0.

**Geometry:** Locus of curvature centers; four cusps.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Evolute of an ellipse](https://mathcurve.com/courbes2d.gb/developpee/developpee.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Fish curve (oblique Viviani projection) — `fish-viviani-projection`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=\frac{\sqrt{2} a \left(2 \sin{\left(t \right)} + \cos{\left(2 t \right)} + 1\right)}{2}\quad y=a \sin{\left(2 t \right)}$$

`x = a*(1+cos(2*t)+2*sin(t))/sqrt(2); y = a*sin(2*t)`

Display intervals: [0, 2*pi].

**Domain:** Orthogonal projection onto the plane spanned by the y-axis and (1,0,1)/sqrt(2).

**Geometry:** An explicit member of the fish-curve projection family, not a universal projective algorithm.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Fish curve (oblique Viviani projection)](https://mathcurve.com/courbes2d.gb/poisson/poisson.shtml).

Specific independently derived example of the referenced construction or family; not a general operator.

---

### Gaichenkov (uniformly translating line example) — `gaichenkov-translating-line`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a t\quad y=\frac{a \left(t \sqrt{t^{2} - 1} - \operatorname{acosh}{\left(t \right)}\right)}{2}$$

`x = a*t; y = a*(t*sqrt(t*t-1)-acosh(t))/2`

Display intervals: [1, 4].

**Domain:** Uniform line translation along x; t≥1; speed at t is a t. Bounded example of the second construction on the source page.

**Geometry:** Integrate dy/dt=a sqrt(t²−1). Scalar acceleration is constant; the uniformly rotating original problem is distinct.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Gaichenkov (uniformly translating line example)](https://mathcurve.com/courbes2d.gb/gaichenkov/gaichenkov.shtml).

Second, translating-line construction; the rotating initial-value problem remains unimplemented.

---

### Glissette (point on a sliding rod) — `glissette-ellipse-rod`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=2 a \cos{\left(t \right)}\quad y=a \sin{\left(t \right)}$$

`x = 2*a*cos(t); y = a*sin(t)`

Display intervals: [0, 2*pi].

**Domain:** Rod endpoints slide on orthogonal coordinate axes, rod length 3a; point divides the rod in ratio 1:2.

**Geometry:** The two track constraints and fixed rod length give an ellipse.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Glissette (point on a sliding rod)](https://mathcurve.com/courbes2d.gb/glissette/glissette.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Holditch curve (ellipse chord midpoint) — `holditch-ellipse`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=- 4 a \sqrt{\frac{- \frac{\sin^{2}{\left(t \right)}}{4} - \frac{\cos^{2}{\left(t \right)}}{16} + 1}{4 \sin^{2}{\left(t \right)} + \cos^{2}{\left(t \right)}}} \sin{\left(t \right)}\quad y=a \sqrt{\frac{- \frac{\sin^{2}{\left(t \right)}}{4} - \frac{\cos^{2}{\left(t \right)}}{16} + 1}{4 \sin^{2}{\left(t \right)} + \cos^{2}{\left(t \right)}}} \cos{\left(t \right)}$$

`x = -4*a*sin(t)*sqrt((1-cos(t)**2/16-sin(t)**2/4)/(4*sin(t)**2+cos(t)**2)); y = a*cos(t)*sqrt((1-cos(t)**2/16-sin(t)**2/4)/(4*sin(t)**2+cos(t)**2))`

Display intervals: [0, 2*pi].

**Domain:** Ellipse semiaxes 2a,a; chord length a. Both endpoints exist at every direction.

**Geometry:** The midpoint of a fixed-length chord sliding around an ellipse.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Holditch curve (ellipse chord midpoint)](https://mathcurve.com/courbes2d.gb/holditch/holditch.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Inversion of a centred ellipse — `inverse-ellipse`

**Parameters:** `a=2` (positive), `b=1` (positive), `q=1.5` (positive).

**Parametric (canonical):**

$$x=\frac{a q^{2} \cos{\left(t \right)}}{a^{2} \cos^{2}{\left(t \right)} + b^{2} \sin^{2}{\left(t \right)}}\quad y=\frac{b q^{2} \sin{\left(t \right)}}{a^{2} \cos^{2}{\left(t \right)} + b^{2} \sin^{2}{\left(t \right)}}$$

`x = q**2*a*cos(t)/(a**2*cos(t)**2+b**2*sin(t)**2); y = q**2*b*sin(t)/(a**2*cos(t)**2+b**2*sin(t)**2)`

Display intervals: [0, 2*pi].

**Implicit:**

$$- q^{4} \left(\frac{y^{2}}{b^{2}} + \frac{x^{2}}{a^{2}}\right) + \left(x^{2} + y^{2}\right)^{2}=0$$

`(x**2+y**2)**2-q**4*(x**2/a**2+y**2/b**2) = 0`

Plot bounds: [-5, 5, -5, 5]; relation: algebraic_consequence.

**Domain:** a,b,q>0. The ellipse avoids the inversion pole; the polynomial includes an extraneous origin.

**Geometry:** Constructed using I(P)=q²P/|P|², not a general inversion tool.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Inversion of a centred ellipse](https://mathcurve.com/courbes2d.gb/inverse/inverse.shtml).

Specific independently derived example of the referenced construction; not a general operator.

---

### Joukowski image of an offset circle — `joukowski-circle`

**Parameters:** `a=1` (positive), `b=2` (b!=c), `c=0.5` (positive).

**Parametric (canonical):**

$$x=\frac{a^{2} \left(b \cos{\left(t \right)} + c\right)}{b^{2} \sin^{2}{\left(t \right)} + \left(b \cos{\left(t \right)} + c\right)^{2}} + b \cos{\left(t \right)} + c\quad y=- \frac{a^{2} b \sin{\left(t \right)}}{b^{2} \sin^{2}{\left(t \right)} + \left(b \cos{\left(t \right)} + c\right)^{2}} + b \sin{\left(t \right)}$$

`x = c+b*cos(t)+a**2*(c+b*cos(t))/((c+b*cos(t))**2+(b*sin(t))**2); y = b*sin(t)-a**2*b*sin(t)/((c+b*cos(t))**2+(b*sin(t))**2)`

Display intervals: [0, 2*pi].

**Domain:** Input circle avoids the origin when b is unequal to c.

**Geometry:** Image under w=z+a²/z; example of a conformal-map construction.

**Capabilities:** domain-filter.

**Presets:** default.

**Reference:** [MathCurve — Joukowski image of an offset circle](https://mathcurve.com/courbes2d.gb/joukowski/joukowski.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Median of two trigonometric graphs — `median-wave-graphs`

**Parameters:** `a=1` (positive).

**Explicit (canonical):**

$$y=\frac{a \left(\sin{\left(x \right)} + \cos{\left(2 x \right)}\right)}{2}$$

`y = a*(sin(x)+cos(2*x))/2`

Display intervals: [-2*pi, 2*pi].

**Domain:** Vertical correspondence at equal x.

**Geometry:** Midpoints between y=a sin(x) and y=a cos(2x); an explicit example, not a general curve-matching solver.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Median of two trigonometric graphs](https://mathcurve.com/courbes2d.gb/mediane/mediane.shtml).

Specific independently derived example of the referenced construction; not a general operator.

---

### Negative pedal of an ellipse — `negative-pedal-ellipse`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=\frac{a \left(7 \sin^{2}{\left(t \right)} + 4 \cos^{2}{\left(t \right)}\right) \cos{\left(t \right)}}{2}\quad y=a \left(\sin^{2}{\left(t \right)} - 2 \cos^{2}{\left(t \right)}\right) \sin{\left(t \right)}$$

`x = a*cos(t)*(4*cos(t)**2+7*sin(t)**2)/2; y = a*sin(t)*(sin(t)**2-2*cos(t)**2)`

Display intervals: [0, 2*pi].

**Domain:** Ellipse semiaxes 2a,a; pole at center. Envelope chart includes cusp limits.

**Geometry:** Envelope of the lines through the ellipse points perpendicular to their radial vectors.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Negative pedal of an ellipse](https://mathcurve.com/courbes2d.gb/antipodaire/antipodaire.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Orthotomic of an ellipse — `orthotomic-ellipse`

**Parameters:** `a=2` (positive), `b=1` (positive).

**Parametric (canonical):**

$$x=\frac{2 a b^{2} \cos{\left(t \right)}}{a^{2} \sin^{2}{\left(t \right)} + b^{2} \cos^{2}{\left(t \right)}}\quad y=\frac{2 a^{2} b \sin{\left(t \right)}}{a^{2} \sin^{2}{\left(t \right)} + b^{2} \cos^{2}{\left(t \right)}}$$

`x = 2*a*b**2*cos(t)/(b**2*cos(t)**2+a**2*sin(t)**2); y = 2*a**2*b*sin(t)/(b**2*cos(t)**2+a**2*sin(t)**2)`

Display intervals: [0, 2*pi].

**Domain:** Pole at the center; both semiaxes positive.

**Geometry:** Reflection of the origin in each tangent line, equal to twice the pedal vector.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Orthotomic of an ellipse](https://mathcurve.com/courbes2d.gb/orthotomic/orthotomic.shtml).

Specific independently derived example of the referenced construction or family; not a general operator.

---

### Pedal of an ellipse (central pole) — `pedal-ellipse`

**Parameters:** `a=2` (positive), `b=1` (positive).

**Parametric (canonical):**

$$x=\frac{a b^{2} \cos{\left(t \right)}}{a^{2} \sin^{2}{\left(t \right)} + b^{2} \cos^{2}{\left(t \right)}}\quad y=\frac{a^{2} b \sin{\left(t \right)}}{a^{2} \sin^{2}{\left(t \right)} + b^{2} \cos^{2}{\left(t \right)}}$$

`x = a*b**2*cos(t)/(b**2*cos(t)**2+a**2*sin(t)**2); y = a**2*b*sin(t)/(b**2*cos(t)**2+a**2*sin(t)**2)`

Display intervals: [0, 2*pi].

**Domain:** Positive semiaxes.

**Geometry:** Foot of the perpendicular from the origin to each ellipse tangent.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Pedal of an ellipse (central pole)](https://mathcurve.com/courbes2d.gb/podaire/podaire.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Radial of an ellipse — `radial-ellipse`

**Parameters:** `a=2` (positive), `b=1` (positive).

**Parametric (canonical):**

$$x=\frac{\left(- a^{2} \sin^{2}{\left(t \right)} - b^{2} \cos^{2}{\left(t \right)}\right) \cos{\left(t \right)}}{a}\quad y=\frac{\left(- a^{2} \sin^{2}{\left(t \right)} - b^{2} \cos^{2}{\left(t \right)}\right) \sin{\left(t \right)}}{b}$$

`x = -(a**2*sin(t)**2+b**2*cos(t)**2)*cos(t)/a; y = -(a**2*sin(t)**2+b**2*cos(t)**2)*sin(t)/b`

Display intervals: [0, 2*pi].

**Domain:** Positive semiaxes, full periodic chart.

**Geometry:** Radius-of-curvature vectors of the ellipse translated to the origin.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Radial of an ellipse](https://mathcurve.com/courbes2d.gb/radiale/radiale.shtml).

Specific independently derived example of the referenced construction; not a general operator.

---

### Slider-crank midpoint (inline example) — `slider-crank-midpoint`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(\frac{\sqrt{4 - \sin^{2}{\left(t \right)}}}{2} + \cos{\left(t \right)}\right)\quad y=\frac{a \sin{\left(t \right)}}{2}$$

`x = a*(cos(t)+sqrt(4-sin(t)**2)/2); y = a*sin(t)/2`

Display intervals: [0, 2*pi].

**Domain:** Crank radius a, connecting rod length 2a; slider constrained to the x-axis on the positive-root branch.

**Geometry:** Midpoint of the connecting rod; geometry derived from the fixed rod length.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Slider-crank midpoint (inline example)](https://mathcurve.com/courbes2d.gb/bielledeberard/bielledeberard.shtml).

Specific independently derived example of the referenced construction; not a general operator.

---

### Swimming dog curve (equal current and swimming speeds) — `swimming-dog-equal-speed`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a t\quad y=\frac{a \left(1 - t^{2}\right)}{2}$$

`x = a*t; y = a*(1-t**2)/2`

Display intervals: [0.05, 3].

**Domain:** Positive horizontal branch truncated before the beacon at the origin; equal swimming and current speeds.

**Geometry:** Trajectory solves dy/dx=(y−sqrt(x²+y²))/x for motion toward the origin in upward uniform current.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Swimming dog curve (equal current and swimming speeds)](https://mathcurve.com/courbes2d.gb/nageur/nageur.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Toroid (outer offset of an ellipse) — `toroid-ellipse-outward`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(2 \cos{\left(t \right)} + \frac{\cos{\left(t \right)}}{3 \sqrt{4 \sin^{2}{\left(t \right)} + \cos^{2}{\left(t \right)}}}\right)\quad y=a \left(\sin{\left(t \right)} + \frac{2 \sin{\left(t \right)}}{3 \sqrt{4 \sin^{2}{\left(t \right)} + \cos^{2}{\left(t \right)}}}\right)$$

`x = a*(2*cos(t)+cos(t)/(3*sqrt(cos(t)**2+4*sin(t)**2))); y = a*(sin(t)+2*sin(t)/(3*sqrt(cos(t)**2+4*sin(t)**2)))`

Display intervals: [0, 2*pi].

**Domain:** Ellipse semiaxes 2a,a. Outward normal offset a/3, regular closed outer component.

**Geometry:** A parallel curve of the ellipse, with the inward and cusp-forming components left outside this example.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Toroid (outer offset of an ellipse)](https://mathcurve.com/courbes2d.gb/toroid/toroid.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Torpedo curve (three circular motions) — `torpedo-three-motions`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=\frac{a \left(2 \cos{\left(t \right)} + \cos{\left(2 t \right)}\right)}{3}\quad y=\frac{a \sin{\left(2 t \right)}}{3}$$

`x = a*(2*cos(t)+cos(2*t))/3; y = a*sin(2*t)/3`

Display intervals: [0, 2*pi].

**Domain:** Three equal-radius circular motions with angular speeds 1, −1, 2 and a common initial phase.

**Geometry:** Their centroid traces a torpedo-type curve; this independently fixes the phases in the construction.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Torpedo curve (three circular motions)](https://mathcurve.com/courbes2d.gb/torpille/torpille.shtml).

Explicit equal-radius, common-phase member of the circular-motion construction.

---

### Watt linkage (one radial branch) — `watt-linkage-branch`

**Parameters:** `a=1` (positive).

**Polar (canonical):**

$$r=a \sqrt{9 - \left(\sqrt{2.25 - \cos^{2}{\left(\theta \right)}} + \sin{\left(\theta \right)}\right)^{2}}$$

`r = a*sqrt(9-(sin(theta)+sqrt(2.25-cos(theta)**2))**2)`

Display intervals: [0, 2*pi].

**Domain:** Centres distance 2a, circle radii 3a, connecting rod length 3a. One positive radial branch.

**Geometry:** Locus of the midpoint of the rod in a specific linkage regime; other branches are not asserted.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Watt linkage (one radial branch)](https://mathcurve.com/courbes2d.gb/watt/watt.shtml).

Specific independently derived example of the referenced construction; not a general operator.

**Additional formula references:** [1](https://mathworld.wolfram.com/WattsCurve.html).

---

### Zahradnik cissoid (circle and exterior line) — `zahradnik-circle-line`

**Parameters:** `a=1` (positive).

**Polar (canonical):**

$$r=- a \cos{\left(\theta \right)} + \frac{2 a}{\cos{\left(\theta \right)}}$$

`r = 2*a/cos(theta)-a*cos(theta)`

Display intervals: (-pi/2, pi/2).

**Implicit:**

$$a x^{2} - 2 a \left(x^{2} + y^{2}\right) + x \left(x^{2} + y^{2}\right)=0$$

`x*(x**2+y**2)-2*a*(x**2+y**2)+a*x**2 = 0`

Plot bounds: [-5, 5, -5, 5]; relation: algebraic_consequence.

**Domain:** Pole at the origin on a circle of diameter a, line x=2a. Exclude both poles; the algebraic equation adds the origin.

**Geometry:** Difference of line and circle radial distances; a non-dioclean example.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Zahradnik cissoid (circle and exterior line)](https://mathcurve.com/courbes2d.gb/cissoidaledezahradnik/cissoidaledezahradnik.shtml).

Specific independently derived example of the referenced construction or family; not a general operator.

---

## Cycloidal

### Astroid — `astroid`

**Parameters:** `a=2` (positive).

**Parametric (canonical):**

$$x=a \cos^{3}{\left(t \right)}\quad y=a \sin^{3}{\left(t \right)}$$

`x = a*cos(t)**3; y = a*sin(t)**3`

Display intervals: [0, 2*pi].

**Implicit:**

$$27 a^{2} x^{2} y^{2} + \left(- a^{2} + x^{2} + y^{2}\right)^{3}=0$$

`(x**2+y**2-a**2)**3+27*a**2*x**2*y**2 = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** t modulo 2*pi.

**Geometry:** Four ordinary cusps at t=k*pi/2.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Astroid](https://mathcurve.com/courbes2d.gb/astroid/astroid.shtml).

reference entry; independent normalized mathematical definition

---

### Cycloid — `cycloid`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(t - \sin{\left(t \right)}\right)\quad y=a \left(1 - \cos{\left(t \right)}\right)$$

`x = a*(t-sin(t)); y = a*(1-cos(t))`

Display intervals: [0, 2*pi].

**Domain:** t is real; one arch [0,2*pi].

**Geometry:** Cusps at t=2*k*pi; one arch length 8*a; area below arch 3*pi*a**2.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Cycloid](https://mathcurve.com/courbes2d.gb/cycloid/cycloid.shtml).

reference entry; independent normalized mathematical definition

---

### Deltoid — `deltoid`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(2 \cos{\left(t \right)} + \cos{\left(2 t \right)}\right)\quad y=a \left(2 \sin{\left(t \right)} - \sin{\left(2 t \right)}\right)$$

`x = a*(2*cos(t)+cos(2*t)); y = a*(2*sin(t)-sin(2*t))`

Display intervals: [0, 2*pi].

**Domain:** t modulo 2*pi.

**Geometry:** Three cusps at t=2*k*pi/3.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Deltoid](https://mathcurve.com/courbes2d.gb/deltoid/deltoid.shtml).

reference entry; independent normalized mathematical definition

---

### Epicycloid — `epicycloid`

**Parameters:** `a=1` (positive), `n=3` (integer >=1).

**Parametric (canonical):**

$$x=a \left(\left(n + 1\right) \cos{\left(t \right)} - \cos{\left(t \left(n + 1\right) \right)}\right)\quad y=a \left(\left(n + 1\right) \sin{\left(t \right)} - \sin{\left(t \left(n + 1\right) \right)}\right)$$

`x = a*((n+1)*cos(t)-cos((n+1)*t)); y = a*((n+1)*sin(t)-sin((n+1)*t))`

Display intervals: [0, 2*pi].

**Domain:** Rolling radius a; fixed radius n*a; integer n.

**Geometry:** n cusps; n=1 cardioid up to translation/reflection; n=2 nephroid.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Epicycloid](https://mathcurve.com/courbes2d.gb/epicycloid/epicycloid.shtml).

reference entry; independent normalized mathematical definition

---

### Epitrochoid — `epitrochoid`

**Parameters:** `a=1` (positive), `n=3` (integer >=1), `d=0.5` (nonnegative).

**Parametric (canonical):**

$$x=a \left(n + 1\right) \cos{\left(t \right)} - d \cos{\left(t \left(n + 1\right) \right)}\quad y=a \left(n + 1\right) \sin{\left(t \right)} - d \sin{\left(t \left(n + 1\right) \right)}$$

`x = a*(n+1)*cos(t)-d*cos((n+1)*t); y = a*(n+1)*sin(t)-d*sin((n+1)*t)`

Display intervals: [0, 2*pi].

**Domain:** Integer fixed/rolling radius ratio n, offset d>=0.

**Geometry:** d=a epicycloid; d>a may produce loops.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Epitrochoid](https://mathcurve.com/courbes2d.gb/epitrochoid/epitrochoid.shtml).

reference entry; independent normalized mathematical definition

---

### Hypocycloid — `hypocycloid`

**Parameters:** `a=1` (positive), `n=4` (integer >=3).

**Parametric (canonical):**

$$x=a \left(\left(n - 1\right) \cos{\left(t \right)} + \cos{\left(t \left(n - 1\right) \right)}\right)\quad y=a \left(\left(n - 1\right) \sin{\left(t \right)} - \sin{\left(t \left(n - 1\right) \right)}\right)$$

`x = a*((n-1)*cos(t)+cos((n-1)*t)); y = a*((n-1)*sin(t)-sin((n-1)*t))`

Display intervals: [0, 2*pi].

**Domain:** Rolling radius a, fixed radius n*a; n integer >=3; n=2 degenerates to segment and is excluded.

**Geometry:** n cusps; n=3 deltoid, n=4 astroid.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Hypocycloid](https://mathcurve.com/courbes2d.gb/hypocycloid/hypocycloid.shtml).

reference entry; independent normalized mathematical definition

---

### Hypotrochoid — `hypotrochoid`

**Parameters:** `a=1` (positive), `n=5` (integer >=3), `d=1.6` (nonnegative).

**Parametric (canonical):**

$$x=a \left(n - 1\right) \cos{\left(t \right)} + d \cos{\left(t \left(n - 1\right) \right)}\quad y=a \left(n - 1\right) \sin{\left(t \right)} - d \sin{\left(t \left(n - 1\right) \right)}$$

`x = a*(n-1)*cos(t)+d*cos((n-1)*t); y = a*(n-1)*sin(t)-d*sin((n-1)*t)`

Display intervals: [0, 2*pi].

**Domain:** Integer radius ratio n>=3; d>=0.

**Geometry:** d=a hypocycloid; d offset varies loop geometry.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Hypotrochoid](https://mathcurve.com/courbes2d.gb/hypotrochoid/hypotrochoid.shtml).

reference entry; independent normalized mathematical definition

---

### Nephroid — `nephroid`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(3 \cos{\left(t \right)} - \cos{\left(3 t \right)}\right)\quad y=a \left(3 \sin{\left(t \right)} - \sin{\left(3 t \right)}\right)$$

`x = a*(3*cos(t)-cos(3*t)); y = a*(3*sin(t)-sin(3*t))`

Display intervals: [0, 2*pi].

**Implicit:**

$$- 108 a^{4} y^{2} + \left(- 4 a^{2} + x^{2} + y^{2}\right)^{3}=0$$

`(x**2+y**2-4*a**2)**3-108*a**4*y**2 = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** t modulo 2*pi.

**Geometry:** Two cusps at t=0,pi.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Nephroid](https://mathcurve.com/courbes2d.gb/nephroid/nephroid.shtml).

reference entry; independent normalized mathematical definition

---

### Trochoid — `trochoid`

**Parameters:** `a=1` (positive), `b=1.4` (positive).

**Parametric (canonical):**

$$x=a t - b \sin{\left(t \right)}\quad y=a - b \cos{\left(t \right)}$$

`x = a*t-b*sin(t); y = a-b*cos(t)`

Display intervals: [-2*pi, 4*pi].

**Domain:** t is real.

**Geometry:** b<a curtate; b=a ordinary cycloid; b>a prolate loops.

**Capabilities:** standard expressions and plotting.

**Presets:** Curtate {"b": 0.6}; Cycloid {"b": 1}; Prolate {"b": 1.4}.

**Reference:** [MathCurve — Trochoid](https://mathcurve.com/courbes2d.gb/trochoid/trochoid.shtml).

reference entry; independent normalized mathematical definition

---

## Derived

### Involute of a circle — `circle-involute`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(t \sin{\left(t \right)} + \cos{\left(t \right)}\right)\quad y=a \left(- t \cos{\left(t \right)} + \sin{\left(t \right)}\right)$$

`x = a*(cos(t)+t*sin(t)); y = a*(sin(t)-t*cos(t))`

Display intervals: [0, 4*pi].

**Domain:** t>=0 for one unwinding branch; full signed extension optional.

**Geometry:** Stationary endpoint t=0; curvature radius a*t for t>0.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Involute of a circle](https://mathcurve.com/courbes2d.gb/developpantedecercle/developpantedecercle.shtml).

reference entry; independent normalized mathematical definition

---

## Design

### Uniform cubic spline (one segment) — `uniform-cubic-spline-segment`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a t\quad y=\frac{a \left(- 2 t^{3} + 3 t^{2} - 3 t + 1\right)}{6}$$

`x = a*t; y = a*(1-3*t+3*t**2-2*t**3)/6`

Display intervals: [0, 1].

**Domain:** One uniform cubic B-spline polynomial segment; fixed control polygon.

**Geometry:** Illustrative segment, not a general spline editor.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Uniform cubic spline (one segment)](https://mathcurve.com/courbes2d.gb/spline/spline.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

## Differential-Equation

### Alysoid (parabolic Mannheim example) — `alysoid-parabolic-mannheim`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(2 t - \tan{\left(t \right)}\right)\quad y=- 2 a \log{\left(\cos{\left(t \right)} \right)}$$

`x = a*(2*t-tan(t)); y = -2*a*log(cos(t))`

Display intervals: [-1.35, 1.35].

**Domain:** Regular finite interval inside (-pi/2,pi/2); arclength from the vertex is s=a*tan(t).

**Geometry:** Curvature radius R=(a²+s²)/(2a). Unrolling along a line sends the center of curvature to a parabola; distinct from the catenary.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Alysoid (parabolic Mannheim example)](https://mathcurve.com/courbes2d.gb/alysoid/alysoid.shtml).

Specific independently derived example of the referenced construction or family; not a general operator.

---

### Clinoid (asymmetric exponential sum) — `clinoid`

**Parameters:** `a=1` (positive), `b=2` (positive), `c=-0.5` (any real).

**Explicit (canonical):**

$$y=b e^{\frac{x}{a}} + c e^{- \frac{x}{a}}$$

`y = b*exp(x/a)+c*exp(-x/a)`

Display intervals: [-3*a, 3*a].

**Domain:** a is a positive horizontal scale, b>0 and c is any real weight.

**Geometry:** Solves y″=y/a². Positive, zero and negative c give catenary, exponential and hyperbolic-sine regimes respectively.

**Capabilities:** standard expressions and plotting.

**Presets:** Symmetric {"b": 1, "c": 1}; Exponential {"c": 0}.

**Reference:** [MathCurve — Clinoid (asymmetric exponential sum)](https://mathcurve.com/courbes2d.gb/clinoid/clinoid.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Straight-line pursuit (equal speeds) — `equal-speed-pursuit`

**Parameters:** `a=1` (positive).

**Explicit (canonical):**

$$y=- \frac{a \log{\left(\frac{x}{a} \right)}}{2} + \frac{- a^{2} + x^{2}}{4 a}$$

`y = (x**2-a**2)/(4*a)-a*log(x/a)/2`

Display intervals: [a/100, a].

**Domain:** Pursuer begins at (a,0), target at (0,0), target moves along positive y; x decreases towards zero.

**Geometry:** Solves the equal-speed pursuit ODE x y″=sqrt(1+y′²), y(a)=y′(a)=0. The infinite tail is not included.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Straight-line pursuit (equal speeds)](https://mathcurve.com/courbes2d.gb/poursuite/poursuite.shtml).

Specific independently derived example of the referenced construction; not a general operator.

---

## Elementary

### Straight line — `line`

**Parameters:** `m=1` (any real), `b=0` (any real).

**Explicit (canonical):**

$$y=b + m x$$

`y = m*x+b`

Display intervals: [-5, 5].

**Implicit:**

$$- b - m x + y=0$$

`y-m*x-b = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** x is real; nonvertical form.

**Geometry:** Constant tangent; curvature zero.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Straight line](https://mathcurve.com/courbes2d.gb/droite/droite.shtml).

reference entry; independent normalized mathematical definition

---

## Fractal

### Blancmange curve (four-term approximation) — `takagi-finite`

**Parameters:** none.

**Explicit (canonical):**

$$y=\left|{x - \left\lfloor{x + 0.5}\right\rfloor}\right| + \frac{\left|{2 x - \left\lfloor{2 x + 0.5}\right\rfloor}\right|}{2} + \frac{\left|{4 x - \left\lfloor{4 x + 0.5}\right\rfloor}\right|}{4} + \frac{\left|{8 x - \left\lfloor{8 x + 0.5}\right\rfloor}\right|}{8}$$

`y = abs(x-floor(x+0.5))+abs(2*x-floor(2*x+0.5))/2+abs(4*x-floor(4*x+0.5))/4+abs(8*x-floor(8*x+0.5))/8`

Display intervals: [0, 1].

**Domain:** Finite four-term sum of distances to nearest integers.

**Geometry:** Piecewise-linear approximant, not the infinite Takagi function.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Blancmange curve (four-term approximation)](https://mathcurve.com/fractals/blancmanger/blancmanger.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

## Intrinsic

### Euler / Cornu spiral — `cornu-spiral`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a C\left(t\right)\quad y=a S\left(t\right)$$

`x = a*fresnelc(t); y = a*fresnels(t)`

Display intervals: [-3, 3].

**Domain:** Finite normalized Fresnel interval [-3,3] inside the native bounded special-function domain [-8,8].

**Geometry:** Normalized Fresnel integrals evaluated by bounded native binary64 quadrature; not an asymptotic or complex backend.

**Capabilities:** native-special-functions.

**Presets:** default.

**Reference:** [MathCurve — Euler / Cornu spiral](https://mathcurve.com/courbes2d.gb/cornu/cornu.shtml).

reference entry; independent normalized mathematical definition

---

## Parametric

### Lissajous figure — `lissajous`

**Parameters:** `a=2` (positive), `b=1.5` (positive), `m=3` (integer >=1), `n=2` (integer >=1), `delta=0.5` (any real).

**Parametric (canonical):**

$$x=a \sin{\left(\delta + m t \right)}\quad y=b \sin{\left(n t \right)}$$

`x = a*sin(m*t+delta); y = b*sin(n*t)`

Display intervals: [0, 2*pi].

**Domain:** Positive integer frequencies; [0,2*pi] guaranteed period, may retrace or have smaller period.

**Geometry:** Crossings and tangencies depend on frequency and phase.

**Capabilities:** standard expressions and plotting.

**Presets:** 3:2 {"m": 3, "n": 2, "delta": 0}; 5:4 {"m": 5, "n": 4, "delta": 0.4}.

**Reference:** [MathCurve — Lissajous figure](https://mathcurve.com/courbes2d.gb/lissajous/lissajous.shtml).

reference entry; independent normalized mathematical definition

---

## Polar

### Brocard transformation (two-fold focal ellipse) — `brocard-conic-two`

**Parameters:** `a=1` (positive).

**Polar (canonical):**

$$r=\frac{a}{\frac{\cos{\left(2 \theta \right)}}{2} + 1}$$

`r = a/(1+cos(2*theta)/2)`

Display intervals: [0, 2*pi].

**Domain:** Positive radius, eccentricity 1/2, angular division by two and both rotated copies.

**Geometry:** Apply the angular fan transformation to a focal ellipse and duplicate by rotation through pi.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Brocard transformation (two-fold focal ellipse)](https://mathcurve.com/courbes2d.gb/brocard/brocard.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Cardioid — `cardioid`

**Parameters:** `a=2` (positive).

**Polar (canonical):**

$$r=a \left(\cos{\left(\theta \right)} + 1\right)$$

`r = a*(1+cos(theta))`

Display intervals: [0, 2*pi].

**Implicit:**

$$- a^{2} \left(x^{2} + y^{2}\right) + \left(- a x + x^{2} + y^{2}\right)^{2}=0$$

`(x**2+y**2-a*x)**2-a**2*(x**2+y**2) = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** theta modulo 2*pi.

**Geometry:** One cusp at theta=pi; area 3*pi*a**2/2.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Cardioid](https://mathcurve.com/courbes2d.gb/cardioid/cardioid.shtml).

reference entry; independent normalized mathematical definition

---

### Catalan roulette curve — `catalan-roulette`

**Parameters:** `a=1` (positive).

**Polar (canonical):**

$$r=\frac{a}{1 - \theta^{2}}$$

`r = a/(1-theta**2)`

Display intervals: [-6, -1), (-1, 1), (1, 6].

**Domain:** Three separated bounded signed-radius intervals; poles at ±1 are excluded.

**Geometry:** Evolute of the tractrix spiral and inverse roulette for a circle tangent to its base.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Catalan roulette curve](https://mathcurve.com/courbes2d.gb/catalan/catalan.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

**Additional formula references:** [1](https://mathworld.wolfram.com/CatalanCurve.html).

---

### Cayley sextic — `cayley-sextic`

**Parameters:** `a=3` (positive).

**Polar (canonical):**

$$r=a \cos^{3}{\left(\frac{\theta}{3} \right)}$$

`r = a*cos(theta/3)**3`

Display intervals: [-3*pi/2, 3*pi/2].

**Domain:** One traversal over [-3*pi/2,3*pi/2]; signed-radius convention.

**Geometry:** Cusp at origin; other intersections are to be analyzed by kernel.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Cayley sextic](https://mathcurve.com/courbes2d.gb/cayleysextic/cayleysextic.shtml).

reference entry; independent normalized mathematical definition

---

### Cochleoid — `cochleoid`

**Parameters:** `a=2` (positive).

**Polar (canonical):**

$$r=a \operatorname{sinc}{\left(\theta \right)}$$

`r = a*sinc(theta)`

Display intervals: [-8*pi, 8*pi].

**Domain:** theta is real; sinc(theta)=sin(theta)/theta, with sinc(0)=1.

**Geometry:** Multiple passages through origin at nonzero integer multiples of pi.

**Capabilities:** sinc-removable-limit.

**Presets:** default.

**Reference:** [MathCurve — Cochleoid](https://mathcurve.com/courbes2d.gb/cochleoid/cochleoid.shtml).

reference entry; independent normalized mathematical definition

---

### Cyclic harmonic (conchoid of a rose) — `cyclic-harmonic`

**Parameters:** `a=1` (positive), `b=2` (positive), `n=3` (integer >=1).

**Polar (canonical):**

$$r=a + b \cos{\left(n \theta \right)}$$

`r = a+b*cos(n*theta)`

Display intervals: [0, 2*pi].

**Domain:** Integer n; signed radius, one complete turn.

**Geometry:** Radial translation of a sinusoidal rose.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Cyclic harmonic (conchoid of a rose)](https://mathcurve.com/courbes2d.gb/conchoidderosace/conchoidderosace.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Dürer folium — `durer-folium`

**Parameters:** `a=1` (positive).

**Polar (canonical):**

$$r=a \sin{\left(\frac{\theta}{2} \right)}$$

`r = a*sin(theta/2)`

Display intervals: [0, 4*pi].

**Implicit:**

$$a^{4} y^{2} - 4 a^{2} \left(x^{2} + y^{2}\right)^{2} + 4 \left(x^{2} + y^{2}\right)^{3}=0$$

`a**4*y**2+4*(x**2+y**2)**3-4*a**2*(x**2+y**2)**2 = 0`

Plot bounds: [-5, 5, -5, 5]; relation: equivalent.

**Domain:** A 4pi signed-radius interval is used; origin is included.

**Geometry:** Half-angle polar curve, distinct from the pedal folium family.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Dürer folium](https://mathcurve.com/courbes2d.gb/foliumdedurer/foliumdedurer.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

**Additional formula references:** [1](https://mathworld.wolfram.com/DuererFolium.html).

---

### Epispiral (twofold example) — `epispiral-two`

**Parameters:** `a=1` (positive).

**Polar (canonical):**

$$r=\frac{a}{\cos{\left(2 \theta \right)}}$$

`r = a/cos(2*theta)`

Display intervals: (-pi/4, pi/4).

**Domain:** One central sector; poles excluded.

**Geometry:** Secant radial law. Other sectors are related by rotation; complete family not asserted.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Epispiral (twofold example)](https://mathcurve.com/courbes2d.gb/epi/epi.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Freeth nephroid — `freeth-nephroid`

**Parameters:** `a=1` (positive).

**Polar (canonical):**

$$r=a \left(2 \sin{\left(\frac{\theta}{2} \right)} + 1\right)$$

`r = a*(1+2*sin(theta/2))`

Display intervals: [0, 4*pi].

**Domain:** 4pi signed-radius sweep; the two half-angle periods must not be collapsed.

**Geometry:** Strophoid of a circle with pole at its center and fixed point on the circumference.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Freeth nephroid](https://mathcurve.com/courbes2d.gb/freeth/nephroiddefreeth.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

**Additional formula references:** [1](https://mathworld.wolfram.com/FreethsNephroid.html).

---

### Jerabek curve (k=2) — `jerabek-k2`

**Parameters:** `a=1` (positive).

**Polar (canonical):**

$$r=\frac{a \left(2 \cos{\left(\theta \right)} - 1\right)}{2 - \cos{\left(\theta \right)}}$$

`r = a*(2*cos(theta)-1)/(2-cos(theta))`

Display intervals: [0, 2*pi].

**Domain:** Signed radius, fixed ratio OP/OA=2.

**Geometry:** With A=(a,0), P=2a(cos θ,sin θ), M lies on OP and (P−A)⋅(M−A)=0.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Jerabek curve (k=2)](https://mathcurve.com/courbes2d.gb/jerabek/jerabek.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Limaçon of Pascal — `limacon`

**Parameters:** `a=1` (positive), `b=2` (positive).

**Polar (canonical):**

$$r=a + b \cos{\left(\theta \right)}$$

`r = a+b*cos(theta)`

Display intervals: [0, 2*pi].

**Implicit:**

$$- a^{2} \left(x^{2} + y^{2}\right) + \left(- b x + x^{2} + y^{2}\right)^{2}=0$$

`(x**2+y**2-b*x)**2-a**2*(x**2+y**2) = 0`

Plot bounds: [-5, 5, -5, 5]; relation: algebraic_consequence.

**Domain:** theta modulo 2*pi; signed radius allowed.

**Geometry:** a<b inner loop; a=b cusp; a>b no inner loop; implicit consequence may add isolated origin when a>b.

**Capabilities:** standard expressions and plotting.

**Presets:** Inner loop {"a": 1, "b": 2}; Cardioid {"a": 2, "b": 2}; Dimpled {"a": 3, "b": 2}; Convex {"a": 4, "b": 2}.

**Reference:** [MathCurve — Limaçon of Pascal](https://mathcurve.com/courbes2d.gb/limacon/limacon.shtml).

reference entry; independent normalized mathematical definition

---

### Polar rose — `rose`

**Parameters:** `a=2` (positive), `n=4` (integer >= 1).

**Polar (canonical):**

$$r=a \cos{\left(n \theta \right)}$$

`r = a*cos(n*theta)`

Display intervals: [0, pi*(2-Mod(n,2))].

**Domain:** n positive integer; period pi for odd n, 2*pi for even n; signed radius essential.

**Geometry:** Trace n petals for odd n; 2*n for even n; repeated origin is a multibranch point.

**Capabilities:** signed-radius, Mod.

**Presets:** Three petals {"n": 3}; Eight petals {"n": 4}.

**Reference:** [MathCurve — Polar rose](https://mathcurve.com/courbes2d.gb/rosace/rosace.shtml).

reference entry; independent normalized mathematical definition

---

### Sinusoidal spiral (n=3 sector) — `sinusoidal-spiral-three`

**Parameters:** `a=1` (positive).

**Polar (canonical):**

$$r=a \sqrt[3]{\cos{\left(3 \theta \right)}}$$

`r = a*cos(3*theta)**(1/3)`

Display intervals: [-pi/6, pi/6].

**Domain:** One radial sector where cos(3 theta) is nonnegative.

**Geometry:** Real cubic-root radial law; other sectors require explicit branch conventions.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Sinusoidal spiral (n=3 sector)](https://mathcurve.com/courbes2d.gb/spiralesinusoidale/spiralesinusoidale.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

## Spiral

### Archimedean spiral — `archimedean-spiral`

**Parameters:** `a=0.25` (positive).

**Polar (canonical):**

$$r=a \theta$$

`r = a*theta`

Display intervals: [0, 8*pi].

**Domain:** theta>=0 chosen as one outward branch; optional signed extension.

**Geometry:** Equal radial spacing 2*pi*a between turns.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Archimedean spiral](https://mathcurve.com/courbes2d.gb/archimede/archimede.shtml).

reference entry; independent normalized mathematical definition

---

### Fermat spiral — `fermat-spiral`

**Parameters:** `a=0.7` (positive), `s=1` (-1 or 1).

**Polar (canonical):**

$$r=a s \sqrt{\theta}$$

`r = s*a*sqrt(theta)`

Display intervals: [0, 8*pi].

**Domain:** theta>=0; signed branch s=±1; render both to show entire family.

**Geometry:** Both branches share origin; using u=sqrt(theta) gives regular parameter there.

**Capabilities:** standard expressions and plotting.

**Presets:** Opposite branch {"s": -1}.

**Reference:** [MathCurve — Fermat spiral](https://mathcurve.com/courbes2d.gb/fermat/fermatspirale.shtml).

reference entry; independent normalized mathematical definition

---

### Galilean spiral (quadratic-radius case) — `galilean-spiral`

**Parameters:** `a=0.025` (positive).

**Polar (canonical):**

$$r=a \theta^{2}$$

`r = a*theta**2`

Display intervals: [0, 8*pi].

**Domain:** theta>=0 chosen branch; zero radial offset case.

**Geometry:** Quadratic radius growth; derivative vanishes at origin in this parameterization.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Galilean spiral (quadratic-radius case)](https://mathcurve.com/courbes2d.gb/galilee/galilee.shtml).

reference entry; independent normalized mathematical definition

---

### Golden spiral — `golden-spiral`

**Parameters:** `a=1` (positive).

**Polar (canonical):**

$$r=a e^{\frac{2 \theta \log{\left(\frac{1}{2} + \frac{\sqrt{5}}{2} \right)}}{\pi}}$$

`r = a*exp(2*log((1+sqrt(5))/2)*theta/pi)`

Display intervals: [-4*pi, 4*pi].

**Domain:** theta is real.

**Geometry:** Radius multiplies by golden ratio after quarter-turn.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Golden spiral](https://mathcurve.com/courbes2d.gb/logarithmic/spiraledor.shtml).

reference entry; independent normalized mathematical definition

---

### Hyperbolic spiral — `hyperbolic-spiral`

**Parameters:** `a=1` (positive).

**Polar (canonical):**

$$r=\frac{a}{\theta}$$

`r = a/theta`

Display intervals: [0.15, 8*pi].

**Domain:** theta>0 chosen branch; pole at theta=0 excluded.

**Geometry:** As theta→∞, r→0; asymptotic line y=a as theta→0+.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Hyperbolic spiral](https://mathcurve.com/courbes2d.gb/hyperbolic/hyperbolic.shtml).

reference entry; independent normalized mathematical definition

---

### Lituus — `lituus`

**Parameters:** `a=1` (positive), `s=1` (-1 or 1).

**Polar (canonical):**

$$r=\frac{a s}{\sqrt{\theta}}$$

`r = s*a/sqrt(theta)`

Display intervals: [0.1, 8*pi].

**Domain:** theta>0; choose signed branch s=±1.

**Geometry:** Origin approached as theta grows.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Lituus](https://mathcurve.com/courbes2d.gb/lituus/lituus.shtml).

reference entry; independent normalized mathematical definition

---

### Logarithmic spiral — `logarithmic-spiral`

**Parameters:** `a=1` (positive), `b=0.12` (any real, nonzero).

**Polar (canonical):**

$$r=a e^{b \theta}$$

`r = a*exp(b*theta)`

Display intervals: [-4*pi, 4*pi].

**Domain:** theta is real; b nonzero.

**Geometry:** Constant angle between radius and tangent; origin approached asymptotically in one direction; b=0 circle excluded.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Logarithmic spiral](https://mathcurve.com/courbes2d.gb/logarithmic/logarithmic.shtml).

reference entry; independent normalized mathematical definition

---

### Poinsot spiral (sech branch) — `poinsot-sech`

**Parameters:** `a=1` (positive), `b=0.5` (positive).

**Polar (canonical):**

$$r=\frac{a}{\cosh{\left(b \theta \right)}}$$

`r = a/cosh(b*theta)`

Display intervals: [-6*pi, 6*pi].

**Domain:** Finite chart of theta real.

**Geometry:** Radius decays exponentially at large absolute angle.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Poinsot spiral (sech branch)](https://mathcurve.com/courbes2d.gb/poinsot/poinsot.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Tractrix spiral (constant polar tangent) — `tractrix-spiral`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \cos{\left(t \right)} \cos{\left(t - \tan{\left(t \right)} \right)}\quad y=- a \sin{\left(t - \tan{\left(t \right)} \right)} \cos{\left(t \right)}$$

`x = a*cos(t)*cos(tan(t)-t); y = a*cos(t)*sin(tan(t)-t)`

Display intervals: [-1.43, 1.43].

**Domain:** Parameter lies in (-pi/2,pi/2); truncated infinite-turn limit. The point at t=0 is a cuspidal meeting of branches.

**Geometry:** Polar radius a cos(t), angle tan(t)-t; polar tangent segment has constant length a away from the cusp.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Tractrix spiral (constant polar tangent)](https://mathcurve.com/courbes2d.gb/spiraletractrice/spiraletractrice.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

## Spline

### Cubic Bézier curve — `bezier-cubic`

**Parameters:** `x0=0` (any real), `y0=0` (any real), `x1=1` (any real), `y1=3` (any real), `x2=3` (any real), `y2=-1` (any real), `x3=4` (any real), `y3=1` (any real).

**Parametric (canonical):**

$$x=t^{3} x_{3} + t^{2} x_{2} \left(3 - 3 t\right) + 3 t x_{1} \left(1 - t\right)^{2} + x_{0} \left(1 - t\right)^{3}\quad y=t^{3} y_{3} + t^{2} y_{2} \left(3 - 3 t\right) + 3 t y_{1} \left(1 - t\right)^{2} + y_{0} \left(1 - t\right)^{3}$$

`x = (1-t)**3*x0+3*(1-t)**2*t*x1+3*(1-t)*t**2*x2+t**3*x3; y = (1-t)**3*y0+3*(1-t)**2*t*y1+3*(1-t)*t**2*y2+t**3*y3`

Display intervals: [0, 1].

**Domain:** t∈[0,1]; control points arbitrary real.

**Geometry:** Endpoint interpolation; tangents 3(P1-P0),3(P3-P2); may self-intersect.

**Capabilities:** editable-control-points.

**Presets:** default.

**Reference:** [MathCurve — Cubic Bézier curve](https://mathcurve.com/courbes2d.gb/bezier/bezier.shtml).

reference entry; independent normalized mathematical definition

---

### Rational quadratic Bézier curve — `rational-bezier-quadratic`

**Parameters:** `x0=1` (any real), `y0=0` (any real), `x1=1` (any real), `y1=1` (any real), `x2=0` (any real), `y2=1` (any real), `w=0.7071067811865476` (positive).

**Parametric (canonical):**

$$x=\frac{t^{2} x_{2} + 2 t w x_{1} \left(1 - t\right) + x_{0} \left(1 - t\right)^{2}}{t^{2} + 2 t w \left(1 - t\right) + \left(1 - t\right)^{2}}\quad y=\frac{t^{2} y_{2} + 2 t w y_{1} \left(1 - t\right) + y_{0} \left(1 - t\right)^{2}}{t^{2} + 2 t w \left(1 - t\right) + \left(1 - t\right)^{2}}$$

`x = ((1-t)**2*x0+2*w*t*(1-t)*x1+t**2*x2)/((1-t)**2+2*w*t*(1-t)+t**2); y = ((1-t)**2*y0+2*w*t*(1-t)*y1+t**2*y2)/((1-t)**2+2*w*t*(1-t)+t**2)`

Display intervals: [0, 1].

**Domain:** t∈[0,1], w>0, endpoint weights 1.

**Geometry:** Default approximates exact quarter unit circle with w=sqrt(2)/2.

**Capabilities:** editable-control-points, rational-basis.

**Presets:** default.

**Reference:** [MathCurve — Rational quadratic Bézier curve](https://mathcurve.com/courbes2d.gb/bezierrationnelle/bezierrationnelle.shtml).

reference entry; independent normalized mathematical definition

---

## Transcendental

### Catenary — `catenary`

**Parameters:** `a=1` (positive).

**Explicit (canonical):**

$$y=a \cosh{\left(\frac{x}{a} \right)}$$

`y = a*cosh(x/a)`

Display intervals: [-3*a, 3*a].

**Domain:** x is real.

**Geometry:** Vertex (0,a); curvature 1/(a*cosh(x/a)**2).

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Catenary](https://mathcurve.com/courbes2d.gb/chainette/chainette.shtml).

reference entry; independent normalized mathematical definition

---

### Catenary of equal strength — `catenary-equal-strength`

**Parameters:** `a=1` (positive).

**Explicit (canonical):**

$$y=- a \log{\left(\cos{\left(\frac{x}{a} \right)} \right)}$$

`y = -a*log(cos(x/a))`

Display intervals: (-pi*a/2, pi*a/2).

**Domain:** Open interval between the two vertical asymptotes.

**Geometry:** Logarithmic cosine curve; not the ordinary cosh catenary.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Catenary of equal strength](https://mathcurve.com/courbes2d.gb/chainettedegaleresistance/chainettedegaleresistance.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Circular coil magnetic flux level (meridian patch) — `circular-coil-flux-line`

**Parameters:** none.

**Implicit (canonical):**

$$\sqrt{\frac{y^{2}}{4} + \frac{\left(x + 1\right)^{2}}{4}} \left(\left(- \frac{2 x}{y^{2} + \left(x + 1\right)^{2}} + 1\right) \operatorname{elliptick}{\left(\frac{4 x}{y^{2} + \left(x + 1\right)^{2}} \right)} - \operatorname{elliptice}{\left(\frac{4 x}{y^{2} + \left(x + 1\right)^{2}} \right)}\right) + \frac{3 \operatorname{elliptice}{\left(\frac{8}{9} \right)}}{4} - \frac{5 \operatorname{elliptick}{\left(\frac{8}{9} \right)}}{12}=0$$

`sqrt(x/(4*x/((1+x)**2+y*y)))*((1-(4*x/((1+x)**2+y*y))/2)*elliptick((4*x/((1+x)**2+y*y)))-elliptice((4*x/((1+x)**2+y*y))))-sqrt((1/2)/(8/9))*((1-(8/9)/2)*elliptick((8/9))-elliptice((8/9))) = 0`

Plot bounds: [0.2, 0.65, -0.5, 0.5]; relation: equivalent.

**Domain:** Unit coil; positive radius x and axial coordinate y. Box excludes wire and m>.98. One bounded flux contour.

**Geometry:** Level of cylindrical flux r A_phi yields a meridian magnetic field line.

**Capabilities:** implicit-contouring, native-special-functions.

**Presets:** default.

**Reference:** [MathCurve — Circular coil magnetic flux level (meridian patch)](https://mathcurve.com/courbes2d.gb/magneticcirculaire/magneticcirculaire.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

**Additional formula references:** [1](https://pmc.ncbi.nlm.nih.gov/articles/PMC7085578/).

---

### Dinostratus quadratrix (arc) — `dinostratus-quadratrix`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=\frac{a t \cos{\left(t \right)}}{\sin{\left(t \right)}}\quad y=a t$$

`x = a*t*cos(t)/sin(t); y = a*t`

Display intervals: [0.001, pi/2].

**Domain:** Bounded chart excludes t=0; limiting point (a,0).

**Geometry:** The ratio of rotation angle and uniform displacement produces a quadratrix.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Dinostratus quadratrix (arc)](https://mathcurve.com/courbes2d.gb/dinostrate/dinostrate.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Elastic catenary (Hookean wire) — `elastic-catenary-hooke`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(\frac{t}{4} + \operatorname{asinh}{\left(t \right)}\right)\quad y=a \left(\frac{t^{2}}{8} + \sqrt{t^{2} + 1} - 1\right)$$

`x = a*(asinh(t)+t/4); y = a*(sqrt(1+t**2)-1+t*t/8)`

Display intervals: [-3, 3].

**Domain:** Dimensionless unstretched arc coordinate t; horizontal tension/axial stiffness = 1/4; bounded symmetric equilibrium chart.

**Geometry:** Hookean stretch 1+sqrt(1+t²)/4 multiplies the unit tension direction. Integration gives the extensible catenary.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Elastic catenary (Hookean wire)](https://mathcurve.com/courbes2d.gb/chainette/chainetteelastique.shtml).

Independently derived constant-density-at-rest Hookean equilibrium example.

---

### Euler elastica (Jacobi m=1/2) — `elastica-jacobi-half`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(- t + 2 \operatorname{jacobiepsilon}{\left(t,0.5 \right)}\right)\quad y=- \sqrt{2} a \operatorname{jacobicn}{\left(t,0.5 \right)}$$

`x = a*(2*jacobiepsilon(t,0.5)-t); y = -sqrt(2)*a*jacobicn(t,0.5)`

Display intervals: [-6, 6].

**Domain:** Arc coordinate t; librational elastica at m=1/2; directrix y=0 after rotation. Native Jacobi functions.

**Geometry:** Unit-speed (up to a) planar rod satisfying curvature proportional to the signed distance from the directrix.

**Capabilities:** native-special-functions.

**Presets:** default.

**Reference:** [MathCurve — Euler elastica (Jacobi m=1/2)](https://mathcurve.com/courbes2d.gb/linteaire/linteaire.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Gaussian curve — `gaussian`

**Parameters:** `a=2` (positive), `mu=0` (any real), `sigma=1` (positive).

**Explicit (canonical):**

$$y=a e^{- \frac{\left(- \mu + x\right)^{2}}{2 \sigma^{2}}}$$

`y = a*exp(-(x-mu)**2/(2*sigma**2))`

Display intervals: [mu-5*sigma, mu+5*sigma].

**Domain:** x is real; sigma>0.

**Geometry:** Peak y=a at x=mu; inflections at mu±sigma.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Gaussian curve](https://mathcurve.com/courbes2d.gb/gauss/gauss.shtml).

reference entry; independent normalized mathematical definition

---

### Hanging chain (first small-oscillation Bessel mode) — `hanging-chain-bessel-mode`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a J_{0}\left(t\right)\quad y=a t^{2}$$

`x = a*besselj0(t); y = a*t**2`

Display intervals: [0, 2.404825557695773].

**Domain:** First J0 mode, from free tip t=0 to the approximate first positive J0 zero (fixed end). The parameter derivative vanishes at the free tip.

**Geometry:** Normalized small-amplitude hanging-chain transverse displacement J0(sqrt(y/a)), evaluated by the new native Bessel kernel.

**Capabilities:** native-special-functions.

**Presets:** default.

**Reference:** [MathCurve — Hanging chain (first small-oscillation Bessel mode)](https://mathcurve.com/courbes2d.gb/chaine%20suspendue/chaine%20suspendue.shtml).

Normalized first-mode formula using the source definition, not an image transcription.

---

### Logarithmic curve — `logarithmic-curve`

**Parameters:** `a=1` (positive).

**Explicit (canonical):**

$$y=a \log{\left(x \right)}$$

`y = a*log(x)`

Display intervals: [0.02, 6].

**Domain:** x>0; natural logarithm.

**Geometry:** Inverse of an exponential after rescaling.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Logarithmic curve](https://mathcurve.com/courbes2d.gb/logarithmic/courbelogarithmique.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Radioid (pseudoelliptic) — `radioid-pseudoelliptic`

**Parameters:** `a=1` (positive).

**Explicit (canonical):**

$$y=a \log{\left(\tan{\left(\frac{\pi}{4} + \frac{x}{2 a} \right)} \right)}$$

`y = a*log(tan(x/(2*a)+pi/4))`

Display intervals: (-pi*a/2, pi*a/2).

**Domain:** Open interval between logarithmic poles.

**Geometry:** Integral of sec(x/a); vertical asymptotes.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Radioid (pseudoelliptic)](https://mathcurve.com/courbes2d.gb/radioide/radioide.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Sinusoid — `sinusoid`

**Parameters:** `a=1` (positive), `b=2` (positive), `delta=0` (any real).

**Explicit (canonical):**

$$y=a \sin{\left(b x + \delta \right)}$$

`y = a*sin(b*x+delta)`

Display intervals: [-2*pi, 2*pi].

**Domain:** x is real; b>0.

**Geometry:** Period 2*pi/b, successive inflection points where y=0.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Sinusoid](https://mathcurve.com/courbes2d.gb/sinusoid/sinusoid.shtml).

reference entry; independent normalized mathematical definition

---

### Si–Ci curve (bounded series approximation) — `sici-series`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(\frac{t^{16}}{334764638208000} - \frac{t^{14}}{1220496076800} + \frac{t^{12}}{5748019200} - \frac{t^{10}}{36288000} + \frac{t^{8}}{322560} - \frac{t^{6}}{4320} + \frac{t^{4}}{96} - \frac{t^{2}}{4} + \log{\left(t \right)} + 0.5772156649015329\right)\quad y=a \left(\frac{t^{17}}{6046686277632000} - \frac{t^{15}}{19615115520000} + \frac{t^{13}}{80951270400} - \frac{t^{11}}{439084800} + \frac{t^{9}}{3265920} - \frac{t^{7}}{35280} + \frac{t^{5}}{600} - \frac{t^{3}}{18} + t\right)$$

`x = a*(0.5772156649015329+log(t)-t**2/4+t**4/96-t**6/4320+t**8/322560-t**10/36288000+t**12/5748019200-t**14/1220496076800+t**16/334764638208000); y = a*(t-t**3/18+t**5/600-t**7/35280+t**9/3265920-t**11/439084800+t**13/80951270400-t**15/19615115520000+t**17/6046686277632000)`

Display intervals: [0.2, 2].

**Domain:** 0.2≤t≤2; per-coordinate truncation error below 1e-10 times a (real arithmetic; floating-point rounding separate).

**Geometry:** Eight correction terms of the alternating cosine/sine integral series. Approximation only, not a native special-function backend.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Si–Ci curve (bounded series approximation)](https://mathcurve.com/courbes2d.gb/sici/sici.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Si–Ci curve (native special functions) — `sici-native`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \operatorname{Ci}{\left(t \right)}\quad y=a \operatorname{Si}{\left(t \right)}$$

`x = a*ci(t); y = a*si(t)`

Display intervals: [0.02, 64].

**Domain:** Positive bounded real parameter; Ci is singular at zero; native numerical range ends at 64.

**Geometry:** Real cosine and sine integrals evaluated by bounded native binary64 quadrature; independent series approximation retained.

**Capabilities:** native-special-functions.

**Presets:** default.

**Reference:** [MathCurve — Si–Ci curve (native special functions)](https://mathcurve.com/courbes2d.gb/sici/sici.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Skipping rope (Jacobi sn arch) — `skipping-rope-jacobi`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a t\quad y=a \operatorname{jacobisn}{\left(t,0.5 \right)}$$

`x = a*t; y = a*jacobisn(t,0.5)`

Display intervals: [0, 2*1.8540746773013719].

**Domain:** Normalized arch with parameter m=1/2 and endpoints at zeros of sn (numerical K).

**Geometry:** Troposkein satisfies the elliptic rod rotation equation; this is one fixed-amplitude arch.

**Capabilities:** native-special-functions.

**Presets:** default.

**Reference:** [MathCurve — Skipping rope (Jacobi sn arch)](https://mathcurve.com/courbes2d.gb/cordeasauter/cordeasauter.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Tangentoid — `tangentoid`

**Parameters:** `a=1` (positive).

**Explicit (canonical):**

$$y=a \tan{\left(\frac{x}{a} \right)}$$

`y = a*tan(x/a)`

Display intervals: (-3*pi*a/2, -pi*a/2), (-pi*a/2, pi*a/2), (pi*a/2, 3*pi*a/2).

**Domain:** Three distinct open branches, no pole crossings.

**Geometry:** Periodic tangent graph.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Tangentoid](https://mathcurve.com/courbes2d.gb/tangentoid/tangentoid.shtml).

Independent normalized definition of a named curve/surface or explicit subfamily.

---

### Tractrix — `tractrix`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a \left(t - \tanh{\left(t \right)}\right)\quad y=\frac{a}{\cosh{\left(t \right)}}$$

`x = a*(t-tanh(t)); y = a/cosh(t)`

Display intervals: [-5, 5].

**Domain:** t real; two arms join at t=0; one arm t>0.

**Geometry:** Cusp at (0,a); horizontal asymptote y=0.

**Capabilities:** standard expressions and plotting.

**Presets:** default.

**Reference:** [MathCurve — Tractrix](https://mathcurve.com/courbes2d.gb/tractrice/tractrice.shtml).

reference entry; independent normalized mathematical definition

---
