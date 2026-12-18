"""One Sage job. Input is validated by the main process before launch."""
import json
import sys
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
    print(json.dumps(run(json.load(sys.stdin))))
