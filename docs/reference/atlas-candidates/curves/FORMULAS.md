# Math3D Curve Atlas — 52 mathematical definitions

Candidate formula reference. Each formula is independently normalized and tested according to the accompanying numerical smoke-test report. Source links are references to the named curve, not equation-image transcriptions. Math3D runtime integration is pending.

## Algebraic

### Cubic parabola — `cubic-parabola`

**Parameters:** `a=1` (positive), `s=1` (-1 or 1).

**Explicit (canonical):**

$$y=a x^{3}$$

`y = a*x**3`

Display domain: [-5, 5].

**Implicit:**

$$- a x^{3} + y=0$$

`y-a*x**3 = 0`

Plot window: [-5, 5, -5, 5]; relation: equivalent.

**Analytic domain:** x is real.

**Geometry:** Regular graph with an inflection at the origin.

**Capabilities:** standard expression and plotting support.

**Presets:** default.

**Reference:** [MathCurve — Cubic parabola](https://mathcurve.com/courbes2d.gb/parabolecubic/parabolecubic.shtml).

---

### Semicubical parabola — `semicubical-parabola`

**Parameters:** `a=1` (positive), `s=1` (-1 or 1).

**Parametric (canonical):**

$$x=a t^{2}\quad y=a t^{3}$$

`x = a*t**2; y = a*t**3`

Display domain: [-2, 2].

**Implicit:**

$$a y^{2} - x^{3}=0$$

`a*y**2-x**3 = 0`

Plot window: [-5, 5, -5, 5]; relation: equivalent.

**Analytic domain:** t is real.

**Geometry:** Ordinary cusp at t=0, (0,0); common tangent y=0.

**Capabilities:** standard expression and plotting support.

**Presets:** default.

**Reference:** [MathCurve — Semicubical parabola](https://mathcurve.com/courbes2d.gb/parabolesemicubic/parabolesemicubic.shtml).

---

### Witch of Agnesi — `witch-of-agnesi`

**Parameters:** `a=1` (positive), `s=1` (-1 or 1).

**Explicit (canonical):**

$$y=\frac{a^{3}}{a^{2} + x^{2}}$$

`y = a**3/(x**2+a**2)`

Display domain: [-5, 5].

**Implicit:**

$$- a^{3} + y \left(a^{2} + x^{2}\right)=0$$

`(x**2+a**2)*y-a**3 = 0`

Plot window: [-5, 5, -5, 5]; relation: equivalent.

**Analytic domain:** x is real.

**Geometry:** Horizontal asymptote y=0; maximum (0,a).

**Capabilities:** standard expression and plotting support.

**Presets:** default.

**Reference:** [MathCurve — Witch of Agnesi](https://mathcurve.com/courbes2d.gb/agnesi/agnesi.shtml).

---

### Folium of Descartes — `folium-descartes`

**Parameters:** `a=1` (positive), `s=1` (-1 or 1).

**Parametric (canonical):**

$$x=\frac{3 a t}{t^{3} + 1}\quad y=\frac{3 a t^{2}}{t^{3} + 1}$$

`x = 3*a*t/(1+t**3); y = 3*a*t**2/(1+t**3)`

Display domain: [-8, -1), (-1, 8].

**Implicit:**

$$- 3 a x y + x^{3} + y^{3}=0$$

`x**3+y**3-3*a*x*y = 0`

Plot window: [-5, 5, -5, 5]; relation: equivalent.

**Analytic domain:** Real t except -1; origin at t=0 and as |t|→∞; plot branches separately.

**Geometry:** Node at origin; asymptote x+y=-a; loop area 3*a**2/2.

**Capabilities:** standard expression and plotting support.

**Presets:** default.

**Reference:** [MathCurve — Folium of Descartes](https://mathcurve.com/courbes2d.gb/foliumdedescartes/foliumdedescartes.shtml).

---

### Cissoid of Diocles — `cissoid-diocles`

**Parameters:** `a=1` (positive), `s=1` (-1 or 1).

**Parametric (canonical):**

$$x=\frac{2 a t^{2}}{t^{2} + 1}\quad y=\frac{2 a t^{3}}{t^{2} + 1}$$

`x = 2*a*t**2/(1+t**2); y = 2*a*t**3/(1+t**2)`

Display domain: [-5, 5].

**Implicit:**

$$- x^{3} + y^{2} \left(2 a - x\right)=0$$

`(2*a-x)*y**2-x**3 = 0`

Plot window: [-5, 5, -5, 5]; relation: equivalent.

**Analytic domain:** t is real; display truncates tails.

**Geometry:** Cusp at origin; asymptote x=2*a.

**Capabilities:** standard expression and plotting support.

**Presets:** default.

**Reference:** [MathCurve — Cissoid of Diocles](https://mathcurve.com/courbes2d.gb/cissoiddroite/cissoiddroite.shtml).

---

### Right strophoid — `right-strophoid`

**Parameters:** `a=1` (positive), `s=1` (-1 or 1).

**Parametric (canonical):**

$$x=\frac{a \left(1 - t^{2}\right)}{t^{2} + 1}\quad y=\frac{a t \left(1 - t^{2}\right)}{t^{2} + 1}$$

`x = a*(1-t**2)/(1+t**2); y = a*t*(1-t**2)/(1+t**2)`

Display domain: [-5, 5].

**Implicit:**

$$- x^{2} \left(a - x\right) + y^{2} \left(a + x\right)=0$$

`(a+x)*y**2-x**2*(a-x) = 0`

Plot window: [-5, 5, -5, 5]; relation: equivalent.

**Analytic domain:** t is real.

**Geometry:** Node at t=±1; vertical asymptote x=-a.

**Capabilities:** standard expression and plotting support.

**Presets:** default.

**Reference:** [MathCurve — Right strophoid](https://mathcurve.com/courbes2d.gb/strophoiddroite/strophoiddroite.shtml).

---

### Bernoulli lemniscate — `lemniscate-bernoulli`

**Parameters:** `a=2` (positive).

**Parametric (canonical):**

$$x=\frac{a \cos{\left(t \right)}}{\sin^{2}{\left(t \right)} + 1}\quad y=\frac{a \sin{\left(t \right)} \cos{\left(t \right)}}{\sin^{2}{\left(t \right)} + 1}$$

`x = a*cos(t)/(1+sin(t)**2); y = a*sin(t)*cos(t)/(1+sin(t)**2)`

Display domain: [0, 2*pi].

**Implicit:**

$$- a^{2} \left(x^{2} - y^{2}\right) + \left(x^{2} + y^{2}\right)^{2}=0$$

`(x**2+y**2)**2-a**2*(x**2-y**2) = 0`

Plot window: [-5, 5, -5, 5]; relation: equivalent.

**Polar:**

$$r=a \sqrt{\cos{\left(2 \theta \right)}}$$

`r = a*sqrt(cos(2*theta))`

Display domain: [-pi/4, pi/4], [3*pi/4, 5*pi/4].

**Analytic domain:** Parameter t modulo 2*pi; polar radicand must be nonnegative.

**Geometry:** Node at t=pi/2,3*pi/2; tangents y=±x; total lobe area a**2.

**Capabilities:** standard expression and plotting support.

**Presets:** default.

**Reference:** [MathCurve — Bernoulli lemniscate](https://mathcurve.com/courbes2d.gb/lemniscate/lemniscate.shtml).

---

### Gerono lemniscate — `lemniscate-gerono`

**Parameters:** `a=2` (positive), `b=1` (positive).

**Parametric (canonical):**

$$x=a \sin{\left(t \right)}\quad y=b \sin{\left(t \right)} \cos{\left(t \right)}$$

`x = a*sin(t); y = b*sin(t)*cos(t)`

Display domain: [0, 2*pi].

**Implicit:**

$$\frac{y^{2}}{b^{2}} - \frac{x^{2} \left(1 - \frac{x^{2}}{a^{2}}\right)}{a^{2}}=0$$

`y**2/b**2-(x**2/a**2)*(1-x**2/a**2) = 0`

Plot window: [-5, 5, -5, 5]; relation: equivalent.

**Analytic domain:** t modulo 2*pi.

**Geometry:** Node at t=0,pi; tangents y=±b*x/a.

**Capabilities:** standard expression and plotting support.

**Presets:** default.

**Reference:** [MathCurve — Gerono lemniscate](https://mathcurve.com/courbes2d.gb/gerono/gerono.shtml).

---

### Superellipse (Lamé family) — `superellipse`

**Parameters:** `a=2` (positive), `b=1.5` (positive), `n=4` (n>0).

**Parametric (canonical):**

$$x=a \left|{\cos{\left(t \right)}}\right|^{\frac{2}{n}} \operatorname{sign}{\left(\cos{\left(t \right)} \right)}\quad y=b \left|{\sin{\left(t \right)}}\right|^{\frac{2}{n}} \operatorname{sign}{\left(\sin{\left(t \right)} \right)}$$

`x = a*sign(cos(t))*abs(cos(t))**(2/n); y = b*sign(sin(t))*abs(sin(t))**(2/n)`

Display domain: [0, 2*pi].

**Implicit:**

$$\left|{\frac{x}{a}}\right|^{n} + \left|{\frac{y}{b}}\right|^{n} - 1=0$$

`abs(x/a)**n+abs(y/b)**n-1 = 0`

Plot window: [-5, 5, -5, 5]; relation: equivalent.

**Analytic domain:** t modulo 2*pi; use real signed powers.

**Geometry:** n=2 ellipse; n=1 diamond; n>2 rounded rectangle; 0<n<1 inward cusps/pointed axes.

**Capabilities:** abs, sign, real-power.

**Presets:** Ellipse: {'n': 2}; Diamond: {'n': 1}; Concave: {'n': 0.6}.

**Reference:** [MathCurve — Superellipse (Lamé family)](https://mathcurve.com/courbes2d.gb/lame/lame.shtml).

---

### Cassini oval — `cassini-oval`

**Parameters:** `a=1` (positive), `b=1.3` (positive).

**Implicit (canonical):**

$$- b^{4} + \left(y^{2} + \left(- a + x\right)^{2}\right) \left(y^{2} + \left(a + x\right)^{2}\right)=0$$

`((x-a)**2+y**2)*((x+a)**2+y**2)-b**4 = 0`

Plot window: [-4, 4, -4, 4]; relation: equivalent.

**Analytic domain:** All real x,y satisfying F=0; a,b>0.

**Geometry:** b<a two disjoint loops; b=a Bernoulli node; b>a one loop.

**Capabilities:** implicit-contouring.

**Presets:** Two components: {'b': 0.7}; Nodal transition: {'b': 1}; One component: {'b': 1.3}.

**Reference:** [MathCurve — Cassini oval](https://mathcurve.com/courbes2d.gb/cassini/cassini.shtml).

---

### Conchoid of Nicomedes — `conchoid-nicomedes`

**Parameters:** `a=1` (positive), `b=1.6` (positive).

**Parametric (canonical):**

$$x=a + b \cos{\left(t \right)}\quad y=a \tan{\left(t \right)} + b \sin{\left(t \right)}$$

`x = a+b*cos(t); y = a*tan(t)+b*sin(t)`

Display domain: (-pi/2, pi/2), (pi/2, 3*pi/2).

**Implicit:**

$$- b^{2} x^{2} + \left(- a + x\right)^{2} \left(x^{2} + y^{2}\right)=0$$

`(x-a)**2*(x**2+y**2)-b**2*x**2 = 0`

Plot window: [-5, 5, -5, 5]; relation: algebraic_consequence.

**Analytic domain:** t excludes pi/2+k*pi; separate intervals.

**Geometry:** x=a asymptote; b>a loop; b=a cusp; implicit polynomial may include isolated origin for b<a.

**Capabilities:** standard expression and plotting support.

**Presets:** Loop: {'b': 1.6}; Cusp: {'b': 1}; No loop: {'b': 0.6}.

**Reference:** [MathCurve — Conchoid of Nicomedes](https://mathcurve.com/courbes2d.gb/conchoiddenicomede/conchoiddenicomede.shtml).

---

### Piriform quartic — `piriform-quartic`

**Parameters:** `a=1` (positive), `s=1` (-1 or 1).

**Parametric (canonical):**

$$x=a \sin^{2}{\left(t \right)}\quad y=a \sin^{3}{\left(t \right)} \cos{\left(t \right)}$$

`x = a*sin(t)**2; y = a*sin(t)**3*cos(t)`

Display domain: [0, pi].

**Implicit:**

$$a^{2} y^{2} - x^{3} \left(a - x\right)=0$$

`a**2*y**2-x**3*(a-x) = 0`

Plot window: [-5, 5, -5, 5]; relation: equivalent.

**Analytic domain:** t from 0 to pi covers the loop.

**Geometry:** Cusp at origin; smooth turn at (a,0).

**Capabilities:** standard expression and plotting support.

**Presets:** default.

**Reference:** [MathCurve — Piriform quartic](https://mathcurve.com/courbes2d.gb/piriforme/piriforme.shtml).

---

### Kampyle of Eudoxus — `kampyle`

**Parameters:** `a=1` (positive), `s=1` (-1 or 1).

**Polar (canonical):**

$$r=\frac{a}{\cos^{2}{\left(\theta \right)}}$$

`r = a/cos(theta)**2`

Display domain: (-pi/2, pi/2), (pi/2, 3*pi/2).

**Implicit:**

$$- a^{2} \left(x^{2} + y^{2}\right) + x^{4}=0$$

`x**4-a**2*(x**2+y**2) = 0`

Plot window: [-5, 5, -5, 5]; relation: algebraic_consequence.

**Analytic domain:** cos(theta) nonzero.

**Geometry:** Two unbounded branches; implicit equation introduces isolated origin not in polar trace.

**Capabilities:** standard expression and plotting support.

**Presets:** default.

**Reference:** [MathCurve — Kampyle of Eudoxus](https://mathcurve.com/courbes2d.gb/campyle/campyle.shtml).

---

### Newton trident — `newton-trident`

**Parameters:** `a=1` (nonzero), `b=0` (any real), `c=0` (any real), `d=1` (nonzero).

**Explicit (canonical):**

$$y=\frac{a x^{3} + b x^{2} + c x + d}{x}$$

`y = (a*x**3+b*x**2+c*x+d)/x`

Display domain: [-4, 0), (0, 4].

**Implicit:**

$$- a x^{3} - b x^{2} - c x - d + x y=0$$

`x*y-a*x**3-b*x**2-c*x-d = 0`

Plot window: [-5, 5, -5, 5]; relation: equivalent.

**Analytic domain:** x≠0; a,d nonzero.

**Geometry:** Vertical asymptote x=0; quadratic asymptote y=a*x**2+b*x+c.

**Capabilities:** standard expression and plotting support.

**Presets:** default.

**Reference:** [MathCurve — Newton trident](https://mathcurve.com/courbes2d.gb/trident/trident.shtml).

---

### Kappa curve — `kappa`

**Parameters:** `a=1` (positive), `s=1` (-1 or 1).

**Polar (canonical):**

$$r=a \tan{\left(\theta \right)}$$

`r = a*tan(theta)`

Display domain: (-pi/2, pi/2), (pi/2, 3*pi/2).

**Implicit:**

$$- a^{2} y^{2} + x^{2} \left(x^{2} + y^{2}\right)=0$$

`x**2*(x**2+y**2)-a**2*y**2 = 0`

Plot window: [-5, 5, -5, 5]; relation: algebraic_consequence.

**Analytic domain:** cos(theta) nonzero; signed r.

**Geometry:** Two infinite branches, vertical asymptotes x=±a; origin is a singular algebraic point.

**Capabilities:** standard expression and plotting support.

**Presets:** default.

**Reference:** [MathCurve — Kappa curve](https://mathcurve.com/courbes2d.gb/kappa/kappa.shtml).

---

### Cross curve — `crosscurve`

**Parameters:** `a=2` (positive), `b=1` (positive).

**Parametric (canonical):**

$$x=\frac{a}{\cos{\left(t \right)}}\quad y=\frac{b}{\sin{\left(t \right)}}$$

`x = a/cos(t); y = b/sin(t)`

Display domain: (0, pi/2), (pi/2, pi), (pi, 3*pi/2), (3*pi/2, 2*pi).

**Implicit:**

$$a^{2} y^{2} + b^{2} x^{2} - x^{2} y^{2}=0$$

`a**2*y**2+b**2*x**2-x**2*y**2 = 0`

Plot window: [-6, 6, -6, 6]; relation: algebraic_consequence.

**Analytic domain:** Geometric curve defined by a**2/x**2+b**2/y**2=1; exclude x=0 or y=0, especially isolated origin in the polynomial.

**Geometry:** Four unbounded components; asymptotes x=±a and y=±b.

**Capabilities:** implicit-contouring, domain-filter.

**Presets:** default.

**Reference:** [MathCurve — Cross curve](https://mathcurve.com/courbes2d.gb/cruciforme/cruciforme.shtml).

---

## Conic

### Circle — `circle`

**Parameters:** `a=2` (positive).

**Parametric (canonical):**

$$x=a \cos{\left(t \right)}\quad y=a \sin{\left(t \right)}$$

`x = a*cos(t); y = a*sin(t)`

Display domain: [0, 2*pi].

**Implicit:**

$$- a^{2} + x^{2} + y^{2}=0$$

`x**2+y**2-a**2 = 0`

Plot window: [-5, 5, -5, 5]; relation: equivalent.

**Analytic domain:** t modulo 2*pi.

**Geometry:** Regular, constant curvature 1/a; enclosed area pi*a**2.

**Capabilities:** standard expression and plotting support.

**Presets:** default.

**Reference:** [MathCurve — Circle](https://mathcurve.com/courbes2d.gb/cercle/cercle.shtml).

---

### Ellipse — `ellipse`

**Parameters:** `a=2` (positive), `b=1` (positive).

**Parametric (canonical):**

$$x=a \cos{\left(t \right)}\quad y=b \sin{\left(t \right)}$$

`x = a*cos(t); y = b*sin(t)`

Display domain: [0, 2*pi].

**Implicit:**

$$-1 + \frac{y^{2}}{b^{2}} + \frac{x^{2}}{a^{2}}=0$$

`x**2/a**2+y**2/b**2-1 = 0`

Plot window: [-5, 5, -5, 5]; relation: equivalent.

**Analytic domain:** a,b>0; t modulo 2*pi.

**Geometry:** Regular; enclosed area pi*a*b.

**Capabilities:** standard expression and plotting support.

**Presets:** default.

**Reference:** [MathCurve — Ellipse](https://mathcurve.com/courbes2d.gb/ellipse/ellipse.shtml).

---

### Parabola — `parabola`

**Parameters:** `a=1` (positive), `s=1` (-1 or 1).

**Parametric (canonical):**

$$x=2 a t\quad y=a t^{2}$$

`x = 2*a*t; y = a*t**2`

Display domain: [-5, 5].

**Implicit:**

$$- 4 a y + x^{2}=0$$

`x**2-4*a*y = 0`

Plot window: [-5, 5, -5, 5]; relation: equivalent.

**Explicit:**

$$y=\frac{x^{2}}{4 a}$$

`y = x**2/(4*a)`

Display domain: [-5, 5].

**Analytic domain:** t and x range over the reals; display window finite.

**Geometry:** Vertex (0,0); focus (0,a).

**Capabilities:** standard expression and plotting support.

**Presets:** default.

**Reference:** [MathCurve — Parabola](https://mathcurve.com/courbes2d.gb/parabole/parabole.shtml).

---

### Hyperbola — `hyperbola`

**Parameters:** `a=2` (positive), `b=1` (positive), `s=1` (-1 or 1).

**Parametric (canonical):**

$$x=a s \cosh{\left(t \right)}\quad y=b \sinh{\left(t \right)}$$

`x = s*a*cosh(t); y = b*sinh(t)`

Display domain: [-3, 3].

**Implicit:**

$$-1 - \frac{y^{2}}{b^{2}} + \frac{x^{2}}{a^{2}}=0$$

`x**2/a**2-y**2/b**2-1 = 0`

Plot window: [-5, 5, -5, 5]; relation: both_branches.

**Analytic domain:** t is real; s selects right or left branch.

**Geometry:** Asymptotes y=±b*x/a.

**Capabilities:** standard expression and plotting support.

**Presets:** Left branch: {'s': -1}.

**Reference:** [MathCurve — Hyperbola](https://mathcurve.com/courbes2d.gb/hyperbole/hyperbole.shtml).

---

### Focus-directrix conic — `focus-conic`

**Parameters:** `p=1` (positive), `e=0.7` (nonnegative).

**Polar (canonical):**

$$r=\frac{p}{e \cos{\left(\theta \right)} + 1}$$

`r = p/(1+e*cos(theta))`

Display domain: [-pi, pi].

**Implicit:**

$$- x^{2} - y^{2} + \left(- e x + p\right)^{2}=0$$

`(p-e*x)**2-x**2-y**2 = 0`

Plot window: [-5, 5, -5, 5]; relation: algebraic_consequence.

**Analytic domain:** Denominator 1+e*cos(theta)≠0; signed radius allowed; split at all poles before sampling.

**Geometry:** e=0 circle; 0<e<1 ellipse; e=1 parabola; e>1 hyperbola.

**Capabilities:** dynamic-domain-splitting.

**Presets:** Ellipse: {'e': 0.7}; Parabola: {'e': 1}; Hyperbola: {'e': 1.5}.

**Reference:** [MathCurve — Focus-directrix conic](https://mathcurve.com/courbes2d.gb/conic/conic.shtml).

---

## Cycloidal

### Astroid — `astroid`

**Parameters:** `a=2` (positive).

**Parametric (canonical):**

$$x=a \cos^{3}{\left(t \right)}\quad y=a \sin^{3}{\left(t \right)}$$

`x = a*cos(t)**3; y = a*sin(t)**3`

Display domain: [0, 2*pi].

**Implicit:**

$$27 a^{2} x^{2} y^{2} + \left(- a^{2} + x^{2} + y^{2}\right)^{3}=0$$

`(x**2+y**2-a**2)**3+27*a**2*x**2*y**2 = 0`

Plot window: [-5, 5, -5, 5]; relation: equivalent.

**Analytic domain:** t modulo 2*pi.

**Geometry:** Four ordinary cusps at t=k*pi/2.

**Capabilities:** standard expression and plotting support.

**Presets:** default.

**Reference:** [MathCurve — Astroid](https://mathcurve.com/courbes2d.gb/astroid/astroid.shtml).

---

### Cycloid — `cycloid`

**Parameters:** `a=1` (positive), `s=1` (-1 or 1).

**Parametric (canonical):**

$$x=a \left(t - \sin{\left(t \right)}\right)\quad y=a \left(1 - \cos{\left(t \right)}\right)$$

`x = a*(t-sin(t)); y = a*(1-cos(t))`

Display domain: [0, 2*pi].

**Analytic domain:** t is real; one arch [0,2*pi].

**Geometry:** Cusps at t=2*k*pi; one arch length 8*a; area below arch 3*pi*a**2.

**Capabilities:** standard expression and plotting support.

**Presets:** default.

**Reference:** [MathCurve — Cycloid](https://mathcurve.com/courbes2d.gb/cycloid/cycloid.shtml).

---

### Trochoid — `trochoid`

**Parameters:** `a=1` (positive), `b=1.4` (positive).

**Parametric (canonical):**

$$x=a t - b \sin{\left(t \right)}\quad y=a - b \cos{\left(t \right)}$$

`x = a*t-b*sin(t); y = a-b*cos(t)`

Display domain: [-2*pi, 4*pi].

**Analytic domain:** t is real.

**Geometry:** b<a curtate; b=a ordinary cycloid; b>a prolate loops.

**Capabilities:** standard expression and plotting support.

**Presets:** Curtate: {'b': 0.6}; Cycloid: {'b': 1}; Prolate: {'b': 1.4}.

**Reference:** [MathCurve — Trochoid](https://mathcurve.com/courbes2d.gb/trochoid/trochoid.shtml).

---

### Epicycloid — `epicycloid`

**Parameters:** `a=1` (positive), `n=3` (integer >=1).

**Parametric (canonical):**

$$x=a \left(\left(n + 1\right) \cos{\left(t \right)} - \cos{\left(t \left(n + 1\right) \right)}\right)\quad y=a \left(\left(n + 1\right) \sin{\left(t \right)} - \sin{\left(t \left(n + 1\right) \right)}\right)$$

`x = a*((n+1)*cos(t)-cos((n+1)*t)); y = a*((n+1)*sin(t)-sin((n+1)*t))`

Display domain: [0, 2*pi].

**Analytic domain:** Rolling radius a; fixed radius n*a; integer n.

**Geometry:** n cusps; n=1 cardioid up to translation/reflection; n=2 nephroid.

**Capabilities:** standard expression and plotting support.

**Presets:** default.

**Reference:** [MathCurve — Epicycloid](https://mathcurve.com/courbes2d.gb/epicycloid/epicycloid.shtml).

---

### Hypocycloid — `hypocycloid`

**Parameters:** `a=1` (positive), `n=4` (integer >=3).

**Parametric (canonical):**

$$x=a \left(\left(n - 1\right) \cos{\left(t \right)} + \cos{\left(t \left(n - 1\right) \right)}\right)\quad y=a \left(\left(n - 1\right) \sin{\left(t \right)} - \sin{\left(t \left(n - 1\right) \right)}\right)$$

`x = a*((n-1)*cos(t)+cos((n-1)*t)); y = a*((n-1)*sin(t)-sin((n-1)*t))`

Display domain: [0, 2*pi].

**Analytic domain:** Rolling radius a, fixed radius n*a; n integer >=3; n=2 degenerates to segment and is excluded.

**Geometry:** n cusps; n=3 deltoid, n=4 astroid.

**Capabilities:** standard expression and plotting support.

**Presets:** default.

**Reference:** [MathCurve — Hypocycloid](https://mathcurve.com/courbes2d.gb/hypocycloid/hypocycloid.shtml).

---

### Deltoid — `deltoid`

**Parameters:** `a=1` (positive), `s=1` (-1 or 1).

**Parametric (canonical):**

$$x=a \left(2 \cos{\left(t \right)} + \cos{\left(2 t \right)}\right)\quad y=a \left(2 \sin{\left(t \right)} - \sin{\left(2 t \right)}\right)$$

`x = a*(2*cos(t)+cos(2*t)); y = a*(2*sin(t)-sin(2*t))`

Display domain: [0, 2*pi].

**Analytic domain:** t modulo 2*pi.

**Geometry:** Three cusps at t=2*k*pi/3.

**Capabilities:** standard expression and plotting support.

**Presets:** default.

**Reference:** [MathCurve — Deltoid](https://mathcurve.com/courbes2d.gb/deltoid/deltoid.shtml).

---

### Nephroid — `nephroid`

**Parameters:** `a=1` (positive), `s=1` (-1 or 1).

**Parametric (canonical):**

$$x=a \left(3 \cos{\left(t \right)} - \cos{\left(3 t \right)}\right)\quad y=a \left(3 \sin{\left(t \right)} - \sin{\left(3 t \right)}\right)$$

`x = a*(3*cos(t)-cos(3*t)); y = a*(3*sin(t)-sin(3*t))`

Display domain: [0, 2*pi].

**Implicit:**

$$- 108 a^{4} y^{2} + \left(- 4 a^{2} + x^{2} + y^{2}\right)^{3}=0$$

`(x**2+y**2-4*a**2)**3-108*a**4*y**2 = 0`

Plot window: [-5, 5, -5, 5]; relation: equivalent.

**Analytic domain:** t modulo 2*pi.

**Geometry:** Two cusps at t=0,pi.

**Capabilities:** standard expression and plotting support.

**Presets:** default.

**Reference:** [MathCurve — Nephroid](https://mathcurve.com/courbes2d.gb/nephroid/nephroid.shtml).

---

### Epitrochoid — `epitrochoid`

**Parameters:** `a=1` (positive), `n=3` (integer >=1), `d=0.5` (nonnegative).

**Parametric (canonical):**

$$x=a \left(n + 1\right) \cos{\left(t \right)} - d \cos{\left(t \left(n + 1\right) \right)}\quad y=a \left(n + 1\right) \sin{\left(t \right)} - d \sin{\left(t \left(n + 1\right) \right)}$$

`x = a*(n+1)*cos(t)-d*cos((n+1)*t); y = a*(n+1)*sin(t)-d*sin((n+1)*t)`

Display domain: [0, 2*pi].

**Analytic domain:** Integer fixed/rolling radius ratio n, offset d>=0.

**Geometry:** d=a epicycloid; d>a may produce loops.

**Capabilities:** standard expression and plotting support.

**Presets:** default.

**Reference:** [MathCurve — Epitrochoid](https://mathcurve.com/courbes2d.gb/epitrochoid/epitrochoid.shtml).

---

### Hypotrochoid — `hypotrochoid`

**Parameters:** `a=1` (positive), `n=5` (integer >=3), `d=1.6` (nonnegative).

**Parametric (canonical):**

$$x=a \left(n - 1\right) \cos{\left(t \right)} + d \cos{\left(t \left(n - 1\right) \right)}\quad y=a \left(n - 1\right) \sin{\left(t \right)} - d \sin{\left(t \left(n - 1\right) \right)}$$

`x = a*(n-1)*cos(t)+d*cos((n-1)*t); y = a*(n-1)*sin(t)-d*sin((n-1)*t)`

Display domain: [0, 2*pi].

**Analytic domain:** Integer radius ratio n>=3; d>=0.

**Geometry:** d=a hypocycloid; d offset varies loop geometry.

**Capabilities:** standard expression and plotting support.

**Presets:** default.

**Reference:** [MathCurve — Hypotrochoid](https://mathcurve.com/courbes2d.gb/hypotrochoid/hypotrochoid.shtml).

---

## Derived

### Involute of a circle — `circle-involute`

**Parameters:** `a=1` (positive), `s=1` (-1 or 1).

**Parametric (canonical):**

$$x=a \left(t \sin{\left(t \right)} + \cos{\left(t \right)}\right)\quad y=a \left(- t \cos{\left(t \right)} + \sin{\left(t \right)}\right)$$

`x = a*(cos(t)+t*sin(t)); y = a*(sin(t)-t*cos(t))`

Display domain: [0, 4*pi].

**Analytic domain:** t>=0 for one unwinding branch; full signed extension optional.

**Geometry:** Stationary endpoint t=0; curvature radius a*t for t>0.

**Capabilities:** standard expression and plotting support.

**Presets:** default.

**Reference:** [MathCurve — Involute of a circle](https://mathcurve.com/courbes2d.gb/developpantedecercle/developpantedecercle.shtml).

---

## Elementary

### Straight line — `line`

**Parameters:** `m=1` (any real), `b=0` (any real).

**Explicit (canonical):**

$$y=b + m x$$

`y = m*x+b`

Display domain: [-5, 5].

**Implicit:**

$$- b - m x + y=0$$

`y-m*x-b = 0`

Plot window: [-5, 5, -5, 5]; relation: equivalent.

**Analytic domain:** x is real; nonvertical form.

**Geometry:** Constant tangent; curvature zero.

**Capabilities:** standard expression and plotting support.

**Presets:** default.

**Reference:** [MathCurve — Straight line](https://mathcurve.com/courbes2d.gb/droite/droite.shtml).

---

## Intrinsic

### Euler / Cornu spiral — `cornu-spiral`

**Parameters:** `a=1` (positive).

**Parametric (canonical):**

$$x=a C\left(t\right)\quad y=a S\left(t\right)$$

`x = a*fresnelc(t); y = a*fresnels(t)`

Display domain: [-3, 3].

**Analytic domain:** t is real; Fresnel C,S convention integrates cos(pi*u**2/2), sin(pi*u**2/2) respectively.

**Geometry:** Unit-rate arc length scaled by a; signed curvature pi*t/a.

**Capabilities:** Fresnel-C, Fresnel-S, scientific-backend.

**Presets:** default.

**Reference:** [MathCurve — Euler / Cornu spiral](https://mathcurve.com/courbes2d.gb/cornu/cornu.shtml).

---

## Parametric

### Lissajous figure — `lissajous`

**Parameters:** `a=2` (positive), `b=1.5` (positive), `m=3` (integer >=1), `n=2` (integer >=1), `delta=0.5` (any real).

**Parametric (canonical):**

$$x=a \sin{\left(\delta + m t \right)}\quad y=b \sin{\left(n t \right)}$$

`x = a*sin(m*t+delta); y = b*sin(n*t)`

Display domain: [0, 2*pi].

**Analytic domain:** Positive integer frequencies; [0,2*pi] guaranteed period, may retrace or have smaller period.

**Geometry:** Crossings and tangencies depend on frequency and phase.

**Capabilities:** standard expression and plotting support.

**Presets:** 3:2: {'m': 3, 'n': 2, 'delta': 0}; 5:4: {'m': 5, 'n': 4, 'delta': 0.4}.

**Reference:** [MathCurve — Lissajous figure](https://mathcurve.com/courbes2d.gb/lissajous/lissajous.shtml).

---

## Polar

### Cardioid — `cardioid`

**Parameters:** `a=2` (positive).

**Polar (canonical):**

$$r=a \left(\cos{\left(\theta \right)} + 1\right)$$

`r = a*(1+cos(theta))`

Display domain: [0, 2*pi].

**Implicit:**

$$- a^{2} \left(x^{2} + y^{2}\right) + \left(- a x + x^{2} + y^{2}\right)^{2}=0$$

`(x**2+y**2-a*x)**2-a**2*(x**2+y**2) = 0`

Plot window: [-5, 5, -5, 5]; relation: equivalent.

**Analytic domain:** theta modulo 2*pi.

**Geometry:** One cusp at theta=pi; area 3*pi*a**2/2.

**Capabilities:** standard expression and plotting support.

**Presets:** default.

**Reference:** [MathCurve — Cardioid](https://mathcurve.com/courbes2d.gb/cardioid/cardioid.shtml).

---

### Limaçon of Pascal — `limacon`

**Parameters:** `a=1` (positive), `b=2` (positive).

**Polar (canonical):**

$$r=a + b \cos{\left(\theta \right)}$$

`r = a+b*cos(theta)`

Display domain: [0, 2*pi].

**Implicit:**

$$- a^{2} \left(x^{2} + y^{2}\right) + \left(- b x + x^{2} + y^{2}\right)^{2}=0$$

`(x**2+y**2-b*x)**2-a**2*(x**2+y**2) = 0`

Plot window: [-5, 5, -5, 5]; relation: algebraic_consequence.

**Analytic domain:** theta modulo 2*pi; signed radius allowed.

**Geometry:** a<b inner loop; a=b cusp; a>b no inner loop; implicit consequence may add isolated origin when a>b.

**Capabilities:** standard expression and plotting support.

**Presets:** Inner loop: {'a': 1, 'b': 2}; Cardioid: {'a': 2, 'b': 2}; Dimpled: {'a': 3, 'b': 2}; Convex: {'a': 4, 'b': 2}.

**Reference:** [MathCurve — Limaçon of Pascal](https://mathcurve.com/courbes2d.gb/limacon/limacon.shtml).

---

### Polar rose — `rose`

**Parameters:** `a=2` (positive), `n=4` (integer >= 1).

**Polar (canonical):**

$$r=a \cos{\left(n \theta \right)}$$

`r = a*cos(n*theta)`

Display domain: [0, pi*(2-Mod(n,2))].

**Analytic domain:** n positive integer; period pi for odd n, 2*pi for even n; signed radius essential.

**Geometry:** Trace n petals for odd n; 2*n for even n; repeated origin is a multibranch point.

**Capabilities:** signed-radius, Mod.

**Presets:** Three petals: {'n': 3}; Eight petals: {'n': 4}.

**Reference:** [MathCurve — Polar rose](https://mathcurve.com/courbes2d.gb/rosace/rosace.shtml).

---

### Cochleoid — `cochleoid`

**Parameters:** `a=2` (positive).

**Polar (canonical):**

$$r=a \operatorname{sinc}{\left(\theta \right)}$$

`r = a*sinc(theta)`

Display domain: [-8*pi, 8*pi].

**Analytic domain:** theta is real; sinc(theta)=sin(theta)/theta, with sinc(0)=1.

**Geometry:** Multiple passages through origin at nonzero integer multiples of pi.

**Capabilities:** sinc-removable-limit.

**Presets:** default.

**Reference:** [MathCurve — Cochleoid](https://mathcurve.com/courbes2d.gb/cochleoid/cochleoid.shtml).

---

### Cayley sextic — `cayley-sextic`

**Parameters:** `a=3` (positive).

**Polar (canonical):**

$$r=a \cos^{3}{\left(\frac{\theta}{3} \right)}$$

`r = a*cos(theta/3)**3`

Display domain: [-3*pi/2, 3*pi/2].

**Analytic domain:** One traversal over [-3*pi/2,3*pi/2]; signed-radius convention.

**Geometry:** Cusp at origin; other intersections are to be analyzed by kernel.

**Capabilities:** standard expression and plotting support.

**Presets:** default.

**Reference:** [MathCurve — Cayley sextic](https://mathcurve.com/courbes2d.gb/cayleysextic/cayleysextic.shtml).

---

## Spiral

### Archimedean spiral — `archimedean-spiral`

**Parameters:** `a=0.25` (positive).

**Polar (canonical):**

$$r=a \theta$$

`r = a*theta`

Display domain: [0, 8*pi].

**Analytic domain:** theta>=0 chosen as one outward branch; optional signed extension.

**Geometry:** Equal radial spacing 2*pi*a between turns.

**Capabilities:** standard expression and plotting support.

**Presets:** default.

**Reference:** [MathCurve — Archimedean spiral](https://mathcurve.com/courbes2d.gb/archimede/archimede.shtml).

---

### Logarithmic spiral — `logarithmic-spiral`

**Parameters:** `a=1` (positive), `b=0.12` (any real, nonzero).

**Polar (canonical):**

$$r=a e^{b \theta}$$

`r = a*exp(b*theta)`

Display domain: [-4*pi, 4*pi].

**Analytic domain:** theta is real; b nonzero.

**Geometry:** Constant angle between radius and tangent; origin approached asymptotically in one direction; b=0 circle excluded.

**Capabilities:** standard expression and plotting support.

**Presets:** default.

**Reference:** [MathCurve — Logarithmic spiral](https://mathcurve.com/courbes2d.gb/logarithmic/logarithmic.shtml).

---

### Golden spiral — `golden-spiral`

**Parameters:** `a=1` (positive), `s=1` (-1 or 1).

**Polar (canonical):**

$$r=a e^{\frac{2 \theta \log{\left(\frac{1}{2} + \frac{\sqrt{5}}{2} \right)}}{\pi}}$$

`r = a*exp(2*log((1+sqrt(5))/2)*theta/pi)`

Display domain: [-4*pi, 4*pi].

**Analytic domain:** theta is real.

**Geometry:** Radius multiplies by golden ratio after quarter-turn.

**Capabilities:** standard expression and plotting support.

**Presets:** default.

**Reference:** [MathCurve — Golden spiral](https://mathcurve.com/courbes2d.gb/logarithmic/spiraledor.shtml).

---

### Fermat spiral — `fermat-spiral`

**Parameters:** `a=0.7` (positive), `s=1` (-1 or 1).

**Polar (canonical):**

$$r=a s \sqrt{\theta}$$

`r = s*a*sqrt(theta)`

Display domain: [0, 8*pi].

**Analytic domain:** theta>=0; signed branch s=±1; render both to show entire family.

**Geometry:** Both branches share origin; using u=sqrt(theta) gives regular parameter there.

**Capabilities:** standard expression and plotting support.

**Presets:** Opposite branch: {'s': -1}.

**Reference:** [MathCurve — Fermat spiral](https://mathcurve.com/courbes2d.gb/fermat/fermatspirale.shtml).

---

### Hyperbolic spiral — `hyperbolic-spiral`

**Parameters:** `a=1` (positive), `s=1` (-1 or 1).

**Polar (canonical):**

$$r=\frac{a}{\theta}$$

`r = a/theta`

Display domain: [0.15, 8*pi].

**Analytic domain:** theta>0 chosen branch; pole at theta=0 excluded.

**Geometry:** As theta→∞, r→0; asymptotic line y=a as theta→0+.

**Capabilities:** standard expression and plotting support.

**Presets:** default.

**Reference:** [MathCurve — Hyperbolic spiral](https://mathcurve.com/courbes2d.gb/hyperbolic/hyperbolic.shtml).

---

### Lituus — `lituus`

**Parameters:** `a=1` (positive), `s=1` (-1 or 1).

**Polar (canonical):**

$$r=\frac{a s}{\sqrt{\theta}}$$

`r = s*a/sqrt(theta)`

Display domain: [0.1, 8*pi].

**Analytic domain:** theta>0; choose signed branch s=±1.

**Geometry:** Origin approached as theta grows.

**Capabilities:** standard expression and plotting support.

**Presets:** default.

**Reference:** [MathCurve — Lituus](https://mathcurve.com/courbes2d.gb/lituus/lituus.shtml).

---

### Galilean spiral (quadratic-radius case) — `galilean-spiral`

**Parameters:** `a=0.025` (positive).

**Polar (canonical):**

$$r=a \theta^{2}$$

`r = a*theta**2`

Display domain: [0, 8*pi].

**Analytic domain:** theta>=0 chosen branch; zero radial offset case.

**Geometry:** Quadratic radius growth; derivative vanishes at origin in this parameterization.

**Capabilities:** standard expression and plotting support.

**Presets:** default.

**Reference:** [MathCurve — Galilean spiral (quadratic-radius case)](https://mathcurve.com/courbes2d.gb/galilee/galilee.shtml).

---

## Spline

### Cubic Bézier curve — `bezier-cubic`

**Parameters:** `x0=0` (any real), `y0=0` (any real), `x1=1` (any real), `y1=3` (any real), `x2=3` (any real), `y2=-1` (any real), `x3=4` (any real), `y3=1` (any real).

**Parametric (canonical):**

$$x=t^{3} x_{3} + t^{2} x_{2} \left(3 - 3 t\right) + 3 t x_{1} \left(1 - t\right)^{2} + x_{0} \left(1 - t\right)^{3}\quad y=t^{3} y_{3} + t^{2} y_{2} \left(3 - 3 t\right) + 3 t y_{1} \left(1 - t\right)^{2} + y_{0} \left(1 - t\right)^{3}$$

`x = (1-t)**3*x0+3*(1-t)**2*t*x1+3*(1-t)*t**2*x2+t**3*x3; y = (1-t)**3*y0+3*(1-t)**2*t*y1+3*(1-t)*t**2*y2+t**3*y3`

Display domain: [0, 1].

**Analytic domain:** t∈[0,1]; control points arbitrary real.

**Geometry:** Endpoint interpolation; tangents 3(P1-P0),3(P3-P2); may self-intersect.

**Capabilities:** editable-control-points.

**Presets:** default.

**Reference:** [MathCurve — Cubic Bézier curve](https://mathcurve.com/courbes2d.gb/bezier/bezier.shtml).

---

### Rational quadratic Bézier curve — `rational-bezier-quadratic`

**Parameters:** `x0=1` (any real), `y0=0` (any real), `x1=1` (any real), `y1=1` (any real), `x2=0` (any real), `y2=1` (any real), `w=0.7071067811865476` (positive).

**Parametric (canonical):**

$$x=\frac{t^{2} x_{2} + 2 t w x_{1} \left(1 - t\right) + x_{0} \left(1 - t\right)^{2}}{t^{2} + 2 t w \left(1 - t\right) + \left(1 - t\right)^{2}}\quad y=\frac{t^{2} y_{2} + 2 t w y_{1} \left(1 - t\right) + y_{0} \left(1 - t\right)^{2}}{t^{2} + 2 t w \left(1 - t\right) + \left(1 - t\right)^{2}}$$

`x = ((1-t)**2*x0+2*w*t*(1-t)*x1+t**2*x2)/((1-t)**2+2*w*t*(1-t)+t**2); y = ((1-t)**2*y0+2*w*t*(1-t)*y1+t**2*y2)/((1-t)**2+2*w*t*(1-t)+t**2)`

Display domain: [0, 1].

**Analytic domain:** t∈[0,1], w>0, endpoint weights 1.

**Geometry:** Default approximates exact quarter unit circle with w=sqrt(2)/2.

**Capabilities:** editable-control-points, rational-basis.

**Presets:** default.

**Reference:** [MathCurve — Rational quadratic Bézier curve](https://mathcurve.com/courbes2d.gb/bezierrationnelle/bezierrationnelle.shtml).

---

## Transcendental

### Tractrix — `tractrix`

**Parameters:** `a=1` (positive), `s=1` (-1 or 1).

**Parametric (canonical):**

$$x=a \left(t - \tanh{\left(t \right)}\right)\quad y=\frac{a}{\cosh{\left(t \right)}}$$

`x = a*(t-tanh(t)); y = a/cosh(t)`

Display domain: [-5, 5].

**Analytic domain:** t real; two arms join at t=0; one arm t>0.

**Geometry:** Cusp at (0,a); horizontal asymptote y=0.

**Capabilities:** standard expression and plotting support.

**Presets:** default.

**Reference:** [MathCurve — Tractrix](https://mathcurve.com/courbes2d.gb/tractrice/tractrice.shtml).

---

### Catenary — `catenary`

**Parameters:** `a=1` (positive), `s=1` (-1 or 1).

**Explicit (canonical):**

$$y=a \cosh{\left(\frac{x}{a} \right)}$$

`y = a*cosh(x/a)`

Display domain: [-3*a, 3*a].

**Analytic domain:** x is real.

**Geometry:** Vertex (0,a); curvature 1/(a*cosh(x/a)**2).

**Capabilities:** standard expression and plotting support.

**Presets:** default.

**Reference:** [MathCurve — Catenary](https://mathcurve.com/courbes2d.gb/chainette/chainette.shtml).

---

### Gaussian curve — `gaussian`

**Parameters:** `a=2` (positive), `mu=0` (any real), `sigma=1` (positive).

**Explicit (canonical):**

$$y=a e^{- \frac{\left(- \mu + x\right)^{2}}{2 \sigma^{2}}}$$

`y = a*exp(-(x-mu)**2/(2*sigma**2))`

Display domain: [mu-5*sigma, mu+5*sigma].

**Analytic domain:** x is real; sigma>0.

**Geometry:** Peak y=a at x=mu; inflections at mu±sigma.

**Capabilities:** standard expression and plotting support.

**Presets:** default.

**Reference:** [MathCurve — Gaussian curve](https://mathcurve.com/courbes2d.gb/gauss/gauss.shtml).

---

### Sinusoid — `sinusoid`

**Parameters:** `a=1` (positive), `b=2` (positive), `delta=0` (any real).

**Explicit (canonical):**

$$y=a \sin{\left(b x + \delta \right)}$$

`y = a*sin(b*x+delta)`

Display domain: [-2*pi, 2*pi].

**Analytic domain:** x is real; b>0.

**Geometry:** Period 2*pi/b, successive inflection points where y=0.

**Capabilities:** standard expression and plotting support.

**Presets:** default.

**Reference:** [MathCurve — Sinusoid](https://mathcurve.com/courbes2d.gb/sinusoid/sinusoid.shtml).

---
