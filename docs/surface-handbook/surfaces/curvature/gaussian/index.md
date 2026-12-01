# Gaussian curvature

**F-GEO-006-01** · Regular $C^2$ parametric surfaces

Let $I$ and $II$ be the matrices of the [first](../../foundations/first-fundamental-form.md) and [second](../../foundations/second-fundamental-form.md) fundamental forms. Since $S=I^{-1}II$, multiplicativity of the determinant gives

$$
K=\det S=\frac{\det II}{\det I}=\frac{eg-f^2}{EG-F^2}.
$$

The denominator is positive in a regular chart. Reversing the normal negates the two rows of $II$, so its determinant and $K$ are unchanged.

For the radius-$R$ sphere with outward normal, $S=-(1/R)\,\mathrm{Id}$ and $K=1/R^2$. The [ring torus](../../catalogue/index.md#ring-torus) shows all three signs of $K$. With major radius $2$ and minor radius $1$, $K$ is $1/3$ at the outer equator, $-1$ at the inner equator, and $0$ at the top.

For numerical evaluation, estimate derivatives using centered differences at points where the chart is regular. An ill-conditioned metric amplifies errors. The starter benchmarks compare $K$ and $H$ with closed-form values using an explicit step and absolute tolerance for each case.

[Bronshtein, §3.6.3.4, pp. 247–249, and Arapura, §0.1](../../../bibliography/index.md).
