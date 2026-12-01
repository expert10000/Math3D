# Worked surface formulas

Use $S=-dn$ and the chart normal $n=(X_u\times X_v)/\|X_u\times X_v\|$. The parameter ranges below describe the mathematical charts. The Math3D comparison settings identify the relevant preset or working region. The [curvature benchmarks](../index.md#verification) compare closed forms against centered finite differences of the stated charts.

| What to compare | Surface |
| --- | --- |
| Flat away from a singularity | [Circular cone](#circular-cone) |
| Zero mean curvature throughout a patch | [Right helicoid](#right-helicoid), [Enneper surface](#enneper-surface), [Scherk graph](#scherk-graph) |
| Opposite signs of Gaussian curvature | [Elliptic paraboloid](#elliptic-paraboloid), [hyperbolic paraboloid](#hyperbolic-paraboloid) |
| Constant negative Gaussian curvature | [Pseudosphere](#pseudosphere), [Dini surface](#dini-surface) |
| Local sign reversal across a glued seam | [Möbius strip](#mobius-strip) |

## Circular cone

**SURF-CONE-001** · Parametric preset `cone` with $b=1$.

![The upper nappe of a circular cone tapering to a single tip](../images/cone.webp)

*The preview includes the tip to show where the rulings converge. Curvature is evaluated away from the tip.*

$X=(v\cos u,v\sin u,bv)$ for $b>0$, $u$ periodic and $v>0$ on the upper nappe. The meridians are straight and the outward chart normal is $(b\cos u,b\sin u,-1)/\sqrt{1+b^2}$.

$$
\kappa_u=-\frac{b}{v\sqrt{1+b^2}},\qquad
\kappa_v=0,\qquad
K=0,\qquad H=-\frac{b}{2v\sqrt{1+b^2}}.
$$

Compare at $v=1$. At $v=0$ the chart loses rank and the cone tip has no regular tangent plane.

[MathCurve · Elliptic cone](https://mathcurve.com/surfaces.gb/coneelliptique/coneelliptique.shtml)

## Right helicoid

**SURF-HELICOID-001** · Parametric preset `helicoid` uses $a=0.4$.

![A helicoid winding around a straight vertical axis](../images/helicoid.webp)

*The surface twists around a straight axis that lies within the chart.*

$X=(v\cos u,v\sin u,au)$ for $a>0$ and real $u,v$. The angle $u$ is unwrapped because $u+2\pi$ advances the height by $2\pi a$. The chart is regular even at $v=0$. If $D=a^2+v^2$, the two forms have $(E,F,G)=(D,0,1)$ and $(e,f,g)=(0,a/\sqrt D,0)$.

$$
K=-\frac{a^2}{(a^2+v^2)^2},\qquad H=0.
$$

For the preset, $K=-6.25$ on the axis and $K=-2.56$ at $v=0.3$. Compare with the [catenoid](../index.md#catenoid), which is also minimal but has circular parallels.

[MathCurve · Right helicoid](https://mathcurve.com/surfaces.gb/helicoiddroit/helicoiddroit.shtml)

## Elliptic paraboloid

**SURF-ELLIPTICPARABOLOID-001** · Parametric preset `paraboloid` corresponds to $a=b=0.6$ after switching from polar to Cartesian coordinates. The height-graph preset `graph_paraboloid` uses $a=b=0.3$.

![A bowl-shaped elliptic paraboloid with a Cartesian grid](../images/ellipticparaboloid.webp)

*The Cartesian grid stays regular at the bowl’s lowest point. The preview uses $a=b=0.6$.*

Use the upward graph $X=(u,v,au^2+bv^2)$ with $a,b>0$ and real $u,v$. Set $D=1+4a^2u^2+4b^2v^2$. The height-graph formulas give

$$
K=\frac{4ab}{D^2},\qquad
H=\frac{a(1+4b^2v^2)+b(1+4a^2u^2)}{D^{3/2}}.
$$

At the vertex, $K=4ab$ and $H=a+b$ for the upward normal. The polar chart of the parametric preset collapses at radius zero and its chart normal points downward at positive radius. Use the Cartesian chart to evaluate the vertex directly.

[MathCurve · Elliptic paraboloid](https://mathcurve.com/surfaces.gb/paraboloidelliptic/paraboloidelliptic.shtml)

## Hyperbolic paraboloid

**SURF-HYPERBOLICPARABOLOID-001** · Parametric preset `hyperbolicParaboloid`.

![A saddle surface with two families of straight grid lines](../images/hyperbolicparaboloid.webp)

*Both families of chart lines are straight.*

$X=(u,v,uv)$ for real $u,v$. Fix either parameter to get a straight line. With $D=1+u^2+v^2$,

$$
K=-\frac{1}{D^2},\qquad H=-\frac{uv}{D^{3/2}}.
$$

The origin has equal and opposite principal curvatures. Compare with $(1,1)$, where the surface still has $K<0$ and its signed $H$ is negative.

[MathCurve · Hyperbolic paraboloid](https://mathcurve.com/surfaces.gb/paraboloidhyperbolic/paraboloidhyperbolic.shtml)

## Enneper surface

**SURF-ENNEPER-001** · Parametric preset `enneper`.

![A central Enneper patch with two raised and two lowered sides](../images/enneper.webp)

*The preview shows the local chart on $[-0.8,0.8]^2$.*

$$
X=(u-u^3/3+uv^2,\ v-v^3/3+vu^2,\ u^2-v^2).
$$

For real $u,v$, set $D=1+u^2+v^2$. The forms have $(E,F,G)=(D^2,0,D^2)$ and $(e,f,g)=(2,0,-2)$, so

$$
K=-\frac{4}{D^4},\qquad H=0.
$$

The polynomial chart is an immersion everywhere. Large plotted patches can intersect themselves, so a spatial intersection may correspond to multiple parameter points. A small patch such as $[-0.8,0.8]^2$ keeps the comparison local.

[MathCurve · Enneper surface](https://mathcurve.com/surfaces.gb/enneper/enneper.shtml)

## Pseudosphere

**SURF-PSEUDOSPHERE-001** · Parametric preset `pseudosphere` uses $a=1$.

![A pseudosphere with a broad circular rim and a tapering end](../images/pseudosphere.webp)

*The plotted interval $0.3 \le v \le 2.3$ keeps the patch within the regular branch.*

$$
X=a(\operatorname{sech}v\cos u,\operatorname{sech}v\sin u,v-\tanh v)
$$

with $a>0$, $u$ periodic and $v>0$. Write $s=\operatorname{sech}v$, $t=\tanh v$. The [revolution formulas](../../curvature/revolution/index.md) give $\kappa_u=-t/(as)$ and $\kappa_v=s/(at)$, hence

$$
K=-\frac{1}{a^2},\qquad H=\frac{s^2-t^2}{2ast}.
$$

The rim $v=0$ has zero meridian speed in this chart. Use a strictly positive interval such as $0.3\le v\le2.3$ for curvature comparisons.

[MathCurve · Pseudosphere](https://mathcurve.com/surfaces.gb/pseudosphere/pseudosphere.shtml)

## Dini surface

**SURF-DINI-001** · Parametric preset `dini` uses $a=1$, $b=0.2$.

![A Dini surface winding upward over two turns](../images/dini.webp)

*The rise between successive turns shows the effect of the screw motion.*

$$
X=(a\sin v\cos u,\ a\sin v\sin u,\ a[\cos v+\log\tan(v/2)]+bu)
$$

with $a>0$, $b\ne0$, $u$ unwrapped and $0<v<\pi/2$. Put $s=\sin v$, $c=\cos v$ and $L=\sqrt{a^2+b^2}$. The area density is $acL$. The second form coefficients are $(-a^2sc,\ abc,\ a^2c/s)/L$. Thus

$$
K=-\frac{1}{L^2},\qquad H=\frac{s^2-c^2}{2scL}.
$$

The logarithm diverges toward $v=0$. At $v=\pi/2$, the $v$ derivative vanishes. The preset interval $0.25\le v\le1.35$ stays inside the regular branch and crosses $H=0$ at $v=\pi/4$.

[MathCurve · Dini’s surface](https://mathcurve.com/surfaces.gb/dini/dini.shtml)

## Möbius strip

**SURF-MOBIUS-001** · Parametric preset `mobius` uses $R=1$ and app parameter $v_{\rm app}=2v$.

![A Möbius strip with a single half-twist around a central opening](../images/mobius.webp)

*Following the width direction around the ring returns it reversed.*

Set $\rho=R+v\cos(u/2)$ and $D=\rho^2+v^2/4$ with $R>0$ and $|v|<R$. Use $X=(\rho\cos u,\rho\sin u,v\sin(u/2))$. For finite half-width $0<w<R$, crop to $|v|\le w$ and glue $(0,v)$ to $(2\pi,-v)$.

$$
K=-\frac{R^2}{4D^2},\qquad
H=-\frac{\sin(u/2)(\rho^2+v^2/2)}{2D^{3/2}}.
$$

The forms have $(E,F,G)=(D,0,1)$, $g=0$ and $f=-R/(2\sqrt D)$. The chart extends to real $u$ and satisfies $X(u+2\pi,-v)=X(u,v)$. The gluing preserves $K$ and reverses the local normal and the sign of $H$. A mesh seam therefore needs a reversed width index. At $(\pi,0)$ and $(3\pi,0)$ with $R=1$, the spatial point is the same, $K=-1/4$ at both, and local $H$ is $-1/2$ and $+1/2$ respectively.

[MathCurve · Möbius strip](https://mathcurve.com/surfaces.gb/mobius/mobius.shtml)

## Scherk graph

**SURF-SCHERK-001** · In Math3D’s custom height graph, enter `log(cos(y)/cos(x))` on a box strictly within $(-\pi/2,\pi/2)^2$.

![A Scherk graph with opposing rising and falling sides](../images/scherk.webp)

*The graph is clipped to $[-1.2,1.2]^2$ to keep it inside the log-cosine domain.*

For $h(u,v)=\log(\cos v/\cos u)$, let $p=\tan u$ and $q=-\tan v$. Then $A=1+p^2$, $B=0$ and $C=-(1+q^2)$.

$$
K=-\frac{(1+p^2)(1+q^2)}{(1+p^2+q^2)^2},\qquad H=0.
$$

Clipping the graph to $[-1.2,1.2]^2$ keeps it away from the boundary where one of the separate log-cosine terms diverges. Math3D’s [implicit Scherk preset](../../curvature/implicit/index.md#scherk-and-the-gyroid-level-set) displays the second, singly periodic Scherk surface.

[MathCurve · Scherk surfaces](https://mathcurve.com/surfaces.gb/scherk/scherk.shtml)
