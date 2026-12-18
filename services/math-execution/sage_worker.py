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
    if method in ("rank", "determinant"):
        m = matrix(QQ, rows)
        return str(m.rank() if method == "rank" else m.det())
    p = PolynomialRing(QQ, "x")(rows[0])
    if method == "factor":
        f = p.factor()
        return [[str(f.unit())]] + [coefficients(q) for q, count in f for _ in range(count)]
    if method == "differentiate":
        return coefficients(p.derivative())
    if method == "simplify":
        return coefficients(p)
    raise ValueError("unsupported operation")


print(json.dumps(run(json.load(sys.stdin))))
