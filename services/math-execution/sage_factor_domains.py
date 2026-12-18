"""Fixed qualification cases only. Run with sage -python."""
import json
from sage.all import GF, QQ, PolynomialRing


def factors(base):
    x = PolynomialRing(base, "x").gen()
    result = (x**4 - 1).factor()
    if result.unit() != 1:
        raise ValueError("Unexpected leading unit")
    return [[int(c) for c in f.list()] for f, m in result for _ in range(m)]


field = GF(5)
a, b = field(3), field(4)
print("MATH3D_FACTOR " + json.dumps({
    "variable": "x", "order": "ascending", "embedding": "canonical prime subfield",
    "rational": factors(QQ), "prime": 5, "finite": factors(field),
    "arithmetic": [int(a+b), int(a*b), int(a**-1)]
}))
