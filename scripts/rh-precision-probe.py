"""Compute an independent, approximate zeta probe using local mpmath."""
import argparse
from fractions import Fraction
from functools import lru_cache
import json
import re
import sys

try:
    import mpmath as mp
except ImportError:
    sys.exit("Local mpmath provider unavailable. Install mpmath 1.3.0 to run this experiment.")


def exact(text):
    if len(text) > 96 or not re.fullmatch(
        r"[+-]?(?:[0-9]+\s*/\s*[+-]?[0-9]+|(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]{1,3})?)", text
    ):
        raise ValueError("Use exact rational or decimal coordinates.")
    parts = text.split("/")
    return Fraction(*(int(p) for p in parts)) if len(parts) == 2 else Fraction(text)


def probe(re_literal, im_literal, digits):
    re_value, im_value = exact(re_literal), exact(im_literal)
    if not (-8 <= re_value <= 8 and -100 <= im_value <= 100) or (re_value, im_value) == (1, 0):
        raise ValueError("Use -8 ≤ Re(s) ≤ 8 and |Im(s)| ≤ 100 away from the pole.")
    real, imaginary = evaluate(re_value, im_value, digits)
    return {
        "format": "math3d.rh-precision-probe", "version": 1, "provider": "mpmath 1.3.0",
        "digits": digits, "sigma": re_literal, "t": im_literal, "re": real, "im": imaginary,
    }


def evaluate(re_value, im_value, digits):
    with mp.workdps(digits + 16):
        s = mp.mpc(mp.mpf(re_value.numerator) / re_value.denominator, mp.mpf(im_value.numerator) / im_value.denominator)
        value = mp.zeta(s)
        return mp.nstr(value.real, digits), mp.nstr(value.imag, digits)


@lru_cache(maxsize=512)
def cached_grid_point(real, imaginary, digits):
    return evaluate(real, imaginary, digits)


def grid(bounds, size, digits, cancelled=lambda: False):
    if not 2 <= size <= 17 or digits not in (24, 50, 80, 120):
        raise ValueError("Use 2–17 samples per axis and 24, 50, 80 or 120 digits.")
    left, right, bottom, top = map(exact, bounds)
    if not (-8 <= left < right <= 8 and -100 <= bottom < top <= 100):
        raise ValueError("Grid bounds exceed the provider domain or have zero or reversed extent.")
    cells = []
    for row in range(size):
        imaginary = top - row * (top - bottom) / (size - 1)
        for column in range(size):
            if cancelled():
                raise InterruptedError("Grid calculation cancelled.")
            real = left + column * (right - left) / (size - 1)
            cell = {"sigma": str(real), "t": str(imaginary)}
            if max(len(cell["sigma"]), len(cell["t"])) > 96:
                raise ValueError("An exact grid coordinate exceeds the workspace limit of 96 characters.")
            if real == 1 and imaginary == 0:
                cell["status"] = "pole"
            else:
                cell["re"], cell["im"] = cached_grid_point(real, imaginary, digits)
                cell["status"] = "ok"
            cells.append(cell)
    return {"format": "math3d.rh-precision-grid", "version": 1, "provider": "mpmath " + mp.__version__,
            "evidence": "numerical", "bounds": list(bounds), "size": size, "digits": digits, "cells": cells}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--digits", type=int, choices=(24, 50, 80, 120), default=50)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--grid", nargs=4, metavar=("LEFT", "RIGHT", "BOTTOM", "TOP"))
    mode.add_argument("--grid-bounds", type=json.loads, help=argparse.SUPPRESS)
    parser.add_argument("--size", type=int, default=9)
    parser.add_argument("coordinates", nargs="*")
    args = parser.parse_args()
    if mp.__version__ != "1.3.0":
        parser.error("Use mpmath 1.3.0.")
    try:
        bounds = args.grid if args.grid is not None else args.grid_bounds
        if bounds is not None and not args.coordinates:
            if not isinstance(bounds, list) or len(bounds) != 4 or not all(isinstance(v, str) for v in bounds):
                raise ValueError("Use four exact grid bounds.")
            result = grid(bounds, args.size, args.digits)
        elif bounds is None and len(args.coordinates) == 2:
            result = probe(*args.coordinates, args.digits)
        else:
            parser.error("Supply sigma and t, or four --grid bounds.")
        print(json.dumps(result, indent=2))
    except KeyboardInterrupt:
        sys.exit("Calculation cancelled.")
    except (ValueError, ZeroDivisionError) as error:
        sys.exit(str(error))
