# S08 · Surface measurements

For a regular parametrization $X$ that covers the region once, integrate the [area element](../foundations/first-fundamental-form.md) over the parameter domain $D$.

$$
A=\int_D\|X_u\times X_v\|\,du\,dv.
$$

The same formula weights a scalar surface integral by inserting the surface density $\rho(X(u,v))$ into the integrand. If the region needs multiple charts, partition it into pieces so positive-area overlaps are counted only once.

## Sphere and ring torus

On the sphere the area density is $R^2\sin v$ for $0<v<\pi$. Integrating it over $0<u<2\pi$ gives $4\pi R^2$. The seam and poles have zero area.

For the ring torus the density is $r(R+r\cos v)$. The cosine term integrates to zero over a full period, leaving $A=4\pi^2Rr$.

## Mesh approximation

An inscribed triangle with vertices $a,b,c$ has area $\frac12\|(b-a)\times(c-a)\|$. Summing those triangle areas measures the mesh. Compare that sum against the smooth formula at increasing resolution before interpreting areas as converged. The periodic seam should describe the same geometry on both sides, and each triangle should be counted once.

Run `python -m benchmarks.area` from the repository root to reproduce the sphere and torus comparisons. Each rectangular parameter cell is split into two triangles. The benchmark checks decreasing relative error on 16, 32 and 64 divisions per axis and requires relative error below 0.3% on the finest grid.

Registry ID: **F-GEO-008-01**.

[Bronshtein §8.5.1 and Paternain Ch. 2](../../bibliography/index.md).
