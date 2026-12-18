import json
import math
from pathlib import Path
import subprocess
import sys
import unittest
from python_worker import run


class ScientificTests(unittest.TestCase):
    def compute(self, method, *rows):
        return run(dict(method=method, rows=rows, domain="real"))

    def test_exact(self):
        p = ["-1/2", "0", "1/2"]
        self.assertEqual(self.compute("differentiate", p), ["0", "1"])
        self.assertEqual(self.compute("integrate", p), ["0", "-1/2", "0", "1/6"])
        self.assertEqual(self.compute("factor", p), [["1/2"], ["-1", "1"], ["1", "1"]])
        self.assertEqual(self.compute("rank", ["1/2", "1"], ["1", "2"]), "1")
        self.assertEqual(self.compute("determinant", ["1/2", "0"], ["1", "3"]), "3/2")
        self.assertTrue(self.compute("evaluate50", ["1/3"]).startswith("0." + "3"*50))

    def test_numerics(self):
        self.assertAlmostEqual(self.compute("quadrature", ["0","0","1"])[0], 1/3, places=12)
        self.assertAlmostEqual(self.compute("root", ["-1/2","0","1"]), math.sqrt(0.5), places=11)
        self.assertAlmostEqual(self.compute("minimum", ["1","-1","1"])[0], 0.5)
        self.assertAlmostEqual(self.compute("interpolate", ["0","0","1"]), 0.25)
        self.assertAlmostEqual(self.compute("ode", ["1"]), math.e, places=8)
        for value, expected in zip(self.compute("singularValues", ["3","0"], ["0","2"]), [3.,2.], strict=True):
            self.assertAlmostEqual(value, expected, places=12)

    def test_extended(self):
        self.assertEqual(self.compute("inverse", ["1","2"], ["3","4"]), [["-2","1"],["3/2","-1/2"]])
        self.assertEqual(self.compute("eigenvalues", ["2","0"], ["0","3"]), [2.,3.])
        self.assertEqual(run(dict(method="evaluate", rows=[["0","1"]], domain="real", digits=100, point="1/3")), "0."+"3"*100)
        for domain, result in [("real", "abs"), ("positive", "identity")]:
            self.assertEqual(run(dict(method="simplify", rows=[["0","1"]], domain=domain, outer="sqrtSquare")), result)
        self.assertEqual(run(dict(method="differentiate", rows=[["0","0","1"]], domain="real", outer="cos")),
                         {"factor": "sin", "multiplier": ["0","-2"]})

    def test_restart(self):
        def launch(payload):
            return subprocess.run([sys.executable, "-I", str(Path(__file__).with_name("python_worker.py"))],
                                  input=json.dumps(payload), text=True, capture_output=True, timeout=30)
        self.assertNotEqual(launch(dict(method="root", rows=[["1"]], domain="real")).returncode, 0)
        self.assertIn("SciPy", json.loads(launch(dict(method="probe")).stdout))
