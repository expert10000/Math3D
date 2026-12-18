"""Run with sage -python -m unittest discover -s services/math-execution -p test_sage_parity.py"""
import importlib.util
from pathlib import Path
import sys
import unittest


@unittest.skipUnless(importlib.util.find_spec("sage"), "SageMath unavailable")
class Parity(unittest.TestCase):
    def test_existing_dossiers(self):
        sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "sage-worker" / "service"))
        import sage_runner
        from sage_worker import run
        from sage.all import QQ, PolynomialRing
        ring = PolynomialRing(QQ, "x")
        rows = [["1/2", "1"], ["1", "2"]]
        dossier = sage_runner._matrix_linear_dossier("matrix.linearDossier", {
            "format": "math3d.sage-matrix-dossier", "schemaVersion": 1, "matrix": rows})["result"]
        self.assertEqual(run(dict(method="rank", rows=rows)), str(dossier["rank"]))
        prior = sage_runner._polynomial_dossier("polynomial.dossier", {
            "variables": ["x"], "polynomial": "(x-1)^2*(x+2)"})["result"]
        def compute(method):
            return run(dict(method=method, rows=[["2", "-3", "0", "1"]], domain="real"))
        for method, field in [("differentiate", "derivative"), ("derivativeGcd", "derivativeGcd")]:
            self.assertEqual(ring([QQ(c) for c in compute(method)]), ring(prior[field]))
        product = ring.one()
        for row in compute("factor"):
            product *= ring([QQ(c) for c in row])
        self.assertEqual(product, ring(prior["polynomial"]))
        self.assertEqual(sorted(compute("rationalRoots")), ["-2", "1"])
