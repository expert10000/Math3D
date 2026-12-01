# S07 · Curvature of height graphs

Write $X(x,y)=(x,y,h(x,y))$ for a $C^2$ height function. Set $p=h_x$, $q=h_y$, $A=h_{xx}$, $B=h_{xy}$, $C=h_{yy}$ and $W^2=1+p^2+q^2$. The chart is regular everywhere on the open domain of $h$. Its normal is $(-p,-q,1)/W$.

The tangent vectors give $E=1+p^2$, $F=pq$, $G=1+q^2$ and $EG-F^2=W^2$. The second derivatives point in the vertical direction, so $(e,f,g)=(A,B,C)/W$. With $S=-dn$,

$$
K=\frac{AC-B^2}{W^4},\qquad
H=\frac{(1+q^2)A-2pqB+(1+p^2)C}{2W^3}.
$$

At a critical point of $h$, $p=q=0$, so $K=\det(\operatorname{Hess}h)$ and $H=\frac12\operatorname{tr}(\operatorname{Hess}h)$. The minimal graph equation sets the numerator of $H$ to zero throughout the chart. The saddle $h=xy$ has $H=0$ at the origin, while at $(1,1)$ it has $H=-1/(3\sqrt 3)$.

The same graph is the regular level set $\Phi=z-h(x,y)=0$. This choice of $\Phi$ gives the same upward normal in the [implicit formula](../implicit/index.md). A Math3D preset can place the vertical axis along $y$ and use a different normal convention. Compare signed quantities after aligning the normals.

See the worked [elliptic paraboloid](../../catalogue/worked/index.md#elliptic-paraboloid), [hyperbolic paraboloid](../../catalogue/worked/index.md#hyperbolic-paraboloid) and [Scherk graph](../../catalogue/worked/index.md#scherk-graph).

Registry IDs **F-GEO-007-01**, **F-GEO-007-02**, **F-GEO-007-03**.

[Bibliography](../../../bibliography/index.md)
