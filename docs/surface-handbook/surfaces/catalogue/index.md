# Analytical surface catalogue

[Try surface Color by fields and examples in Geometry](../foundations/geometry-color-by.md).

All formulas below use $S=-dn$ and the chart normal $n=(X_u\times X_v)/\|X_u\times X_v\|$.

## Plane

**SURF-PLANE-001** · Flat and ruled

![A square patch of a horizontal plane](images/plane.webp)

*The chart grid lies in a single plane.*

$X=(u,v,0)$ for real $u,v$. The metric is Euclidean, the normal is constant, and $K=H=0$.

## Sphere

**SURF-SPHERE-001** · Quadric and surface of revolution

![A sphere with meridian and parallel grid lines](images/sphere.webp)

*The circles of latitude shrink to points at the poles.*

$X=R(\sin v\cos u,\sin v\sin u,\cos v)$ with $R>0$, $0<u<2\pi$ and $0<v<\pi$ in the chart. The chart normal points inward, so $K=1/R^2$ and $H=1/R$. Reversing to the outward normal gives $H=-1/R$. The angular chart omits a seam and the poles. Use another chart there.

## Cylinder

**SURF-CYLINDER-001** · Quadric, ruled and a surface of revolution

![An open circular cylinder with straight vertical rulings](images/cylinder.webp)

*The chart follows circular parallels and straight, vertical rulings.*

$X=(R\cos u,R\sin u,v)$ with $R>0$, $0<u<2\pi$ and real $v$. The chart normal points outward. The principal curvatures are $-1/R$ and $0$, giving $K=0$ and $H=-1/(2R)$.

## Ring torus

**SURF-TORUS-001** · Surface of revolution

![A ring torus with its central opening visible](images/torus.webp)

*The inner and outer sides of the ring have opposite signs of Gaussian curvature.*

$X=((R+r\cos v)\cos u,(R+r\cos v)\sin u,r\sin v)$ with $R>r>0$. Both angles are periodic. Work in a local chart at any angle, including across a periodic seam.

The outward chart normal is $(\cos u\cos v,\sin u\cos v,\sin v)$. The diagonal metric has $E=(R+r\cos v)^2$ and $G=r^2$. The second form has $e=-(R+r\cos v)\cos v$ and $g=-r$. The principal curvatures are $-\cos v/(R+r\cos v)$ and $-1/r$ and

$$
K=\frac{\cos v}{r(R+r\cos v)}.
$$

## Catenoid

**SURF-CATENOID-001** · Minimal surface and surface of revolution

![A catenoid narrowing to a circular waist between two flared ends](images/catenoid.webp)

*The flared ends meet at a circular waist.*

$X=(a\cosh v\cos u,a\cosh v\sin u,av)$ with $a>0$, $u$ periodic and real $v$. The metric has $E=G=a^2\cosh^2 v$ and $F=0$. The second form has $e=-a$, $g=a$, and $f=0$. Therefore $H=0$ and $K=-1/(a^2\cosh^4 v)$.

## More worked surfaces

[Browse the expanded catalogue](worked/index.md) for the circular cone, right helicoid, elliptic and hyperbolic paraboloids, Enneper surface, pseudosphere, Dini surface, Möbius strip and Scherk graph.

## Verification

Run the following command from the reference repository. Each case evaluates the registered closed form and compares it with a separate centered finite-difference calculation from the coordinates. The checks include normal reversal, the helicoid axis and two chart representatives of a point on the Möbius strip.

    python -m benchmarks.run
