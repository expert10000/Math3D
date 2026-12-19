"""Isolated optional scientific worker. All numeric experiments use [0,1]."""
import json
import sys
from time import perf_counter
import numpy as np
import scipy
from scipy import integrate, optimize, interpolate
import sympy as sp


def coefficients(p):
    return [str(c) for c in reversed(p.all_coeffs())]


def run(request):
    method = request["method"]
    if method == "probe":
        return f"Python {sys.version.split()[0]} SymPy {sp.__version__} NumPy {np.__version__} SciPy {scipy.__version__}"
    rows = [[sp.Rational(c) for c in row] for row in request["rows"]]
    if method == "inverse":
        return [[str(c) for c in row] for row in sp.Matrix(rows).inv().tolist()]
    if method == "eigenvalues":
        if not sp.Matrix(rows).is_symmetric():
            raise ValueError("Expected symmetric matrix")
        return np.linalg.eigvalsh(np.asarray(rows, dtype=np.float64)).tolist()
    if method == "singularValues":
        return np.linalg.svd(np.asarray(rows, dtype=np.float64), compute_uv=False).tolist()
    if method == "rank":
        return str(sp.Matrix(rows).rank())
    if method == "determinant":
        return str(sp.Matrix(rows).det())
    x = sp.Symbol("x", positive=True) if request["domain"] == "positive" else sp.Symbol("x", real=True)
    p = sp.Poly.from_list(rows[0][::-1], x, domain=sp.QQ)
    outer = request.get("outer")
    if outer == "sqrtSquare":
        reduced = sp.simplify(sp.sqrt(p.as_expr()**2))
        if reduced == p.as_expr():
            return "identity"
        if reduced == -p.as_expr():
            return "negate"
        return "abs"
    if outer:
        f, g, name = {"sin": (sp.sin, sp.cos, "cos"), "cos": (sp.cos, sp.sin, "sin"),
                      "exp": (sp.exp, sp.exp, "exp")}[outer]
        multiplier = sp.cancel(sp.diff(f(p.as_expr()), x) / g(p.as_expr()))
        return {"factor": name, "multiplier": coefficients(sp.Poly(multiplier, x))}
    if method == "derivativeGcd":
        return coefficients(p.gcd(p.diff()).monic())
    if method == "rationalRoots":
        return [str(v) for v in p.ground_roots() if request["domain"] == "real" or v > 0]
    if method == "evaluate":
        return str(p.eval(sp.Rational(request.get("point", "1/2"))).evalf(request.get("digits", 50)))
    if method == "differentiate":
        return coefficients(p.diff())
    if method == "integrate":
        return coefficients(p.integrate())
    if method == "limit":
        return str(p.eval(0))
    if method == "evaluate50":
        return str(p.eval(sp.Rational(1, 2)).evalf(50))
    if method == "factor":
        unit, factors = p.factor_list()
        return [[str(unit)]] + [coefficients(q) for q, count in factors for _ in range(count)]
    if method in ("simplify", "expand"):
        return coefficients(p)
    f = np.polynomial.Polynomial(np.asarray(rows[0], dtype=np.float64))
    if method == "quadrature":
        value, error, *_info = integrate.quad(f, 0, 1, full_output=True)
        if len(_info) != 1 or error > 1e-9 * max(1, abs(value)):
            raise ArithmeticError("quadrature tolerance")
        return [value, error]
    if method == "root":
        return float(optimize.brentq(f, 0, 1))
    if method == "minimum":
        result = optimize.minimize_scalar(f, bounds=(0, 1), method="bounded")
        if not result.success:
            raise ArithmeticError("optimization failed")
        return [float(result.x), float(result.fun)]
    if method == "interpolate":
        grid = np.linspace(0, 1, 6)
        return float(interpolate.CubicSpline(grid, f(grid))(0.5))
    if method == "ode":
        result = integrate.solve_ivp(lambda t, y: f(t) * y, (0, 1), [1.0], rtol=1e-9, atol=1e-11)
        if not result.success:
            raise ArithmeticError("ODE integration failed")
        return float(result.y[0, -1])
    raise ValueError("unsupported operation")


if __name__ == "__main__":
    request = json.load(sys.stdin)
    timed = request.pop("measureWorker", False)
    start = perf_counter()
    result = run(request)
    if timed:
        result = {"value": result, "solveMs": (perf_counter() - start) * 1000}
    print(json.dumps(result, allow_nan=False))
