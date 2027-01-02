"""Reproduce bounded zeta counts from certified contour image boxes."""
import argparse
from decimal import Decimal, localcontext
from fractions import Fraction
import json
from pathlib import Path
import re
import sys

try:
    import flint
    from flint import acb, arb, ctx
except ImportError:
    flint = None


class CoverageUnresolved(ValueError):
    """The provider exhausted its ability to establish boundary coverage."""


FIXTURE = Path(__file__).resolve().parents[1] / "packages/core/src/rhRectangleEvidence.generated.ts"
CASES = (
    ("First critical-line zero", (".499", ".501", "14.133", "14.136"), 1),
    ("Region below the first enclosure", (".45", ".55", "13", "13.25"), 0),
    ("Rectangle around the simple pole", (".9", "1.1", "-.1", ".1"), 0),
    ("First trivial zero", ("-2.05", "-1.95", "-.05", ".05"), 1),
)


def rational(text):
    if not re.fullmatch(r"[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)", text) or len(text) > 40:
        raise ValueError("Use finite decimal bounds with at most 40 characters.")
    return Fraction(text)


def real(value):
    return arb(value.numerator) / value.denominator


def exact_midpoint(value):
    mantissa, exponent = value.mid().man_exp()
    return Fraction(int(mantissa)) * Fraction(2) ** int(exponent)


def winding(vertices):
    count = 0
    for (x, y), (a, b) in zip(vertices, vertices[1:]):
        determinant = x * b - a * y
        if y <= 0 < b and determinant > 0:
            count += 1
        elif b <= 0 < y and determinant < 0:
            count -= 1
    return count


def certify(bounds, bits=128, max_depth=14, max_boxes=20000):
    x0, x1, y0, y1 = map(rational, bounds)
    if not (-8 <= x0 < x1 <= 8 and -100 <= y0 < y1 <= 100):
        raise ValueError("Use ordered bounds within [-8, 8] × [-100, 100].")
    if (y0 <= 0 <= y1 and 1 in (x0, x1)) or (x0 <= 1 <= x1 and 0 in (y0, y1)):
        raise ValueError("The pole s=1 is on the contour.")
    poles = int(x0 < 1 < x1 and y0 < 0 < y1)
    corners = [(x0, y0), (x1, y0), (x1, y1), (x0, y1), (x0, y0)]
    with ctx.workprec(bits):
        vertices = {}
        boxes = 0
        visited = 0
        polygon = []

        def vertex(point):
            if point not in vertices:
                z = acb(*map(real, point)).zeta()
                if not z.is_finite() or z.contains(0):
                    raise CoverageUnresolved("Arb could not resolve a contour vertex away from zero.")
                vertices[point] = (exact_midpoint(z.real), exact_midpoint(z.imag))
            return vertices[point]

        def cover(a, b, depth):
            nonlocal boxes, visited
            visited += 1
            if visited > max_boxes:
                raise CoverageUnresolved("Contour subdivision budget exhausted.")
            image = acb(real(a[0]).union(real(b[0])), real(a[1]).union(real(b[1]))).zeta()
            va, vb = vertex(a), vertex(b)
            if image.is_finite() and not image.contains(0) and all(
                image.contains(acb(*map(real, point))) for point in (va, vb)
            ):
                boxes += 1
                polygon.append(vb)
                return
            if depth >= max_depth:
                raise CoverageUnresolved("Arb could not exclude zero along the entire contour.")
            mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
            cover(a, mid, depth + 1)
            cover(mid, b, depth + 1)

        # Each convex image box contains the true arc and its replacement
        # polygon edge. At shared endpoints, straight interpolation stays in
        # both adjacent boxes. The two closed paths are homotopic off zero.
        polygon.append(vertex(corners[0]))
        for a, b in zip(corners, corners[1:]):
            cover(a, b, 0)
        index = winding(polygon)
        zeros = index + poles
        if zeros < 0:
            raise ValueError("Inconsistent winding and pole count.")
        return {"bounds": list(bounds), "bits": bits, "imageBoxes": boxes,
                "winding": index, "poles": poles, "zerosWithMultiplicity": zeros}


def refine(bounds, bits, steps):
    root = certify(bounds, bits)
    if not steps:
        return root
    active = root
    reason = "The initial rectangle must contain exactly one zero with multiplicity."
    for _ in range(steps if root["zerosWithMultiplicity"] == 1 else 0):
        bounds = active["bounds"]
        axis = 0 if rational(bounds[1]) - rational(bounds[0]) >= rational(bounds[3]) - rational(bounds[2]) else 2
        with localcontext() as decimal_context:
            decimal_context.prec = 100
            midpoint = format((Decimal(bounds[axis]) + Decimal(bounds[axis + 1])) / 2, "f")
        if len(midpoint) > 40:
            reason = "The next exact midpoint exceeds the decimal input budget."
            break
        a, b = list(bounds), list(bounds)
        a[axis + 1] = b[axis] = midpoint
        try:
            halves = [certify(child, bits, max_depth=10, max_boxes=2000) for child in (a, b)]
        except (CoverageUnresolved, ValueError) as error:
            reason = str(error)
            break
        if sorted(child["zerosWithMultiplicity"] for child in halves) != [0, 1]:
            reason = "The child counts did not identify a unique enclosing half."
            break
        active = next(child for child in halves if child["zerosWithMultiplicity"] == 1)
        reason = "Refinement budget reached."
    return {**root, "isolation": {"lastVerified": active, "reason": reason}}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--write", action="store_true")
    mode.add_argument("--bounds", nargs=4, metavar=("MIN_RE", "MAX_RE", "MIN_IM", "MAX_IM"))
    parser.add_argument("--bits", type=int, choices=(96, 128, 192, 256), default=128)
    parser.add_argument("--refine", type=int, choices=range(7), default=0)
    args = parser.parse_args()
    if args.bounds:
        envelope = {"bounds": args.bounds, "bits": args.bits}
        if flint is None or (flint.__version__, flint.__FLINT_VERSION__) != ("0.8.0", "3.3.1"):
            print(json.dumps({**envelope, "status": "inconclusive", "reason": "Pinned Python-FLINT provider unavailable"}))
            sys.exit(2)
        try:
            receipt = refine(args.bounds, args.bits, args.refine)
        except CoverageUnresolved as error:
            print(json.dumps({**envelope, "status": "inconclusive", "reason": str(error)}))
            sys.exit(2)
        except ValueError as error:
            print(json.dumps({**envelope, "status": "failure", "reason": str(error)}))
            sys.exit(1)
        print(json.dumps({**receipt, "status": "success", "provider": "Python-FLINT 0.8.0 / FLINT 3.3.1"}, indent=2))
        return
    if flint is None or (flint.__version__, flint.__FLINT_VERSION__) != ("0.8.0", "3.3.1"):
        parser.error("Use Python-FLINT 0.8.0 / FLINT 3.3.1.")
    rows = []
    for name, bounds, count in CASES:
        receipt = certify(bounds)
        if receipt["zerosWithMultiplicity"] != count:
            raise ValueError(f"{name}: unexpected count.")
        rows.append({"name": name, **receipt})
    output = "// Generated by scripts/rh-rectangle-evidence.py --write.\nexport const RH_RECTANGLE_EVIDENCE = "
    output += json.dumps(rows, indent=2) + " as const;\n"
    if args.write:
        FIXTURE.write_text(output, encoding="utf-8", newline="\n")
    elif FIXTURE.read_text(encoding="utf-8") != output:
        raise ValueError("The committed contour receipts differ from the reproduced counts.")
    print(f"PASS: {len(rows)} rectangular contour receipts.")


if __name__ == "__main__":
    try:
        main()
    except ValueError as error:
        sys.exit(str(error))
