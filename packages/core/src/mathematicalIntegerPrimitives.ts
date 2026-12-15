/** Internal pure BigInt primitives. Callers must bound operands before invocation. */
export function absoluteBigInt(value: bigint): bigint {
  return value < 0n ? -value : value;
}

/** Euclidean gcd, nonnegative; includes gcd(0,0)=0. */
export function euclideanBigIntGcd(left: bigint, right: bigint): bigint {
  let a = absoluteBigInt(left);
  let b = absoluteBigInt(right);
  while (b !== 0n) [a, b] = [b, a % b];
  return a;
}
