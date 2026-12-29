"""Optional local mpmath reference for the fixed RH-S01–RH-S14 corpus."""
import json
import math
import sys
import time

import mpmath as mp


def primes_through(limit):
    return [n for n in range(2, limit + 1)
            if all(n % d for d in range(2, math.isqrt(n) + 1))]


def value(study):
    method = study["id"]
    a, b = mp.mpf(study["a"]), mp.mpf(study["b"])
    s = mp.mpc(study["sigma"], study["t"])
    n = study["selected"]
    if method == "RH-S01":
        return a**b
    if method == "RH-S02":
        return mp.exp(s * (mp.log(mp.mpc(a, b)) + 2 * mp.pi * 1j * study["branch"]))
    if method == "RH-S03":
        return n**(-s)
    if method in ("RH-S04", "RH-S05", "RH-S06"):
        return mp.fsum((-1 if method == "RH-S06" and k % 2 == 0 else 1) * k**(-s)
                       for k in range(1, n + 1))
    if method in ("RH-S07", "RH-S09"):
        return mp.zeta(s)
    if method == "RH-S08" and study["field"]["expression"] == "z^2":
        return s**2
    if method == "RH-S10":
        return mp.siegelz(s.imag)
    if method == "RH-S11":
        return mp.zetazero(1).imag
    if method == "RH-S12":
        return mp.fprod(1 / (1 - p**(-s)) for p in primes_through(n))
    if method == "RH-S13":
        return s * (s - 1) * mp.pi**(-s / 2) * mp.gamma(s / 2) * mp.zeta(s) / 2
    if method == "RH-S14":
        contributions = []
        for prime in primes_through(int(a)):
            power = prime
            while power <= a:
                contributions.append(mp.log(prime))
                power *= prime
        return mp.fsum(contributions)
    raise ValueError(f"No reference fixture for {method}")


def measure(study):
    with mp.workprec(200):
        reference = value(study)
        pair = [float(mp.re(reference)), float(mp.im(reference))]
    with mp.workprec(53):
        value(study)
        times = []
        for _ in range(10):
            start = time.perf_counter()
            value(study)
            times.append((time.perf_counter() - start) * 1000)
    times.sort()
    return {"id": study["id"], "pair": pair, "p50Ms": times[4], "p95Ms": times[9]}


if __name__ == "__main__":
    print(json.dumps({"provider": "mpmath", "version": mp.__version__, "referenceBits": 200,
                      "timingBits": 53, "timedRuns": 10, "rows": [measure(s) for s in json.load(sys.stdin)]}))
