"""Compute an independent, approximate zeta probe using local mpmath."""
import argparse
from fractions import Fraction
import json
import re
import sys

import mpmath as mp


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
    with mp.workdps(digits + 16):
        s = mp.mpc(mp.mpf(re_value.numerator) / re_value.denominator, mp.mpf(im_value.numerator) / im_value.denominator)
        value = mp.zeta(s)
        return {
            "format": "math3d.rh-precision-probe", "version": 1, "provider": "mpmath 1.3.0",
            "digits": digits, "sigma": re_literal, "t": im_literal,
            "re": mp.nstr(value.real, digits), "im": mp.nstr(value.imag, digits),
        }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--digits", type=int, choices=(24, 50, 80, 120), default=50)
    parser.add_argument("sigma")
    parser.add_argument("t")
    args = parser.parse_args()
    if mp.__version__ != "1.3.0":
        parser.error("Use mpmath 1.3.0.")
    try:
        print(json.dumps(probe(args.sigma, args.t, args.digits), indent=2))
    except (ValueError, ZeroDivisionError) as error:
        sys.exit(str(error))
