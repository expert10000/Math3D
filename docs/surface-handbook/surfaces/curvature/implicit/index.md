# Implicit surface curvature

**F-GEO-006-04** · Regular $C^2$ level sets

Let $\Phi=0$ describe the surface, $g=\nabla\Phi$ be nonzero, and $B=\operatorname{Hess}\Phi$. The gradient normal is $n=g/\|g\|$. Use the shape operator $S=-dn$.

$$
K=\frac{g^\mathsf{T}\operatorname{adj}(B)g}{\|g\|^4},
\qquad
H=\frac{g^\mathsf{T}Bg-\|g\|^2\operatorname{tr} B}{2\|g\|^3}.
$$

## Derivation

For a tangent vector $w$, differentiating the normalized gradient gives $dn(w)=(\mathrm{Id}-nn^\mathsf{T})Bw/\|g\|$. In an orthonormal tangent frame, $S$ is therefore the negative tangential $2\times2$ block of $B$ divided by $\|g\|$.

Complete the frame by $n$. The determinant of the tangential block is the $n,n$ cofactor $n^\mathsf{T}\operatorname{adj}(B)n$. Its trace is $\operatorname{tr}B-n^\mathsf{T}Bn$. These identities give the displayed formulas without requiring $B$ to be invertible.

For $\Phi=x^2+y^2+z^2-R^2$, the normal points outward and the formulas give $K=1/R^2$ and $H=-1/R$. For the plane $\Phi=z$ both curvatures vanish. Negating $\Phi$ reverses $H$ and preserves $K$.

[Gradient normals and the shape operator in Paternain, Chs. 1–2](../../../bibliography/index.md#paternains-differential-geometry-notes).

## Scherk and the gyroid level set

Math3D’s implicit `scherk` preset evaluates $\Phi=\sin z-\sinh x\,\sinh y$. This is the singly periodic Scherk surface, distinct from the first Scherk surface shown as a [height graph](../../catalogue/worked/index.md#scherk-graph). At the origin, $n=(0,0,1)$, the Hessian’s tangential block has off-diagonal entries $-1$ and diagonal entries zero, so $K=-1$ and $H=0$.

The editable gyroid preset uses a scaled form of

$$
\Phi=\sin x\cos y+\sin y\cos z+\sin z\cos x.
$$

This trigonometric level set gives a nodal approximation to the exact minimal gyroid. The distinction can be checked at $P=(\arctan(1/2),0,-\pi/6)$, where $\Phi(P)=0$, $\|\nabla\Phi(P)\|^2=13/5$, and the implicit formulas give $K=-135/676$ and $H=-3\sqrt{13}/1352$ for the gradient normal. For the preset $\Phi(1.4x,1.4y,1.4z)$, compare at $P/1.4$ and multiply those values by $1.4^2$ and $1.4$, respectively.

[MathCurve · Scherk surfaces](https://mathcurve.com/surfaces.gb/scherk/scherk.shtml) · [MathCurve · Gyroid](https://mathcurve.com/surfaces.gb/Gyroide/gyroide.shtml)
