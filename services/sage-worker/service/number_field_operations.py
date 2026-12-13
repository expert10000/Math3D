"""Bounded number-field operations over the pinned D01 quadratic object snapshot."""

import re

from sage.all import AA, ZZ

if __package__:
    from .algebra_reconstruction import _build_algebra, _validated_objects
else:
    from algebra_reconstruction import _build_algebra, _validated_objects


FORMAT = "math3d.sage-number-field-operation"
RESULT_FORMAT = "math3d.sage-number-field-result"
ELEMENT = "sage.numberField.elementDossier"
PRIMES = "sage.numberField.primeDecomposition"
MAX_REAL_UNIT_DISCRIMINANT = 1000
MAX_UNIT_EXPONENT = 64


def _bounded_integer(value):
    return type(value) is str and re.fullmatch(r"(?:0|-?[1-9][0-9]{0,3})", value) and abs(int(value)) <= 4096


def _element_coefficients(value):
    return type(value) is list and len(value) == 2 and all(_bounded_integer(item) for item in value)


def _fractional_element(element):
    if type(element) is not dict or set(element) != {"coefficients", "denominator"} or \
            not _element_coefficients(element["coefficients"]) or \
            not _bounded_integer(element["denominator"]) or int(element["denominator"]) < 1:
        raise ValueError("Enter bounded integer coefficients and a denominator from 1 to 4096.")
    return element


def _image(constant, coefficient, root):
    u, v = int(constant), int(coefficient)
    if v == 0:
        return constant
    term = root if v == 1 else f"-({root})" if v == -1 else f"{v}*({root})"
    return term if u == 0 else f"{constant} - {term[1:]}" if term.startswith("-") else f"{constant} + {term}"


def _generator_images(coefficients):
    c, b = int(coefficients[0]), int(coefficients[1])
    discriminant = b * b - 4 * c
    remaining = abs(discriminant)
    radicand = -1 if discriminant < 0 else 1
    square_factor = 1
    factor = 2
    while factor * factor <= remaining:
        exponent = 0
        while remaining % factor == 0:
            remaining //= factor
            exponent += 1
        if exponent % 2:
            radicand *= factor
        square_factor *= factor ** (exponent // 2)
        factor += 1
    if remaining > 1:
        radicand *= remaining
    root = f"√({radicand})" if radicand < 0 else f"√{radicand}"
    if b == 0 and square_factor == 2:
        return [root, f"-{root}"]
    return [f"({-b} + {square_factor}{root})/2", f"({-b} - {square_factor}{root})/2"]


def _principal_ideal(field, element):
    u, v = map(ZZ, element["coefficients"])
    numerator = field(u) + v * field.gen()
    denominator = ZZ(element["denominator"])
    numerator_factors = dict(field.ideal(numerator).factor())
    rational_primes = {ideal.smallest_integer() for ideal in numerator_factors}
    rational_primes.update(denominator.prime_divisors())
    groups = []
    clearing = ZZ(1)
    for prime in sorted(rational_primes):
        denominator_prime_order = int(denominator.valuation(prime))
        factors = []
        clearing_order = 0
        for ideal in field.primes_above(prime):
            e, f = int(ideal.ramification_index()), int(ideal.residue_class_degree())
            n_order = int(numerator_factors.get(ideal, 0))
            d_order = e * denominator_prime_order
            order = n_order - d_order
            clearing_order = max(clearing_order, (-order + e - 1) // e)
            factors.append({"ideal": str(ideal), "ramificationIndex": e, "residueDegree": f,
                "numeratorOrder": n_order, "denominatorOrder": d_order, "elementValuation": order})
        clearing *= prime ** clearing_order
        groups.append({"prime": int(prime), "factors": sorted(factors, key=lambda item: item["ideal"])})
    return {"element": element, "norm": str((numerator / denominator).norm()),
        "clearingInteger": str(clearing), "primes": groups}


def _real_quadratic_generator(field):
    if not 0 < field.discriminant() <= MAX_REAL_UNIT_DISCRIMINANT:
        raise ValueError(f"Real quadratic units require a positive field discriminant at most {MAX_REAL_UNIT_DISCRIMINANT}.")
    generator = field.gen()
    embedding = max(field.embeddings(AA), key=lambda candidate: candidate(generator))
    group = field.unit_group(proof=True)
    unit, = group.fundamental_units()
    if embedding(unit) < 0:
        unit = -unit
    orientation = -1 if embedding(unit) < 1 else 1
    return group, unit ** orientation, orientation


def _power_basis_coordinates(element):
    coefficients = [element[0], element[1]]
    denominator = coefficients[0].denominator().lcm(coefficients[1].denominator())
    return {"coefficients": [str(coefficient * denominator) for coefficient in coefficients],
        "denominator": str(denominator)}


def _real_quadratic_units(field, element):
    group, unit, orientation = _real_quadratic_generator(field)
    result = {"fundamentalUnit": _power_basis_coordinates(unit), "norm": int(unit.norm()), "sample": None}
    if element is None:
        return result
    u, v = map(ZZ, element["coefficients"])
    sample = (field(u) + v * field.gen()) / ZZ(element["denominator"])
    norm = sample.norm()
    details = {"element": element, "norm": str(norm)}
    if not sample.is_integral():
        details["status"] = "nonintegral"
    elif abs(norm) != 1:
        details["status"] = "integral-nonunit"
    else:
        exponent = orientation * int(group.log(sample)[-1])
        if abs(exponent) > MAX_UNIT_EXPONENT:
            raise ValueError("The unit exponent exceeds the supported bound.")
        sign = sample / unit**exponent
        if sign not in (1, -1):
            raise ValueError("Sage did not reconstruct the unit from its generator.")
        details.update({"status": "unit", "sign": int(sign), "exponent": exponent})
    result["sample"] = details
    return result


def _norm_equation(field, target):
    _, unit, _ = _real_quadratic_generator(field)
    step = unit if unit.norm() == 1 else unit**2
    representatives = field.elements_of_norm(ZZ(target), proof=True)
    if len(representatives) > 128:
        raise ValueError("The norm equation exceeds the supported number of solution families.")
    return {"targetNorm": target, "step": _power_basis_coordinates(step),
        "representatives": [_power_basis_coordinates(element) for element in representatives]}


def run_number_field_operation(operation, params):
    if type(params) is not dict or params.get("format") != FORMAT or type(params.get("schemaVersion")) is not int or \
            params["schemaVersion"] != 1:
        raise ValueError("Invalid number-field operation envelope.")
    principal = operation == PRIMES and "principalElement" in params
    units = operation == ELEMENT and "unitStudy" in params
    equation = operation == ELEMENT and "normEquation" in params
    expected = {"format", "schemaVersion", "field"}
    expected.add("normEquation" if equation else "unitStudy" if units else
        "element" if operation == ELEMENT else "principalElement" if principal else "prime")
    if operation == PRIMES and not principal and "elementAtPrime" in params:
        expected.add("elementAtPrime")
    if set(params) != expected or type(params["field"]) is not dict:
        raise ValueError("Number-field operation fields do not match its typed envelope.")
    target, records = _validated_objects(params["field"])
    record = records[-1]
    definition = record["definition"]
    if definition["kind"] != "number-field":
        raise ValueError("Number-field operation requires a pinned number-field object.")
    parent = definition["baseField"]
    base = next((item for item in records if (item["id"], item["revision"]) ==
        (parent["objectId"], parent["revision"])), None)
    if base is None or base["kind"] != "rational-field":
        raise ValueError("Number field requires a pinned QQ base field.")
    prime_element = None
    if equation:
        target_norm = params["normEquation"]
        if not _bounded_integer(target_norm) or target_norm == "0":
            raise ValueError("Enter a nonzero integer target norm from -4096 to 4096.")
    elif units:
        unit_sample = None if params["unitStudy"] is None else _fractional_element(params["unitStudy"])
    elif operation == ELEMENT:
        element = params["element"]
        if not _element_coefficients(element):
            raise ValueError("Element requires two bounded canonical integer coefficients.")
    elif principal:
        principal_element = _fractional_element(params["principalElement"])
        if principal_element["coefficients"] == ["0", "0"]:
            raise ValueError("Principal fractional ideal factorization requires a nonzero element.")
    elif operation == PRIMES:
        prime = params["prime"]
        if type(prime) is not int or not 2 <= prime <= 97 or not ZZ(prime).is_prime():
            raise ValueError("Prime decomposition requires a prime from 2 to 97.")
        if "elementAtPrime" in params:
            prime_element = _fractional_element(params["elementAtPrime"])
    else:
        raise ValueError("Unsupported number-field operation.")
    field = _build_algebra(records)[target]
    result = {"format": RESULT_FORMAT, "schemaVersion": 1, "operation": operation,
        "target": params["field"]["target"], "definitionHash": record["contentHash"]}
    if equation:
        result["normEquation"] = _norm_equation(field, target_norm)
    elif units:
        result["units"] = _real_quadratic_units(field, unit_sample)
    elif operation == ELEMENT:
        generator = field.gen()
        value = ZZ(element[0]) + ZZ(element[1]) * generator
        roots = _generator_images(definition["definingPolynomial"])
        result.update({"element": element, "norm": str(value.norm()), "trace": str(value.trace()),
            "baseDegree": 1, "relativeDegree": int(field.degree()), "absoluteDegree": int(field.absolute_degree()),
            "basis": ["1", str(generator)], "embeddings": [
                {"index": index, "generatorImage": root,
                    "elementImage": _image(element[0], element[1], root)}
                for index, root in enumerate(roots)]})
    elif principal:
        result["principalIdeal"] = _principal_ideal(field, principal_element)
    else:
        value = None
        if prime_element is not None:
            u, v = map(ZZ, prime_element["coefficients"])
            value = (field(u) + v * field.gen()) / ZZ(prime_element["denominator"])
        factors = []
        for ideal, exponent in field.ideal(prime).factor():
            factor = {"ideal": str(ideal), "ramificationIndex": int(exponent),
                "residueDegree": int(ideal.residue_class_degree()), "norm": str(ideal.norm())}
            if value is not None:
                factor["elementValuation"] = int(value.valuation(ideal)) if value else "infinity"
            factors.append(factor)
        factors.sort(key=lambda item: (item["ramificationIndex"], item["residueDegree"], item["ideal"]))
        splitting = "split" if len(factors) == 2 else "ramified" if factors[0]["ramificationIndex"] == 2 else "inert"
        result.update({"prime": prime, "splitting": splitting, "factors": factors,
            "degreeCheck": sum(item["ramificationIndex"] * item["residueDegree"] for item in factors)})
        if value is not None:
            norm = value.norm()
            norm_valuation = int(norm.valuation(prime)) if norm else "infinity"
            if norm and sum(item["residueDegree"] * item["elementValuation"] for item in factors) != norm_valuation:
                raise ValueError("Prime-ideal valuations disagree with the exact field norm.")
            result["elementAtPrime"] = {**prime_element, "norm": str(norm), "normValuation": norm_valuation}
    return result
