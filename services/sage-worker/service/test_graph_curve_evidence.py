"""Run with sage -python -m unittest service.test_graph_curve_evidence."""
import json
import unittest

from .sage_runner import SageRequestError, run_payload


def evaluate(terms):
    response = run_payload({"operation": "sage.symbolic.singularities",
                            "params": {"variables": ["x", "y"], "curveTerms": terms}})
    # Exercise the JSON boundary as well as the algebra.
    return json.loads(json.dumps(response))["result"]


class PlaneCurveTests(unittest.TestCase):
    def test_smooth_and_singular(self):
        self.assertEqual(evaluate([[0, 0, -1], [0, 2, 1], [2, 0, 1]])["points"], [])
        for terms, multiplicities in [
            ([[0, 2, 1], [2, 0, -1], [3, 0, -1]], [1, 1]),
            ([[0, 2, 1], [3, 0, -1]], [2]),
            ([[0, 2, 1], [4, 0, -1]], [2]),
            ([[0, 2, 1], [2, 0, -2]], [1, 1]),
        ]:
            with self.subTest(terms=terms):
                data = evaluate(terms)
                self.assertEqual((data["field"], data["solutionField"]), ("QQ", "AA"))
                point, = data["points"]
                self.assertEqual(point["multiplicity"], 2)
                self.assertEqual([k for _, k in point["realSlopes"]], multiplicities)
                self.assertEqual(point["verticalMultiplicity"], 0)
                if terms[-1][-1] == -2:
                    for slope, _ in point["realSlopes"]:
                        self.assertIn("^2 - 2", slope["minimalPolynomial"])

    def test_reject_malformed_inputs_before_solving(self):
        for terms in ([], [[0, 0, True]], [[0, 9, 1]], [[0, 1, 1], [0, 1, 2]]):
            with self.assertRaises(SageRequestError):
                evaluate(terms)
