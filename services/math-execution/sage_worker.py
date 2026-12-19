"""One Sage job. Input is validated by the main process before launch."""
import json
import sys
from time import perf_counter
from sage.all import QQ, PolynomialRing, matrix
from sage.version import version


def coefficients(p):
    return [str(c) for c in p.list()] or ["0"]


def run(request):
    method = request["method"]
    if method == "probe":
        return version
    rows = [[QQ(c) for c in row] for row in request["rows"]]
    if method in ("rank", "determinant", "inverse"):
        m = matrix(QQ, rows)
        if method == "inverse":
            return [[str(c) for c in row] for row in m.inverse().rows()]
        return str(m.rank() if method == "rank" else m.det())
    p = PolynomialRing(QQ, "x")(rows[0])
    outer = request.get("outer")
    if outer == "sqrtSquare":
        if all(request["domain"] == "positive" or i % 2 == 0 for i in p.exponents()):
            if all(c >= 0 for c in p.list()):
                return "identity"
            if all(c <= 0 for c in p.list()):
                return "negate"
        return "abs"
    if outer:
        from sage.all import SR, sin, cos, exp
        x = SR.var("x")
        f, g, name = {"sin": (sin, cos, "cos"), "cos": (cos, sin, "sin"), "exp": (exp, exp, "exp")}[outer]
        multiplier = (f(p(x)).diff(x) / g(p(x))).simplify_rational()
        return {"factor": name, "multiplier": coefficients(p.parent()(multiplier))}
    if method == "factor":
        f = p.factor()
        return [[str(f.unit())]] + [coefficients(q) for q, count in f for _ in range(count)]
    if method == "differentiate":
        return coefficients(p.derivative())
    if method == "integrate":
        return coefficients(p.integral())
    if method == "limit":
        return str(p[0])
    if method == "derivativeGcd":
        return coefficients(p.gcd(p.derivative()).monic())
    if method == "rationalRoots":
        return [str(x) for x in p.roots(multiplicities=False) if request["domain"] == "real" or x > 0]
    if method in ("simplify", "expand"):
        return coefficients(p)
    raise ValueError("unsupported operation")


if __name__ == "__main__":
    request = json.load(sys.stdin)
    timed = request.pop("measureWorker", False)
    start = perf_counter()
    result = run(request)
    if timed:
        result = {"value": result, "solveMs": (perf_counter() - start) * 1000}
    print(json.dumps(result, allow_nan=False))
