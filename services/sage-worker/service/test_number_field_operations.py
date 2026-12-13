"""Run with `sage -python -m unittest service.test_number_field_operations`."""

import unittest
import json
import subprocess
import sys
import tempfile
from pathlib import Path

from sage.all import NumberField, PolynomialRing, QQ

from .sage_runner import run_payload, OPERATIONS
from .test_algebra_reconstruction import object_record, PROJECT, Q, F


def fixture(constant="-5"):
    q = object_record(Q, "Q", {"kind": "rational-field"})
    q_ref = {"objectId": Q, "revision": 1}
    k = object_record(F, "K", {"kind": "number-field", "baseField": q_ref,
        "definingPolynomial": [constant, "0", "1"], "generator": "a"}, [q_ref])
    field = {"format": "math3d.sage-algebra-reconstruction", "schemaVersion": 1,
        "projectId": PROJECT, "target": {"objectId": F, "revision": 1}, "objects": [q, k]}
    return field, k


def request(operation, field, **arguments):
    return {"operation": operation, "params": {"format": "math3d.sage-number-field-operation",
        "schemaVersion": 1, "field": field, **arguments}}


class NumberFieldOperationTests(unittest.TestCase):
    def test_solve_integral_norm_equations_in_real_quadratic_fields(self):
        operation = "sage.numberField.elementDossier"
        field, _ = fixture()
        x = PolynomialRing(QQ, "x").gen()
        number_field = NumberField(x**2 - 5, "a")

        def decode(element):
            u, v = map(int, element["coefficients"])
            return (number_field(u) + v * number_field.gen()) / int(element["denominator"])

        for target, family_count in (("11", 2), ("3", 0), ("-1", 1)):
            with self.subTest(target=target):
                result = run_payload(request(operation, field, normEquation=target))["result"]["normEquation"]
                self.assertEqual(result["targetNorm"], target)
                self.assertEqual(result["step"], {"coefficients": ["3", "1"], "denominator": "2"})
                representatives = [decode(element) for element in result["representatives"]]
                self.assertEqual(len(representatives), family_count)
                self.assertEqual(len({number_field.ideal(value) for value in representatives}), family_count)
                for value in representatives:
                    self.assertTrue(value.is_integral())
                    self.assertEqual(value.norm(), int(target))
                    self.assertEqual((value * decode(result["step"])).norm(), int(target))

    def test_norm_equation_rejects_bad_targets_and_unsupported_fields(self):
        operation = "sage.numberField.elementDossier"
        field, _ = fixture()
        for target in ("0", "4097", "-4097", "3.5"):
            with self.subTest(target=target), self.assertRaisesRegex(ValueError, "nonzero integer target norm"):
                run_payload(request(operation, field, normEquation=target))
        for constant in ("1", "-1009"):
            field, _ = fixture(constant)
            with self.subTest(constant=constant), self.assertRaisesRegex(ValueError, "positive field discriminant"):
                run_payload(request(operation, field, normEquation="11"))

    def test_exact_real_unit_decompositions_in_saved_power_bases(self):
        operation = "sage.numberField.elementDossier"
        for constant, fundamental, examples in (
            ("-5", {"coefficients": ["1", "1"], "denominator": "2"}, (
                (["11", "5"], "2", 1, 5), (["1", "-1"], "2", -1, -1))),
            ("-605", {"coefficients": ["11", "1"], "denominator": "22"}, (
                (["121", "5"], "22", 1, 5),)),
        ):
            field, _ = fixture(constant)
            for coefficients, denominator, sign, exponent in examples:
                with self.subTest(constant=constant, exponent=exponent):
                    element = {"coefficients": coefficients, "denominator": denominator}
                    units = run_payload(request(operation, field, unitStudy=element))["result"]["units"]
                    self.assertEqual((units["fundamentalUnit"], units["norm"]), (fundamental, -1))
                    self.assertEqual(units["sample"], {"element": element, "status": "unit", "norm": "-1",
                        "sign": sign, "exponent": exponent})

    def test_real_unit_status_requires_integrality_and_supports_a_generator_only_request(self):
        operation = "sage.numberField.elementDossier"
        field, _ = fixture()
        units = run_payload(request(operation, field, unitStudy=None))["result"]["units"]
        self.assertEqual(units, {"fundamentalUnit": {"coefficients": ["1", "1"], "denominator": "2"}, "norm": -1,
            "sample": None})
        for coefficients, denominator, norm, status in (
            (["-21", "8"], "11", "1", "nonintegral"), (["2", "0"], "1", "4", "integral-nonunit"),
        ):
            element = {"coefficients": coefficients, "denominator": denominator}
            result = run_payload(request(operation, field, unitStudy=element))["result"]["units"]["sample"]
            self.assertEqual(result, {"element": element, "norm": norm, "status": status})
        for constant in ("1", "-1009"):
            field, _ = fixture(constant)
            with self.assertRaisesRegex(ValueError, "positive field discriminant at most 1000"):
                run_payload(request(operation, field, unitStudy=None))

    def test_norm_trace_embeddings_and_degree_product(self):
        field, k = fixture()
        operation = "sage.numberField.elementDossier"
        self.assertIn(operation, OPERATIONS)
        result = run_payload(request(operation, field, element=["1", "1"]))["result"]
        self.assertEqual(result["definitionHash"], k["contentHash"])
        self.assertEqual((result["norm"], result["trace"]), ("-4", "2"))
        self.assertEqual((result["baseDegree"], result["relativeDegree"], result["absoluteDegree"]), (1, 2, 2))
        self.assertEqual(result["basis"], ["1", "a"])
        self.assertEqual([item["elementImage"] for item in result["embeddings"]], ["1 + √5", "1 - √5"])
        unit = run_payload(request(operation, field, element=["1", "0"]))["result"]
        self.assertEqual((unit["norm"], unit["trace"]), ("1", "2"))

    def test_inert_ramified_and_split_prime_ideals(self):
        field, _ = fixture()
        operation = "sage.numberField.primeDecomposition"
        self.assertIn(operation, OPERATIONS)
        for rational_prime, splitting, expected in (
            (2, "inert", [(1, 2, "4")]),
            (5, "ramified", [(2, 1, "5")]),
            (11, "split", [(1, 1, "11"), (1, 1, "11")]),
        ):
            with self.subTest(prime=rational_prime):
                result = run_payload(request(operation, field, prime=rational_prime))["result"]
                self.assertEqual(result["splitting"], splitting)
                self.assertEqual(result["degreeCheck"], 2)
                self.assertEqual([(item["ramificationIndex"], item["residueDegree"], item["norm"])
                    for item in result["factors"]], expected)
                self.assertTrue(all(item["ideal"] for item in result["factors"]))
                self.assertNotIn("elementAtPrime", result)

    def test_exact_valuations_follow_split_prime_ideals_at_index_primes(self):
        x = PolynomialRing(QQ, "x").gen()
        operation = "sage.numberField.primeDecomposition"
        for radicand, scale, constant, denominator in ((5, 1, "-4", "11"), (605, 11, "-44", "121")):
            with self.subTest(radicand=radicand):
                field, _ = fixture(str(-radicand))
                element = {"coefficients": [constant, "1"], "denominator": denominator}
                result = run_payload(request(operation, field, prime=11, elementAtPrime=element))["result"]
                self.assertEqual(result["splitting"], "split")
                self.assertEqual(result["elementAtPrime"], {**element, "norm": "1/11", "normValuation": -1})
                number_field = NumberField(x**2 - radicand, "a")
                squarefree_generator = number_field.gen() / scale
                ideals_by_residue = {int(ideal.residue_field()(squarefree_generator)): str(ideal)
                    for ideal in number_field.primes_above(11)}
                self.assertEqual({factor["ideal"]: factor["elementValuation"] for factor in result["factors"]},
                    {ideals_by_residue[4]: 0, ideals_by_residue[7]: -1})

    def test_exact_valuations_at_nonsplit_primes_and_for_zero(self):
        field, _ = fixture()
        operation = "sage.numberField.primeDecomposition"
        for prime, splitting, norm, norm_order in ((2, "inert", "-5/4", -2), (5, "ramified", "-1/5", -1)):
            with self.subTest(prime=prime):
                element = {"coefficients": ["0", "1"], "denominator": str(prime)}
                result = run_payload(request(operation, field, prime=prime, elementAtPrime=element))["result"]
                self.assertEqual(result["splitting"], splitting)
                self.assertEqual(result["elementAtPrime"], {**element, "norm": norm, "normValuation": norm_order})
                self.assertEqual([factor["elementValuation"] for factor in result["factors"]], [-1])
        zero = {"coefficients": ["0", "0"], "denominator": "2"}
        result = run_payload(request(operation, field, prime=11, elementAtPrime=zero))["result"]
        self.assertEqual(result["elementAtPrime"], {**zero, "norm": "0", "normValuation": "infinity"})
        self.assertEqual([factor["elementValuation"] for factor in result["factors"]], ["infinity", "infinity"])

    def test_principal_fractional_ideal_keeps_opposite_exponents_at_the_same_prime(self):
        snapshot, _ = fixture()
        element = {"coefficients": ["-63", "24"], "denominator": "11"}
        result = run_payload(request("sage.numberField.primeDecomposition", snapshot, principalElement=element))["result"]
        principal = result["principalIdeal"]
        self.assertEqual((principal["element"], principal["norm"], principal["clearingInteger"]), (element, "9", "11"))
        p3, p11 = principal["primes"]
        self.assertEqual((p3["prime"], p11["prime"]), (3, 11))
        self.assertEqual([(i["residueDegree"], i["elementValuation"]) for i in p3["factors"]], [(2, 1)])
        x = PolynomialRing(QQ, "x").gen()
        field = NumberField(x**2 - 5, "a")
        ideals = {int(ideal.residue_field()(field.gen())): str(ideal) for ideal in field.primes_above(11)}
        self.assertEqual({i["ideal"]: (i["numeratorOrder"], i["denominatorOrder"], i["elementValuation"])
            for i in p11["factors"]}, {ideals[4]: (2, 1, 1), ideals[7]: (0, 1, -1)})

    def test_principal_ideal_detects_units_large_primes_and_ramified_clearing(self):
        snapshot, _ = fixture()
        operation = "sage.numberField.primeDecomposition"
        for coefficients, d, norm, clearing, expected in (
            (["1", "1"], "2", "-1", "1", [(2, 1, 1, 1, 0)]),
            (["-14", "1"], "1", "191", "1", [(191, 1, 0, 0, 0), (191, 1, 1, 0, 1)]),
            (["0", "1"], "5", "-1/5", "5", [(5, 2, 1, 2, -1)]),
            (["1", "0"], "11", "1/121", "11", [(11, 1, 0, 1, -1), (11, 1, 0, 1, -1)]),
        ):
            with self.subTest(coefficients=coefficients, denominator=d):
                result = run_payload(request(operation, snapshot,
                    principalElement={"coefficients": coefficients, "denominator": d}))["result"]["principalIdeal"]
                self.assertEqual((result["norm"], result["clearingInteger"]), (norm, clearing))
                factors = sorted((group["prime"], factor["ramificationIndex"], factor["numeratorOrder"],
                    factor["denominatorOrder"], factor["elementValuation"])
                    for group in result["primes"] for factor in group["factors"])
                self.assertEqual(factors, expected)
        with self.assertRaisesRegex(ValueError, "nonzero element"):
            run_payload(request(operation, snapshot, principalElement={"coefficients": ["0", "0"], "denominator": "1"}))

    def test_rejects_invalid_prime_element_and_target(self):
        field, _ = fixture()
        with self.assertRaisesRegex(ValueError, "prime from 2 to 97"):
            run_payload(request("sage.numberField.primeDecomposition", field, prime=9))
        with self.assertRaisesRegex(ValueError, "bounded canonical"):
            run_payload(request("sage.numberField.elementDossier", field, element=["01", "1"]))
        for denominator in ("0", "-1", "01", "4097"):
            with self.subTest(denominator=denominator), self.assertRaisesRegex(ValueError, "denominator"):
                run_payload(request("sage.numberField.primeDecomposition", field, prime=11,
                    elementAtPrime={"coefficients": ["1", "0"], "denominator": denominator}))
        wrong = {**field, "target": {"objectId": Q, "revision": 1}}
        with self.assertRaisesRegex(ValueError, "target must be last"):
            run_payload(request("sage.numberField.elementDossier", wrong, element=["1", "1"]))

    def test_script_entry_point_used_by_service_adapter(self):
        field, _ = fixture()
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "input.json"
            output = Path(directory) / "output.json"
            source.write_text(json.dumps(request("sage.numberField.primeDecomposition", field, prime=5)), encoding="utf-8")
            subprocess.run([sys.executable, str(Path(__file__).with_name("sage_runner.py")),
                str(source), str(output)], check=True, timeout=30)
            response = json.loads(output.read_text(encoding="utf-8"))
        self.assertTrue(response["success"], response.get("error"))
        self.assertEqual(response["result"]["splitting"], "ramified")


if __name__ == "__main__":
    unittest.main()
