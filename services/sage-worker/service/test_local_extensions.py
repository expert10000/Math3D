"""G03 quadratic Qp local-model fixtures against live Sage."""

import unittest

from .sage_runner import OPERATIONS, run_payload
from .test_algebra_reconstruction import object_record, PROJECT, Q, F


def local(prime, precision=8, coefficients=("-5", "0", "1")):
    q = object_record(Q, "Q", {"kind": "rational-field"})
    q_ref = {"objectId": Q, "revision": 1}
    k = object_record(F, "K", {"kind": "number-field", "baseField": q_ref,
        "definingPolynomial": list(coefficients), "generator": "a"}, [q_ref])
    field = {"format": "math3d.sage-algebra-reconstruction", "schemaVersion": 1,
        "projectId": PROJECT, "target": {"objectId": F, "revision": 1}, "objects": [q, k]}
    return run_payload({"operation": "sage.numberField.localExtensions", "params": {
        "format": "math3d.sage-local-extension", "schemaVersion": 1,
        "field": field, "prime": prime, "precision": precision}})["result"]


class LocalExtensionTests(unittest.TestCase):
    def test_inert_unramified_model(self):
        self.assertIn("sage.numberField.localExtensions", OPERATIONS)
        result = local(3)
        self.assertEqual(result["splitting"], "inert")
        self.assertEqual(result["fieldDiscriminant"], "5")
        self.assertEqual(result["polynomial"], ["-5", "0", "1"])
        self.assertEqual(result["degreeCheck"], 2)
        self.assertEqual(len(result["branches"]), 1)
        branch = result["branches"][0]
        self.assertEqual((branch["ramificationIndex"], branch["residueDegree"],
            branch["localDegree"], branch["residueOrder"]), (1, 2, 2, 9))
        self.assertEqual((branch["model"], branch["idealNorm"], branch["basePrimeValuation"]),
            ("quadratic-extension", "9", 1))
        self.assertNotIn("inertGenerator", result)

    def test_inert_model_uses_a_squarefree_generator_when_prime_divides_index(self):
        examples = [
            (("-45", "0", "1"), "0", 1, "0"),
            (("-44", "-2", "1"), "1", 1, "1"),
            (("-11", "-1", "1"), "1", 2, "2"),
        ]
        for coefficients, offset, denominator, residue in examples:
            for precision in (2, 8, 16):
                with self.subTest(coefficients=coefficients, precision=precision):
                    result = local(3, precision, coefficients)
                    self.assertEqual(result["splitting"], "inert")
                    self.assertEqual(result["polynomial"], list(coefficients))
                    self.assertEqual(result["inertGenerator"], {"radicand": "5", "multiplier": "3",
                        "offset": offset, "denominator": denominator})
                    self.assertEqual(len(result["branches"]), 1)
                    branch = result["branches"][0]
                    self.assertEqual((branch["generatorResidue"], branch["ramificationIndex"], branch["residueDegree"],
                        branch["idealNorm"], branch["uniformizerValuation"], branch["basePrimeValuation"]),
                        (residue, 1, 2, "9", 1, 1))
                    self.assertIn("Unramified", branch["localField"])

    def test_ramified_eisenstein_model(self):
        result = local(5)
        self.assertEqual(result["splitting"], "ramified")
        branch = result["branches"][0]
        self.assertEqual((branch["ramificationIndex"], branch["residueDegree"],
            branch["localDegree"], branch["residueOrder"]), (2, 1, 2, 5))
        self.assertEqual((branch["generatorResidue"], branch["basePrimeValuation"],
            branch["uniformizerValuation"]), ("0", 2, 1))
        self.assertNotIn("generatorShift", result)

    def test_ramified_model_shifts_nonzero_generator_residue(self):
        for coefficients, shift in ((("-1", "-1", "1"), 3), (("-4", "2", "1"), 4)):
            for precision in (2, 8, 16):
                with self.subTest(coefficients=coefficients, precision=precision):
                    result = local(5, precision, coefficients)
                    self.assertEqual(result["splitting"], "ramified")
                    self.assertEqual(result["polynomial"], list(coefficients))
                    self.assertEqual(result["generatorShift"], shift)
                    self.assertEqual(len(result["branches"]), 1)
                    branch = result["branches"][0]
                    self.assertEqual((branch["generatorResidue"], branch["ramificationIndex"],
                        branch["residueDegree"], branch["uniformizerValuation"], branch["basePrimeValuation"]),
                        (str(shift), 2, 1, 1, 2))
                    self.assertIn("Eisenstein", branch["localField"])

    def test_ramified_index_prime_uses_squarefree_uniformizer(self):
        examples = [
            (("-125", "0", "1"), "0", 1, "0"),
            (("-31", "-1", "1"), "1", 2, "3"),
        ]
        for coefficients, offset, denominator, residue in examples:
            for precision in (2, 8, 16):
                with self.subTest(coefficients=coefficients, precision=precision):
                    result = local(5, precision, coefficients)
                    self.assertEqual(result["splitting"], "ramified")
                    self.assertEqual(result["polynomial"], list(coefficients))
                    self.assertEqual(result["ramifiedGenerator"], {"radicand": "5", "multiplier": "5",
                        "offset": offset, "denominator": denominator})
                    self.assertNotIn("generatorShift", result)
                    branch, = result["branches"]
                    self.assertEqual((branch["generatorResidue"], branch["ramificationIndex"], branch["residueDegree"],
                        branch["idealNorm"], branch["uniformizerValuation"], branch["basePrimeValuation"]),
                        (residue, 2, 1, "5", 1, 2))
                    self.assertIn("Eisenstein", branch["localField"])
                    self.assertIn("theta", branch["uniformizer"])

    def test_split_roots_match_prime_ideals(self):
        result = local(11)
        self.assertEqual(result["splitting"], "split")
        self.assertEqual(len(result["branches"]), 2)
        self.assertEqual([branch["generatorResidue"] for branch in result["branches"]], ["4", "7"])
        modulus = 11 ** 8
        for branch in result["branches"]:
            root = int(branch["rootResidue"])
            self.assertEqual((root * root - 5) % modulus, 0)
            self.assertEqual(root % 11, int(branch["generatorResidue"]))
            self.assertEqual((branch["model"], branch["rootPrecision"], branch["localDegree"]),
                ("base", 8, 1))

    def test_split_index_primes_match_by_squarefree_root(self):
        examples = [
            (11, 8, ("-605", "0", "1"), {"radicand": "5", "multiplier": "11", "offset": "0", "denominator": 1},
                [4, 7], ["113452306", "100906575"]),
            (3, 2, ("-1053", "0", "1"), {"radicand": "13", "multiplier": "9", "offset": "0", "denominator": 1},
                [1, 2], ["0", "0"]),
            (11, 8, ("-151", "-1", "1"), {"radicand": "5", "multiplier": "11", "offset": "1", "denominator": 2},
                [4, 7], None),
        ]
        for prime, precision, coefficients, relation, residues, images in examples:
            with self.subTest(prime=prime, coefficients=coefficients):
                result = local(prime, precision, coefficients)
                modulus = prime ** precision
                self.assertEqual(result["splitting"], "split")
                self.assertEqual(result["splitGenerator"], relation)
                branches = result["branches"]
                self.assertEqual(len({branch["ideal"] for branch in branches}), 2)
                self.assertEqual([int(branch["squarefreeRootResidue"]) % prime for branch in branches], residues)
                self.assertEqual(len({branch["generatorResidue"] for branch in branches}), 1)
                if images is not None:
                    self.assertEqual([branch["rootResidue"] for branch in branches], images)
                for branch in branches:
                    theta = int(branch["squarefreeRootResidue"])
                    image = int(branch["rootResidue"])
                    self.assertEqual((theta * theta - int(relation["radicand"])) % modulus, 0)
                    self.assertEqual((image * relation["denominator"] - int(relation["multiplier"]) * theta
                        - int(relation["offset"])) % modulus, 0)
                    self.assertEqual((branch["model"], branch["rootPrecision"], branch["localDegree"]),
                        ("base", precision, 1))

    def test_split_dyadic_roots_match_the_integral_generator(self):
        examples = [
            (("-17", "0", "1"), {"multiplier": "2", "offset": "-1"}, ["23", "41"], ["1", "1"]),
            (("-153", "0", "1"), {"multiplier": "6", "offset": "-3"}, ["5", "59"], ["1", "1"]),
            (("-4", "-1", "1"), {"multiplier": "1", "offset": "0"}, ["12", "53"], ["0", "1"]),
        ]
        for coefficients, relation, images, residues in examples:
            with self.subTest(coefficients=coefficients):
                result = local(2, 6, coefficients)
                self.assertEqual((result["splitting"], result["fieldDiscriminant"]), ("split", "17"))
                self.assertEqual(result["splitIntegralGenerator"], relation)
                branches = result["branches"]
                self.assertEqual(len({branch["ideal"] for branch in branches}), 2)
                self.assertEqual([branch["integralRootResidue"] for branch in branches], ["12", "53"])
                self.assertEqual([branch["rootResidue"] for branch in branches], images)
                self.assertEqual([branch["generatorResidue"] for branch in branches], residues)
                for branch in branches:
                    self.assertEqual((branch["model"], branch["rootPrecision"], branch["localDegree"]), ("base", 6, 1))

    def test_ramified_dyadic_models_use_shifted_integral_uniformizers(self):
        examples = [
            (("1", "0", "1"), "-4", "1", "1", ["2", "2", "1"], "1"),
            (("4", "0", "1"), "-4", "2", "2", ["2", "2", "1"], "0"),
            (("-2", "0", "1"), "8", "1", "0", ["-2", "0", "1"], "0"),
            (("2", "-2", "1"), "-4", "1", "2", ["2", "2", "1"], "0"),
        ]
        for coefficients, discriminant, multiplier, offset, polynomial, residue in examples:
            for precision in (2, 6, 16):
                with self.subTest(coefficients=coefficients, precision=precision):
                    result = local(2, precision, coefficients)
                    self.assertEqual((result["splitting"], result["fieldDiscriminant"], result["precision"]),
                        ("ramified", discriminant, precision))
                    self.assertEqual(result["ramifiedIntegralUniformizer"], {
                        "multiplier": multiplier, "offset": offset, "polynomial": polynomial})
                    branch, = result["branches"]
                    self.assertEqual((branch["ramificationIndex"], branch["residueDegree"], branch["residueOrder"]),
                        (2, 1, 2))
                    self.assertEqual((branch["uniformizerValuation"], branch["basePrimeValuation"], branch["generatorResidue"]),
                        (1, 2, residue))
                    self.assertIn("Eisenstein", branch["localField"])
                    self.assertIn("pi", branch["uniformizer"])

    def test_inert_dyadic_models_use_the_integral_residue_basis(self):
        examples = [
            (("-5", "0", "1"), "5", "2", "-1", "-1", "1"),
            (("-20", "0", "1"), "5", "4", "-2", "-1", "0"),
            (("-1", "-1", "1"), "5", "1", "0", "-1", "ω̄"),
            (("3", "0", "1"), "-3", "2", "-1", "1", "1"),
        ]
        for coefficients, discriminant, multiplier, offset, constant, residue in examples:
            for precision in (2, 6, 16):
                with self.subTest(coefficients=coefficients, precision=precision):
                    result = local(2, precision, coefficients)
                    self.assertEqual((result["splitting"], result["fieldDiscriminant"], result["precision"]),
                        ("inert", discriminant, precision))
                    self.assertEqual(result["inertIntegralGenerator"], {
                        "multiplier": multiplier, "offset": offset, "polynomial": [constant, "-1", "1"]})
                    branch, = result["branches"]
                    self.assertEqual((branch["ramificationIndex"], branch["residueDegree"], branch["residueOrder"]),
                        (1, 2, 4))
                    self.assertEqual((branch["uniformizerValuation"], branch["basePrimeValuation"], branch["generatorResidue"]),
                        (1, 1, residue))
                    self.assertIn("Unramified", branch["localField"])

    def test_rejects_unsupported_primes(self):
        for prime in (9, 37):
            with self.subTest(prime=prime), self.assertRaisesRegex(ValueError, "supported prime"):
                local(prime)


if __name__ == "__main__":
    unittest.main()
