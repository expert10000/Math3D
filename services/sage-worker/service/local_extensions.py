"""Quadratic global prime decomposition and bounded finite-precision Qp local models."""

from math import isqrt

from sage.all import Qp, PolynomialRing, ZZ

if __package__:
    from .algebra_reconstruction import _build_algebra, _validated_objects
else:
    from algebra_reconstruction import _build_algebra, _validated_objects


FORMAT = "math3d.sage-local-extension"
RESULT_FORMAT = "math3d.sage-local-extension-result"


def _squarefree_generator(linear_coefficient, polynomial_discriminant, field_discriminant):
    radicand = field_discriminant if field_discriminant % 4 == 1 else field_discriminant // 4
    scale = isqrt(polynomial_discriminant // radicand)
    if scale == 0 or scale * scale * radicand != polynomial_discriminant:
        raise ValueError("Invalid squarefree generator for the pinned field.")
    divisor = 2 if scale % 2 == 0 and linear_coefficient % 2 == 0 else 1
    return {"radicand": str(radicand), "multiplier": str(scale // divisor),
        "offset": str((-linear_coefficient) // divisor), "denominator": 2 // divisor}


def run_local_extension(params):
    if type(params) is not dict or set(params) != {"format", "schemaVersion", "field", "prime", "precision"} or \
            params["format"] != FORMAT or type(params["schemaVersion"]) is not int or params["schemaVersion"] != 1:
        raise ValueError("Local extension requires a versioned pinned number-field request.")
    prime, precision = params["prime"], params["precision"]
    if type(prime) is not int or not 2 <= prime <= 31 or not ZZ(prime).is_prime() or \
            type(precision) is not int or not 2 <= precision <= 16:
        raise ValueError("Local extension requires a supported prime from 2 to 31 and precision 2–16.")
    target, records = _validated_objects(params["field"])
    record = records[-1]
    definition = record["definition"]
    if record["kind"] != "number-field" or len(definition["definingPolynomial"]) != 3:
        raise ValueError("Local extension requires a pinned quadratic number field.")
    parent = definition["baseField"]
    if not any(item["id"] == parent["objectId"] and item["revision"] == parent["revision"] and
            item["kind"] == "rational-field" for item in records):
        raise ValueError("Local extension requires a pinned QQ parent.")
    global_field = _build_algebra(records)[target]
    coefficients = [int(item) for item in definition["definingPolynomial"]]
    polynomial_discriminant = coefficients[1] ** 2 - 4 * coefficients[0]
    field_discriminant = int(global_field.discriminant())
    if field_discriminant == 0 or polynomial_discriminant % field_discriminant:
        raise ValueError("Polynomial and field discriminants do not determine a power-basis index.")
    index_divides = (polynomial_discriminant // field_discriminant) % prime == 0
    ideals = list(global_field.primes_above(prime))
    if not 1 <= len(ideals) <= 2:
        raise ValueError("Unexpected quadratic prime-ideal decomposition.")
    split = len(ideals) == 2
    ramified = field_discriminant % prime == 0
    integral_generator = None
    dyadic_uniformizer = None
    local_generator = global_field.gen()
    squarefree = _squarefree_generator(coefficients[1], polynomial_discriminant, field_discriminant) \
        if prime != 2 and index_divides else None
    if squarefree:
        multiplier = int(squarefree["multiplier"])
        offset = int(squarefree["offset"])
        denominator = squarefree["denominator"]
        theta = (denominator * local_generator - offset) / multiplier
        local_generator = theta
    if prime == 2:
        relation = _squarefree_generator(coefficients[1], polynomial_discriminant, field_discriminant)
        scale, translation = int(relation["multiplier"]), int(relation["offset"])
        divisor = relation["denominator"]
        theta = (divisor * local_generator - translation) / scale
        if not ramified:
            # At an unramified 2 the integral generator is ω = (1 + √D)/2.
            local_generator = (1 + theta) / 2
            integral_generator = {"multiplier": str(2 * scale // divisor), "offset": str((translation - scale) // divisor)}
        else:
            # For ramified 2 the integral basis is (1, √d). Shifting its residue makes an Eisenstein polynomial.
            radicand = int(relation["radicand"])
            shift = radicand % 2
            local_generator = theta - shift
            dyadic_uniformizer = {"multiplier": str(scale // divisor),
                "offset": str((translation + scale * shift) // divisor),
                "polynomial": [str(shift ** 2 - radicand), str(2 * shift), "1"]}
    base = Qp(prime, prec=precision)
    ring = PolynomialRing(base, "t")
    if integral_generator:
        integral_polynomial = [(1 - field_discriminant) // 4, -1, 1]
        polynomial = ring(integral_polynomial)
    elif dyadic_uniformizer:
        polynomial = ring([int(coefficient) for coefficient in dyadic_uniformizer["polynomial"]])
    else:
        polynomial = ring([-int(squarefree["radicand"]), 0, 1]) if squarefree else ring(coefficients)
    modulus = prime ** precision
    roots = {}
    generator_shift = 0
    if split:
        for root, multiplicity in polynomial.roots():
            if multiplicity == 1 and int(root.precision_absolute()) >= precision:
                residue = int(root.lift()) % prime
                roots[residue] = root
        if len(roots) != 2:
            raise ValueError("Sage did not determine both split Qp roots to the requested precision.")
    else:
        if ramified and not squarefree and not dyadic_uniformizer:
            # Move the repeated residue to zero. The index check above ensures
            # the translated quadratic is Eisenstein at this odd ramified prime.
            c, b, _ = coefficients
            generator_shift = (-b * pow(2, -1, prime)) % prime
            if generator_shift:
                r = generator_shift
                polynomial = ring([r * r + b * r + c, 2 * r + b, 1])
        try:
            local_name = "pi" if generator_shift or dyadic_uniformizer else \
                "omega" if integral_generator else "theta" if squarefree else definition["generator"]
            extension = base.extension(polynomial, names=local_name)
        except (ValueError, NotImplementedError, TypeError) as error:
            raise ValueError(f"Sage cannot construct this bounded local model: {error}") from error
        if extension.degree() != 2:
            raise ValueError("Local quadratic model has the wrong degree.")
    branches = []
    branch_residues = set()
    for ideal in ideals:
        e, f = int(ideal.ramification_index()), int(ideal.residue_class_degree())
        residue_field = ideal.residue_field()
        generator_residue = residue_field(global_field.gen())
        generator_residue_text = str(generator_residue)
        squarefree_root = None
        integral_root = None
        if split:
            residue = int(residue_field(local_generator))
            root = roots.get(residue)
            if root is None or residue in branch_residues:
                raise ValueError("Split local root does not match its prime-ideal residue map.")
            branch_residues.add(residue)
            local = base
            root_value = int(root.lift()) % modulus
            if squarefree:
                squarefree_root = root_value
                root_value = ((multiplier * root_value + offset) * pow(denominator, -1, modulus)) % modulus
            elif integral_generator:
                integral_root = root_value
                root_value = (int(integral_generator["multiplier"]) * root_value + int(integral_generator["offset"])) % modulus
            if squarefree or integral_generator:
                if residue_field(root_value) != generator_residue:
                    raise ValueError("Split generator relation does not match the prime-ideal residue map.")
            root_residue = str(root_value)
            root_precision = precision
        else:
            local = extension
            root_residue = None
            root_precision = None
        if generator_shift and int(generator_residue) != generator_shift:
            raise ValueError("Ramified generator shift does not match the prime-ideal residue map.")
        if dyadic_uniformizer and (residue_field(local_generator) != 0 or
                residue_field(int(dyadic_uniformizer["offset"])) != generator_residue):
            raise ValueError("Ramified integral uniformizer does not match the prime-ideal residue map.")
        if squarefree and not split:
            if ramified and residue_field(theta) != 0:
                raise ValueError("Squarefree uniformizer does not reduce to zero in the prime-ideal residue field.")
            expected_residue = residue_field(offset) / residue_field(denominator)
            if generator_residue != expected_residue:
                raise ValueError("Squarefree generator relation does not match the prime-ideal residue map.")
        if integral_generator and not split:
            omega_global = residue_field(local_generator)
            omega_local = local.gen().residue()
            if any(w * w + w + 1 != 0 for w in (omega_global, omega_local)):
                raise ValueError("Inert integral generator does not generate the residue field of order four.")
            constant = int(integral_generator["offset"]) % 2
            coefficient = int(integral_generator["multiplier"]) % 2
            if generator_residue != constant + coefficient * omega_global:
                raise ValueError("Inert integral generator relation does not match the prime-ideal residue map.")
            generator_residue_text = str(constant) if coefficient == 0 else "1 + ω̄" if constant else "ω̄"
        uniformizer = local.gen() if generator_shift or dyadic_uniformizer or (squarefree and ramified) else local.uniformizer()
        if int(local.ramification_index()) != e or int(local.residue_field().cardinality()) != prime ** f or \
                int(uniformizer.valuation()) != 1 or int(local(prime).valuation()) != e:
            raise ValueError("Local model disagrees with the global prime-ideal ramification data.")
        branch = {"ideal": str(ideal), "idealNorm": str(int(ideal.norm())),
            "ramificationIndex": e, "residueDegree": f, "localDegree": e * f,
            "residueOrder": prime ** f, "generatorResidue": generator_residue_text,
            "model": "base" if split else "quadratic-extension",
            "localField": str(local), "uniformizer": str(uniformizer),
            "uniformizerValuation": 1, "basePrimeValuation": e,
            "rootResidue": root_residue, "rootPrecision": root_precision}
        if squarefree_root is not None:
            branch["squarefreeRootResidue"] = str(squarefree_root)
        if integral_root is not None:
            branch["integralRootResidue"] = str(integral_root)
        branches.append(branch)
    if split:
        branches.sort(key=lambda item: int(item.get("integralRootResidue",
            item.get("squarefreeRootResidue", item["generatorResidue"]))) % prime)
    splitting = "split" if split else "ramified" if branches[0]["ramificationIndex"] == 2 else "inert"
    if sum(item["ramificationIndex"] * item["residueDegree"] for item in branches) != 2:
        raise ValueError("Local degrees do not sum to the global degree.")
    result = {"format": RESULT_FORMAT, "schemaVersion": 1,
        "target": params["field"]["target"], "targetHash": record["contentHash"],
        "prime": prime, "precision": precision, "fieldDiscriminant": str(field_discriminant),
        "polynomial": definition["definingPolynomial"], "splitting": splitting,
        "branches": branches, "degreeCheck": 2}
    if generator_shift:
        result["generatorShift"] = generator_shift
    if squarefree:
        result[f"{splitting}Generator"] = squarefree
    if integral_generator:
        if split:
            result["splitIntegralGenerator"] = integral_generator
        else:
            result["inertIntegralGenerator"] = {**integral_generator,
                "polynomial": [str(coefficient) for coefficient in integral_polynomial]}
    if dyadic_uniformizer:
        result["ramifiedIntegralUniformizer"] = dyadic_uniformizer
    return result
